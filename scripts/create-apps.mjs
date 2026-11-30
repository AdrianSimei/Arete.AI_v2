#!/usr/bin/env node
// create-apps.mjs (RAÍZ) — Crea el repo de cada app que aún no existe, a partir de su
// repo PLANTILLA, y lo deja descargado dentro de la raíz, listo para trabajar.
//
// Por cada app de feature_list.json → apps cuya carpeta (`path`) no está en disco:
//   1. crea en GitHub el repo `repo` a partir de `template` (historial nuevo, sin vínculo
//      con la plantilla), privado salvo --public;
//   2. espera a que GitHub termine de copiar la plantilla;
//   3. lo descarga en `path`;
//   4. crea la rama `develop` y la sube (git-flow: main + develop).
//
// Uso:
//   node scripts/create-apps.mjs --dry-run   # solo dice qué haría (hazlo primero)
//   node scripts/create-apps.mjs             # crea y descarga las que falten
//   node scripts/create-apps.mjs --public    # repos públicos en vez de privados
//
// Crear un repo es un acto hacia fuera y no se deshace solo: el leader lo corre con
// --dry-run, enseña el plan al humano y solo entonces lo ejecuta.
//
// Se puede repetir: si un repo ya existe y viene de la misma plantilla (p. ej. se cortó
// la red tras crearlo), continúa desde donde quedó. Si existe y NO viene de la plantilla,
// se detiene: para una app que ya tiene repo se usa `pnpm apps:clone`.
//
// Usa `gh` (necesita `gh auth login`). No toca apps que ya están en disco.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { REPO_RE } from "./clone-apps.mjs";
import { appsEnElGitDeLaRaiz, explicaPeligro } from "./git-raiz.mjs";
import { runSync } from "./sync-apps.mjs";

const mismoRepo = (a, b) => a.toLowerCase() === b.toLowerCase();

export function planCreate(root, data) {
  // Devuelve { toCreate: [{ name, path, repo, template }], present: [name], errors: [texto] }
  const toCreate = [];
  const present = [];
  const errors = [];
  for (const [name, app] of Object.entries(data.apps ?? {})) {
    if (!app.path) {
      errors.push(`app "${name}": falta "path"`);
      continue;
    }
    if (existsSync(join(root, app.path))) {
      present.push(name);
      continue;
    }
    let valida = true;
    for (const key of ["repo", "template"]) {
      if (typeof app[key] !== "string" || !REPO_RE.test(app[key])) {
        errors.push(
          `app "${name}": "${key}" debe ser "dueño/nombre" (tiene ${JSON.stringify(app[key] ?? null)})`,
        );
        valida = false;
      }
    }
    if (!valida) continue;
    if (mismoRepo(app.repo, app.template)) {
      errors.push(`app "${name}": "repo" y "template" son el mismo repo (${app.repo})`);
      continue;
    }
    toCreate.push({ name, path: app.path, repo: app.repo, template: app.template });
  }
  // Dos apps no pueden apuntar al mismo repo ni a la misma carpeta.
  for (const key of ["repo", "path"]) {
    const vistos = new Map();
    for (const app of toCreate) {
      const k = app[key].toLowerCase();
      if (vistos.has(k)) errors.push(`apps "${vistos.get(k)}" y "${app.name}": mismo "${key}" (${app[key]})`);
      else vistos.set(k, app.name);
    }
  }
  return { toCreate, present, errors };
}

// Ejecuta un comando sin lanzar excepción: { ok, stdout, stderr }.
function runReal(cmd, args, { cwd } = {}) {
  const r = spawnSync(cmd, args, { cwd, encoding: "utf8" });
  if (r.error) return { ok: false, stdout: "", stderr: r.error.message };
  return { ok: r.status === 0, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

const sleepReal = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Crea (o retoma) UNA app. Devuelve { ok: true, creado, avisos } o { ok: false, error }.
// `run` y `sleep` se inyectan para poder probarlo sin GitHub.
export async function createApp(
  root,
  app,
  { run = runReal, sleep = sleepReal, visibility = "private", intentos = 20, esperaMs = 3000, log = () => {} } = {},
) {
  const ultimaLinea = (r) => (r.stderr || r.stdout).trim().split("\n").pop() ?? "";

  // 1. ¿Existe ya el repo? Solo se crea si GitHub dice claramente que no existe: ante un
  //    error de red o de permisos no se crea nada a ciegas.
  const vista = run("gh", ["repo", "view", app.repo, "--json", "isEmpty,templateRepository"]);
  let creado = false;
  if (vista.ok) {
    let info;
    try {
      info = JSON.parse(vista.stdout);
    } catch {
      return { ok: false, error: `respuesta inesperada de gh al consultar ${app.repo}` };
    }
    const t = info.templateRepository;
    const origen = t?.owner?.login && t?.name ? `${t.owner.login}/${t.name}` : null;
    if (!origen || !mismoRepo(origen, app.template)) {
      return {
        ok: false,
        error:
          `el repo ${app.repo} ya existe y no viene de la plantilla ${app.template}` +
          `${origen ? ` (viene de ${origen})` : ""}. Si es la app correcta, descárgala con ` +
          '`pnpm apps:clone`; si no, cambia su "repo" en feature_list.json.',
      };
    }
    log(`${app.repo} ya existe y viene de ${app.template}: se continúa desde ahí`);
  } else if (/could not resolve to a repository/i.test(vista.stderr + vista.stdout)) {
    const crea = run("gh", ["repo", "create", app.repo, "--template", app.template, `--${visibility}`]);
    if (!crea.ok) return { ok: false, error: `no se pudo crear ${app.repo}: ${ultimaLinea(crea)}` };
    creado = true;
    log(`creado ${app.repo} (${visibility}) desde ${app.template}`);
  } else {
    return {
      ok: false,
      error: `no se pudo consultar ${app.repo} (¿\`gh auth login\`? ¿red?): ${ultimaLinea(vista)}. No se creó nada.`,
    };
  }

  // 2. GitHub copia la plantilla en segundo plano: clonar antes daría un repo vacío.
  let listo = false;
  for (let i = 0; i < intentos; i++) {
    const r = run("gh", ["repo", "view", app.repo, "--json", "isEmpty"]);
    if (r.ok) {
      try {
        if (JSON.parse(r.stdout).isEmpty === false) {
          listo = true;
          break;
        }
      } catch {
        // respuesta a medias: se reintenta
      }
    }
    if (i < intentos - 1) await sleep(esperaMs);
  }
  if (!listo) {
    return {
      ok: false,
      error:
        `${app.repo} existe pero GitHub aún no terminó de copiar la plantilla. ` +
        "Repite `pnpm apps:crear` en un minuto: continuará desde aquí.",
    };
  }

  // 3. Descargar dentro de la raíz.
  const clon = run("gh", ["repo", "clone", app.repo, app.path], { cwd: root });
  if (!clon.ok) {
    return {
      ok: false,
      error:
        `${app.repo} está creado pero no se pudo descargar en ${app.path}: ${ultimaLinea(clon)}. ` +
        "Repite `pnpm apps:crear`: continuará desde aquí.",
    };
  }

  // 4. Rama develop (git-flow). Si ya existe en el remoto (al retomar), se usa esa.
  const dir = join(root, app.path);
  const avisos = [];
  const remota = run("git", ["-C", dir, "ls-remote", "--exit-code", "--heads", "origin", "develop"]);
  if (remota.ok) {
    const co = run("git", ["-C", dir, "checkout", "develop"]);
    if (!co.ok) avisos.push(`no se pudo cambiar a develop en ${app.path}: ${ultimaLinea(co)}`);
  } else {
    const co = run("git", ["-C", dir, "checkout", "-b", "develop"]);
    const push = co.ok ? run("git", ["-C", dir, "push", "-u", "origin", "develop"]) : co;
    if (!push.ok) {
      avisos.push(
        `no se pudo crear o subir la rama develop de ${app.path}: ${ultimaLinea(push)}. ` +
          `Hazlo a mano: git -C ${app.path} checkout -b develop && git -C ${app.path} push -u origin develop`,
      );
    }
  }
  return { ok: true, creado, avisos };
}

async function main() {
  const root = process.cwd();
  const dryRun = process.argv.includes("--dry-run");
  const visibility = process.argv.includes("--public") ? "public" : "private";
  const data = JSON.parse(readFileSync(join(root, "feature_list.json"), "utf8"));
  const { toCreate, present, errors } = planCreate(root, data);

  for (const name of present) console.log(`[OK]    app "${name}" ya está en disco`);
  for (const e of errors) console.log(`[FAIL]  ${e}`);
  if (errors.length) {
    console.log("[FAIL]  No se creó nada. Corrige feature_list.json → apps y repite.");
    process.exit(1);
  }
  if (toCreate.length === 0) {
    console.log("[OK]    no hay apps por crear");
    process.exit(0);
  }

  // Nunca se mete un repo de app en una carpeta que el git de la raíz registra o registró.
  const peligro = appsEnElGitDeLaRaiz(root, toCreate.map((a) => a.path));
  if (peligro.length > 0) {
    console.log(`[FAIL]  ${explicaPeligro(peligro)}`);
    console.log("[FAIL]  No se creó nada.");
    process.exit(1);
  }

  for (const app of toCreate) {
    console.log(
      `[..]    ${app.name}: crear ${app.repo} (${visibility}) desde ${app.template} → ${app.path}/, ` +
        `con la rama develop${dryRun ? " (dry-run)" : ""}`,
    );
  }
  if (dryRun) {
    console.log("[OK]    dry-run: no se creó ni se descargó nada");
    process.exit(0);
  }

  for (const app of toCreate) {
    const r = await createApp(root, app, {
      visibility,
      log: (m) => console.log(`[..]    ${app.name}: ${m}`),
    });
    if (!r.ok) {
      console.log(`[FAIL]  ${app.name}: ${r.error}`);
      console.log("[FAIL]  Se detuvo aquí; las apps siguientes no se tocaron.");
      process.exit(1);
    }
    for (const a of r.avisos) console.log(`[WARN]  ${app.name}: ${a}`);
    console.log(`[OK]    ${app.name}: ${app.repo} descargado en ${app.path}/`);
  }

  // ¿Las copias que trae cada plantilla de app coinciden con esta raíz?
  console.log("");
  if (runSync(root, { check: true }) !== 0) {
    console.log("[WARN]  La raíz y las plantillas de app no están en la misma versión: corre `pnpm sync:apps`.");
  }
  process.exit(0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
