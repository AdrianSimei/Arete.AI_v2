#!/usr/bin/env node
// check-harness.mjs (RAÍZ) — Valida los invariantes de la raíz del proyecto multi-app.
//
// En este arnés cada app es DUEÑA de su backlog y sus specs, y valida lo suyo con
// su propio check-harness (estados, complexity, specs presentes, ≤1 in_progress
// POR APP). El root NO revalida specs ni features: eso duplicaría lógica y ataría
// el root al layout interno de las apps. El root valida el REGISTRO de apps y
// DELEGA en el check-harness de cada app (2A).
//
// Concurrencia: "una feature a la vez" es POR APP — cada app se auto-limita a 1
// in_progress. Varias apps PUEDEN avanzar en paralelo (p.ej. UI en front + bug en
// back, o las dos mitades de una misma feature con el contrato ya congelado en el
// spec). Por eso el root NO impone un tope global.
//
// Lo invoca `pnpm verify` / `pnpm check:harness` y el hook Stop de .claude/settings.json.
// Sale != 0 si algo viola las reglas.

import { readFileSync, existsSync, readdirSync, lstatSync } from "node:fs";
import { join } from "node:path";
import { execSync } from "node:child_process";
import { runSync } from "./sync-apps.mjs";
import { appsEnElGitDeLaRaiz, explicaPeligro } from "./git-raiz.mjs";

const RESET = "\x1b[0m";
const RED = "\x1b[31m";
const GREEN = "\x1b[32m";
const YELLOW = "\x1b[33m";
const BOLD = "\x1b[1m";
const ok = (m) => console.log(`${GREEN}[OK]${RESET}    ${m}`);
const warn = (m) => console.log(`${YELLOW}[WARN]${RESET}  ${m}`);
const fail = (m) => console.log(`${RED}[FAIL]${RESET}  ${m}`);

let errors = 0;

let data;
try {
  data = JSON.parse(readFileSync("feature_list.json", "utf8"));
} catch (e) {
  fail(`feature_list.json ilegible: ${e.message}`);
  process.exit(1);
}

const apps = data.apps ?? {};
const appEntries = Object.entries(apps);

// 0. Registro de apps: cada app declara path (carpeta existente), domains y verify.
if (appEntries.length === 0) {
  fail("sin apps registradas en feature_list.json → 'apps' (este root orquesta apps)");
  process.exit(1);
}
for (const [name, app] of appEntries) {
  if (!app.path || !existsSync(app.path)) {
    // Cada app vive en su propio repo y se descarga (o se crea) dentro de su path.
    fail(
      `app "${name}": path "${app.path}" no existe. Cada app vive en su propio repo ` +
        `(${app.repo ?? 'sin "repo"'}). Si su repo aún no existe, créala con ` +
        "`pnpm apps:crear`; si ya existe, descárgala con `pnpm apps:clone`.",
    );
    errors++;
    continue;
  }
  if (!Array.isArray(app.domains) || app.domains.length === 0) {
    fail(`app "${name}": debe declarar "domains" (p. ej. ["ui"] o ["api"])`);
    errors++;
  }
  if (!app.verify) {
    fail(`app "${name}": debe declarar "verify" (comando, p. ej. "pnpm verify")`);
    errors++;
  }
}

// 0.2. El git de la raíz (si existe) no puede registrar la carpeta de ninguna app: con un
//    repo de app dentro, un cambio de rama en la raíz borraría sus archivos. Ver
//    scripts/git-raiz.mjs. Se comprueba aunque la app aún no esté en disco.
const enGitDeLaRaiz = appsEnElGitDeLaRaiz(
  process.cwd(),
  appEntries.map(([, app]) => app.path).filter(Boolean),
);
if (enGitDeLaRaiz.length > 0) {
  fail(explicaPeligro(enGitDeLaRaiz));
  errors++;
}

// 0.5. Skills como archivos REALES: ni symlinks en .claude/skills/ ni carpeta .agents/.
//    El CLI `npx skills` instala por defecto como symlinks hacia .agents/, que está
//    gitignorado: en un clon esas skills simplemente no existen. skills-lock.json lleva
//    installMode:"copy" en cada entrada para evitarlo; aquí se verifica que se cumplió.
//    Un symlink es FALLO (la skill no viaja con el repo). La carpeta .agents/ sola es
//    solo AVISO: es la caché de descarga del CLI y queda también tras una instalación
//    correcta por copia (p. ej. `npx skills install`), así que no debe cortar el flujo.
function symlinksBajo(dir) {
  const hallados = [];
  for (const entrada of readdirSync(dir)) {
    const ruta = join(dir, entrada);
    const st = lstatSync(ruta);
    if (st.isSymbolicLink()) hallados.push(ruta);
    else if (st.isDirectory()) hallados.push(...symlinksBajo(ruta));
  }
  return hallados;
}
if (existsSync(".claude/skills")) {
  const links = symlinksBajo(".claude/skills");
  if (links.length > 0) {
    fail(
      `${links.length} symlink(s) bajo .claude/skills/ (${links.slice(0, 3).join(", ")}` +
        `${links.length > 3 ? ", …" : ""}). Reinstala como copia real: ` +
        `npx skills add <repo> -s <skill> -a claude-code --copy -y (ver AGENTS.md §0).`,
    );
    errors++;
  }
}
if (existsSync(".agents")) {
  warn(
    "existe .agents/: es la caché de descarga del CLI de skills (queda, p. ej., tras " +
      "`npx skills install`). Las skills de .claude/skills/ son copias reales, así que " +
      "puedes borrarla sin más: rm -rf .agents",
  );
}

// 1. El root es REGISTRO-SOLO: las features viven en cada app, no aquí.
const rootFeatures = Array.isArray(data.features) ? data.features : [];
if (rootFeatures.length > 0) {
  warn(
    `el feature_list.json de la raíz tiene ${rootFeatures.length} feature(s); en este arnés ` +
      `las features viven en cada app. Deja "features": [] (el backlog se sincroniza por app).`,
  );
}

// 2. Delegación (2A): corre el check-harness de cada app. Cada uno valida sus propias
//    features/specs/estados y su ≤1 in_progress. Si una app falla, el root falla.
for (const [name, app] of appEntries) {
  if (!app.path || !existsSync(app.path)) continue; // ya reportada arriba como ausente
  const harness = join(app.path, "scripts/check-harness.mjs");
  if (!existsSync(harness)) {
    warn(`app "${name}": sin scripts/check-harness.mjs — no se puede delegar (¿app sin instalar?)`);
    continue;
  }
  console.log(`\n${BOLD}▸ ${name}${RESET} (${app.path})`);
  try {
    execSync("node scripts/check-harness.mjs", { cwd: app.path, stdio: "inherit" });
  } catch {
    fail(`app "${name}": su check-harness falló (ver detalle arriba)`);
    errors++;
  }
}

// 3. Copias de lo común en cada app (fuente única = esta raíz). Ver scripts/sync-apps.mjs:
//    falla si alguien editó una copia dentro de una app o si la fuente cambió sin propagar.
console.log("");
if (runSync(process.cwd(), { check: true }) !== 0) errors++;

console.log("");
if (errors === 0) {
  ok(`raíz válida — ${appEntries.length} app(s) delegadas, todas verdes`);
  process.exit(0);
}
fail(`${errors} problema(s) en la raíz o en sus apps. Resuélvelos antes de continuar.`);
process.exit(1);
