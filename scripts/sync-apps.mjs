#!/usr/bin/env node
// sync-apps.mjs (RAÍZ) — Copia a cada app lo COMÚN de la raíz, para que cada app
// (que vive en su propio repo) funcione sola con el mismo flujo SDD.
//
// Fuente única: la raíz. Lo común se edita AQUÍ y se propaga con este script.
// Qué se copia lo declara feature_list.json:
//   - sync.files      → archivos comunes: { "<origen en el root>": "<destino en la app>" }
//   - sync.contracts  → contratos entre apps: [{ "from": "back/openapi.json",
//                        "to": "front/contract/openapi.json" }] (rutas desde el root)
//   - apps.<app>.agents / apps.<app>.skills → qué agentes y skills recibe cada app
//
// En cada app, estas carpetas las GESTIONA este script (se reflejan exactas: lo que
// sobra se borra): .claude/agents/, .claude/skills/, docs/sistema/. Además genera
// skills-lock.json (filtrado a las skills de la app) y docs/sistema/README.md.
//
// Uso:
//   node scripts/sync-apps.mjs          # escribe las copias
//   node scripts/sync-apps.mjs --check  # solo compara; sale 1 si alguna copia difiere
//   node scripts/sync-apps.mjs --force  # escribe aunque pise cambios hechos en una app
//   node scripts/sync-apps.mjs --permitir-cambios  # escribe aunque la app tenga trabajo
//                                                  # sin commitear
//
// Dos frenos, y ante cualquiera de ellos no escribe NADA en ninguna app (todo o nada):
//   1. No pisa. Si una copia se cambió dentro de una app (distinto) o alguien añadió un
//      archivo en una carpeta gestionada (sobra), lista esos archivos. Se salta con --force.
//   2. No se mezcla con trabajo a medias. Si el repo de una app tiene cambios sin
//      commitear fuera de lo que gestiona el sync, las copias acabarían en el commit de
//      otro. Se salta con --permitir-cambios.
// Lo que solo falta, o lo que cambió en la fuente, se escribe sin frenos. Al escribir
// dice en qué rama de cada app quedaron las copias.
//
// Permiso de ejecución: cada copia queda ejecutable si y solo si su fuente lo es (el
// lanzador de una skill, un script). Una copia con el contenido bien pero el permiso mal
// cuenta como diferencia ("permiso"): --check la señala y el sync la arregla sin frenos.
//
// Una app cuya carpeta no existe (repo sin clonar) se salta con aviso: de exigir que
// esté clonada se encarga check-harness.

import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { dirname, join, normalize, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const MANAGED_DIRS = [".claude/agents", ".claude/skills", "docs/sistema"];
const LOCK = "skills-lock.json";
// Estado del último sync en cada app: huella (sha256) de cada copia tal como se escribió.
// Sirve para saber QUIÉN cambió una copia distinta: si la copia aún tiene la huella
// registrada, cambió la fuente (se actualiza sin preguntar); si no, se editó en la app
// (conflicto). Lo genera el propio sync; vive en la raíz de la app y va en su repo.
export const STATE = ".sync-estado.json";
const SISTEMA_README = "docs/sistema/README.md";
// Ramas donde las copias NO deben commitearse directamente (git-flow: todo entra por PR).
const RAMAS_PROTEGIDAS = new Set(["main", "develop"]);

// ── Utilidades ───────────────────────────────────────────────────────────────

function toPosix(p) {
  return p.split(sep).join("/");
}

function assertSafeRelative(p, what) {
  if (typeof p !== "string" || p.length === 0) {
    throw new Error(`${what}: ruta vacía o no es texto`);
  }
  const n = toPosix(normalize(p));
  if (n.startsWith("/") || n === ".." || n.startsWith("../") || /^[A-Za-z]:/.test(p)) {
    throw new Error(`${what}: la ruta "${p}" debe ser relativa y no salir de su carpeta`);
  }
  return n;
}

function listFiles(dir) {
  // Archivos bajo dir (recursivo), rutas relativas a dir en formato posix, ordenadas.
  if (!existsSync(dir)) return [];
  const out = [];
  const walk = (d) => {
    for (const name of readdirSync(d).sort()) {
      if (name === ".DS_Store") continue;
      const full = join(d, name);
      if (statSync(full).isDirectory()) walk(full);
      else out.push(toPosix(relative(dir, full)));
    }
  };
  walk(dir);
  return out;
}

// ¿El archivo tiene permiso de ejecución? Solo se mira el bit del dueño, que es lo único
// que git guarda del modo (100755 frente a 100644). En Windows no existe en disco: siempre
// da false, en fuente y en copia, así que allí nunca aparece una diferencia de permiso.
function esEjecutable(full) {
  return (statSync(full).mode & 0o100) !== 0;
}

// Lee un archivo de la raíz como entrada del plan: contenido + permiso de ejecución.
function entradaDesde(full, dest) {
  return { dest, content: readFileSync(full), exec: esEjecutable(full) };
}

// Entrada cuyo contenido genera este script (nunca es ejecutable).
function entradaGenerada(dest, texto) {
  return { dest, content: Buffer.from(texto), exec: false };
}

// Escribe una copia con su contenido y su permiso. writeFileSync conserva el modo de un
// archivo que ya existe, así que el permiso se fija siempre de forma explícita.
function escribirCopia(full, entry) {
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, entry.content);
  chmodSync(full, entry.exec ? 0o755 : 0o644);
}

function isUnderManaged(dest) {
  return MANAGED_DIRS.some((m) => dest === m || dest.startsWith(`${m}/`));
}

// ── Estado git de una app ────────────────────────────────────────────────────

// Devuelve el estado del repo PROPIO de una app:
//   { repo: false }                       → la carpeta no es la raíz de un repo git
//   { repo: true, branch, dirty: [ruta], sinCommits }
//       branch     → null con HEAD suelto
//       dirty      → rutas con cambios sin commitear (incluye archivos nuevos sin seguimiento)
//       sinCommits → true en un repo recién creado, antes de su primer commit
// Una carpeta DENTRO del repo de otro (p. ej. la raíz con git) no cuenta como repo propio:
// su estado sería el del repo de fuera.
export function gitState(appRoot) {
  const git = (args) =>
    execFileSync("git", ["-C", appRoot, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  let top;
  try {
    top = git(["rev-parse", "--show-toplevel"]).trim();
  } catch {
    return { repo: false }; // no es un repo, o git no está instalado
  }
  if (realpathSync(top) !== realpathSync(appRoot)) return { repo: false };
  let branch = null;
  try {
    branch = git(["symbolic-ref", "--short", "-q", "HEAD"]).trim() || null;
  } catch {
    branch = null; // HEAD suelto (detached)
  }
  let sinCommits = false;
  try {
    git(["rev-parse", "--verify", "-q", "HEAD"]);
  } catch {
    sinCommits = true;
  }
  // -z: rutas sin comillas ni escapes, separadas por NUL. Un renombrado ocupa dos campos
  // ("R  nueva", "vieja"); el segundo no lleva estado y se salta.
  const fields = git(["status", "--porcelain=v1", "-z", "--untracked-files=all"]).split("\0");
  const dirty = [];
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i];
    if (f.length < 4) continue;
    dirty.push(f.slice(3));
    if (f[0] === "R" || f[0] === "C") i++;
  }
  return { repo: true, branch, dirty, sinCommits };
}

// ── Configuración ────────────────────────────────────────────────────────────

export function loadConfig(root) {
  const data = JSON.parse(readFileSync(join(root, "feature_list.json"), "utf8"));
  const sync = data.sync ?? {};
  const files = sync.files ?? {};
  const contracts = sync.contracts ?? [];
  if (typeof files !== "object" || Array.isArray(files)) {
    throw new Error('feature_list.json → sync.files debe ser un objeto { "origen": "destino" }');
  }
  if (!Array.isArray(contracts)) {
    throw new Error("feature_list.json → sync.contracts debe ser una lista");
  }
  const apps = {};
  for (const [name, app] of Object.entries(data.apps ?? {})) {
    if (!app.path) throw new Error(`app "${name}": falta "path"`);
    for (const key of ["agents", "skills"]) {
      if (app[key] !== undefined && !Array.isArray(app[key])) {
        throw new Error(`app "${name}": "${key}" debe ser una lista`);
      }
    }
    apps[name] = { path: app.path, agents: app.agents ?? [], skills: app.skills ?? [] };
  }
  return { files, contracts, apps };
}

// ── Plan: qué contenido debe tener cada app ─────────────────────────────────

function sistemaReadme(files) {
  const all = Object.entries(files).map(([src, dest]) => [src, toPosix(normalize(dest))]);
  const row = ([src, dest]) => `| \`${src}\` | \`${dest}\` |`;
  const docs = all.filter(([, dest]) => dest.startsWith("docs/sistema/")).map(row).join("\n");
  const otros = all.filter(([, dest]) => !dest.startsWith("docs/sistema/")).map(row).join("\n");
  return `# docs/sistema/ — copias sincronizadas de la raíz del proyecto

> **No edites estos archivos aquí.** Son copias de la fuente única: la carpeta raíz del
> proyecto, que contiene a todas las apps. Edita allí y corre \`pnpm sync:apps\`; el
> verify de la raíz falla si una copia difiere, y el sync se niega a pisar una copia
> editada aquí. Lo mismo vale para \`.claude/agents/\`, \`.claude/skills/\`,
> \`skills-lock.json\` y los archivos de la segunda tabla.

Lo propio de esta app va en sus archivos, que el sync nunca toca: \`AGENTS.md\`,
\`CLAUDE.md\`, \`docs/architecture.md\`, \`docs/conventions.md\`, \`specs/\`, \`progress/\`,
\`feature_list.json\` y el código.

Estos documentos están escritos desde la raíz del proyecto. Al leerlos dentro de esta
app, traduce las rutas así:

| En el documento | En esta app |
|---|---|
| \`docs/<archivo>.md\` | \`docs/sistema/<archivo>.md\` |
| \`<esta-app>/…\` (p. ej. \`front/specs/\`) | \`…\` en la raíz de este repo |
| \`<otra-app>/…\` | vive en el repo de la otra app |
| \`pnpm verify:<app>\`, \`push <app> …\` | \`pnpm verify\`, \`push …\` (sin argumento de app) |

Documentos del sistema:

| Origen (raíz) | Copia (aquí) |
|---|---|
${docs}

Otras copias (tampoco se editan aquí):

| Origen (raíz) | Copia (aquí) |
|---|---|
${otros}
`;
}

export function buildPlan(root, config) {
  const errors = [];
  const allAgents = new Set(
    listFiles(join(root, ".claude/agents"))
      .filter((f) => f.endsWith(".md") && !f.includes("/"))
      .map((f) => f.slice(0, -3)),
  );
  const allSkills = new Set(
    existsSync(join(root, ".claude/skills"))
      ? readdirSync(join(root, ".claude/skills")).filter((n) =>
          statSync(join(root, ".claude/skills", n)).isDirectory(),
        )
      : [],
  );
  const lock = existsSync(join(root, LOCK))
    ? JSON.parse(readFileSync(join(root, LOCK), "utf8"))
    : null;

  // Archivos comunes: validados una vez, iguales para todas las apps.
  const common = [];
  const seenDest = new Set();
  for (const [srcRaw, destRaw] of Object.entries(config.files)) {
    let src;
    let dest;
    try {
      src = assertSafeRelative(srcRaw, "sync.files (origen)");
      dest = assertSafeRelative(destRaw, `sync.files["${srcRaw}"] (destino)`);
    } catch (e) {
      errors.push(e.message);
      continue;
    }
    if (dest.startsWith(".claude/agents/") || dest.startsWith(".claude/skills/")) {
      errors.push(`sync.files: "${dest}" cae dentro de una carpeta gestionada por agents/skills`);
      continue;
    }
    if (dest === LOCK || dest === SISTEMA_README || dest === STATE) {
      errors.push(`sync.files: "${dest}" lo genera este script; no se puede mapear`);
      continue;
    }
    if (seenDest.has(dest)) {
      errors.push(`sync.files: el destino "${dest}" aparece dos veces`);
      continue;
    }
    seenDest.add(dest);
    const full = join(root, src);
    if (!existsSync(full) || statSync(full).isDirectory()) {
      errors.push(`sync.files: el origen "${src}" no existe o es una carpeta`);
      continue;
    }
    common.push(entradaDesde(full, dest));
  }
  const hasSistemaDocs = [...seenDest].some((d) => d.startsWith("docs/sistema/"));

  const apps = [];
  for (const [name, app] of Object.entries(config.apps)) {
    const entries = [...common];
    for (const agent of app.agents) {
      if (!allAgents.has(agent)) {
        errors.push(`app "${name}": el agente "${agent}" no existe en .claude/agents/`);
        continue;
      }
      entries.push(
        entradaDesde(join(root, ".claude/agents", `${agent}.md`), `.claude/agents/${agent}.md`),
      );
    }
    for (const skill of app.skills) {
      if (!allSkills.has(skill)) {
        errors.push(`app "${name}": la skill "${skill}" no existe en .claude/skills/`);
        continue;
      }
      const base = join(root, ".claude/skills", skill);
      for (const f of listFiles(base)) {
        entries.push(entradaDesde(join(base, f), `.claude/skills/${skill}/${f}`));
      }
    }
    if (app.skills.length > 0) {
      if (!lock) {
        errors.push(`app "${name}": declara skills pero falta ${LOCK} en el root`);
      } else {
        const missing = app.skills.filter((s) => !lock.skills?.[s]);
        if (missing.length) {
          errors.push(`app "${name}": skills sin entrada en ${LOCK}: ${missing.join(", ")}`);
        }
        const filtered = { ...lock, skills: {} };
        for (const s of [...app.skills].sort()) {
          if (lock.skills?.[s]) filtered.skills[s] = lock.skills[s];
        }
        entries.push(entradaGenerada(LOCK, `${JSON.stringify(filtered, null, 2)}\n`));
      }
    }
    if (hasSistemaDocs) {
      entries.push(entradaGenerada(SISTEMA_README, sistemaReadme(config.files)));
    }
    entries.sort((a, b) => a.dest.localeCompare(b.dest));
    const archivos = {};
    for (const e of entries) archivos[e.dest] = sha256(e.content);
    entries.push(entradaGenerada(STATE, `${JSON.stringify({ version: 1, archivos }, null, 2)}\n`));
    const present = existsSync(join(root, app.path));
    let recorded = null;
    if (present && existsSync(join(root, app.path, STATE))) {
      try {
        const st = JSON.parse(readFileSync(join(root, app.path, STATE), "utf8"));
        if (st?.version !== 1 || typeof st.archivos !== "object" || Array.isArray(st.archivos)) {
          throw new Error("formato inesperado");
        }
        recorded = st.archivos;
      } catch (e) {
        errors.push(
          `app "${name}": ${STATE} ilegible (${e.message}). Bórralo y corre ` +
            "`pnpm sync:apps --force` tras revisar las copias.",
        );
      }
    }
    const git = present ? gitState(join(root, app.path)) : { repo: false };
    apps.push({ name, path: app.path, present, entries, recorded, git });
  }

  const contracts = [];
  for (const [i, c] of config.contracts.entries()) {
    try {
      contracts.push({
        from: assertSafeRelative(c?.from, `sync.contracts[${i}].from`),
        to: assertSafeRelative(c?.to, `sync.contracts[${i}].to`),
      });
    } catch (e) {
      errors.push(e.message);
    }
  }

  return { errors, apps, contracts };
}

// ── Comparar y aplicar ──────────────────────────────────────────────────────

export function diffPlan(root, plan) {
  // Devuelve { diffs: [{ app, tipo: "falta"|"distinto"|"permiso"|"sobra", ruta }],
  //            skipped: [app], warnings: [texto] }
  // "permiso" = mismo contenido, pero el permiso de ejecución no es el de la fuente; lleva
  // `exec` (el permiso que debe tener). Si además difiere el contenido es "distinto", y
  // escribir la copia arregla las dos cosas.
  const diffs = [];
  const skipped = [];
  const warnings = [];
  for (const app of plan.apps) {
    if (!app.present) {
      skipped.push(app.name);
      continue;
    }
    const appRoot = join(root, app.path);
    const wanted = new Set(app.entries.map((e) => e.dest));
    // origen: "fuente" = la copia sigue como la dejó el último sync (cambió la fuente);
    //         "app"    = la copia se cambió dentro de la app (o no hay registro previo).
    const origen = (rel, buf) =>
      rel === STATE || app.recorded?.[rel] === sha256(buf) ? "fuente" : "app";
    for (const e of app.entries) {
      const full = join(appRoot, e.dest);
      if (!existsSync(full)) {
        diffs.push({ app: app.name, tipo: "falta", ruta: e.dest });
        continue;
      }
      const current = readFileSync(full);
      if (!current.equals(e.content)) {
        diffs.push({ app: app.name, tipo: "distinto", ruta: e.dest, origen: origen(e.dest, current) });
      } else if (esEjecutable(full) !== e.exec) {
        diffs.push({ app: app.name, tipo: "permiso", ruta: e.dest, exec: e.exec });
      }
    }
    for (const m of MANAGED_DIRS) {
      for (const f of listFiles(join(appRoot, m))) {
        const rel = `${m}/${f}`;
        if (!wanted.has(rel)) {
          const current = readFileSync(join(appRoot, rel));
          diffs.push({ app: app.name, tipo: "sobra", ruta: rel, origen: origen(rel, current) });
        }
      }
    }
  }
  for (const c of plan.contracts) {
    const from = join(root, c.from);
    const to = join(root, c.to);
    const hasFrom = existsSync(from);
    const hasTo = existsSync(to);
    if (!hasFrom && !hasTo) continue; // contrato aún no existe en ningún lado
    if (!hasFrom) {
      warnings.push(`contrato: existe "${c.to}" pero no su origen "${c.from}" (¿falta clonar o generar?)`);
      continue;
    }
    // La app consumidora sin clonar no es una diferencia de contenido.
    if (!existsSync(join(root, c.to.split("/")[0]))) continue;
    if (!hasTo) diffs.push({ app: "contrato", tipo: "falta", ruta: c.to, from: c.from, to: c.to });
    else if (!readFileSync(from).equals(readFileSync(to))) {
      diffs.push({
        app: "contrato",
        tipo: "distinto",
        ruta: `${c.to} ≠ ${c.from}`,
        from: c.from,
        to: c.to,
      });
    }
  }
  return { diffs, skipped, warnings };
}

// Diferencias que PISARÍAN trabajo hecho dentro de una app: una copia editada allí
// (distinto con origen "app") o un archivo añadido o cambiado allí en una carpeta
// gestionada (sobra con origen "app"). Lo que solo falta, o lo que cambió en la fuente,
// se escribe sin riesgo. Tampoco es conflicto un permiso de ejecución distinto ("permiso"):
// corregirlo no pierde contenido, y el permiso lo decide siempre la fuente.
// Excepción explícita: la copia de un CONTRATO nunca se edita a mano en la app que lo
// consume (solo se actualiza desde su dueño), así que si difiere está desactualizada y se
// actualiza sin --force. Si el dueño está en otra rama, el cambio se ve en el diff de git
// del consumidor antes de commitear.
export function isConflict(d) {
  if (d.app === "contrato") return false;
  return (d.tipo === "distinto" || d.tipo === "sobra") && d.origen === "app";
}

// ¿En qué app escribe una diferencia? Las de contrato no llevan el nombre de la app, sino
// la ruta de destino desde la raíz ("front/contract/openapi.json").
function appDe(plan, d) {
  if (d.app !== "contrato") return plan.apps.find((a) => a.name === d.app) ?? null;
  return plan.apps.find((a) => d.to.startsWith(`${toPosix(normalize(a.path))}/`)) ?? null;
}

// Apps (presentes) en las que este sync escribiría algo, con el estado de su repo.
export function appsQueCambian(plan, diffs) {
  const tocadas = new Set(diffs.map((d) => appDe(plan, d)).filter(Boolean));
  return plan.apps.filter((a) => tocadas.has(a));
}

// ¿La ruta (relativa a la app) es algo que gestiona el sync? Sus cambios sin commitear no
// son trabajo de otro: los dejó un sync anterior, o son un conflicto que ya se trata aparte.
function esDelSync(plan, app, ruta) {
  if (app.entries.some((e) => e.dest === ruta)) return true;
  if (MANAGED_DIRS.some((m) => ruta.startsWith(`${m}/`))) return true;
  const base = `${toPosix(normalize(app.path))}/`;
  return plan.contracts.some((c) => c.to === `${base}${ruta}`);
}

// Apps donde el sync escribiría y cuyo repo tiene TRABAJO A MEDIAS: cambios sin commitear
// en archivos que no gestiona el sync. Escribir ahí mezclaría las copias con el commit (y
// el PR) de quien esté trabajando en esa app. Devuelve [{ app, branch, rutas }].
export function trabajoAMedias(plan, diffs) {
  const out = [];
  for (const app of appsQueCambian(plan, diffs)) {
    if (!app.git?.repo) continue;
    const rutas = app.git.dirty.filter((r) => !esDelSync(plan, app, r));
    if (rutas.length > 0) out.push({ app: app.name, branch: app.git.branch, rutas });
  }
  return out;
}

export function applyPlan(root, plan, { force = false, allowDirty = false } = {}) {
  // Escribe lo que falta o difiere (en contenido o en permiso de ejecución) y borra lo que
  // sobra en las carpetas gestionadas.
  // NO escribe nada (todo o nada) si:
  //   - hay conflictos (ver isConflict) y no se pasa force → vienen en `conflicts`;
  //   - una app tiene trabajo a medias (ver trabajoAMedias) y no se pasa allowDirty →
  //     vienen en `blocked`.
  // En ambos casos devuelve applied:false para que el humano decida.
  const { diffs, skipped, warnings } = diffPlan(root, plan);
  const conflicts = diffs.filter(isConflict);
  const blocked = allowDirty ? [] : trabajoAMedias(plan, diffs);
  if ((conflicts.length > 0 && !force) || blocked.length > 0) {
    return { diffs, skipped, warnings, conflicts, blocked, applied: false };
  }
  const byApp = new Map(plan.apps.map((a) => [a.name, a]));
  for (const d of diffs) {
    if (d.app === "contrato") {
      const to = join(root, d.to);
      mkdirSync(dirname(to), { recursive: true });
      writeFileSync(to, readFileSync(join(root, d.from)));
      continue;
    }
    const app = byApp.get(d.app);
    const full = join(root, app.path, d.ruta);
    if (d.tipo === "sobra") {
      rmSync(full);
      continue;
    }
    // falta, distinto o permiso: en los tres casos se escribe la copia con su permiso.
    escribirCopia(full, app.entries.find((e) => e.dest === d.ruta));
  }
  // Carpetas gestionadas que quedaron vacías tras borrar.
  for (const app of plan.apps) {
    if (!app.present) continue;
    for (const m of MANAGED_DIRS) pruneEmptyDirs(join(root, app.path, m), true);
  }
  return { diffs, skipped, warnings, conflicts, blocked: [], applied: true };
}

function sha256(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function pruneEmptyDirs(dir, keepSelf) {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) pruneEmptyDirs(full, false);
  }
  if (!keepSelf && readdirSync(dir).length === 0) rmSync(dir, { recursive: true });
}

// ── CLI ─────────────────────────────────────────────────────────────────────

const RESET = "\x1b[0m";
const RED = "\x1b[31m";
const GREEN = "\x1b[32m";
const YELLOW = "\x1b[33m";

export function runSync(root, { check, force = false, allowDirty = false }) {
  // Devuelve el código de salida (0 bien, 1 mal) e imprime el resumen.
  const ok = (m) => console.log(`${GREEN}[OK]${RESET}    ${m}`);
  const warn = (m) => console.log(`${YELLOW}[WARN]${RESET}  ${m}`);
  const fail = (m) => console.log(`${RED}[FAIL]${RESET}  ${m}`);
  const list = (ds) => {
    const why = (d) => {
      if (d.tipo === "permiso") return d.exec ? " (debe ser ejecutable)" : " (no debe ser ejecutable)";
      if (d.origen === "app") return " (cambiada en la app)";
      if (d.origen === "fuente") return " (cambió la fuente)";
      return "";
    };
    for (const d of ds.slice(0, 20)) fail(`sync: [${d.app}] ${d.tipo}${why(d)}: ${d.ruta}`);
    if (ds.length > 20) fail(`sync: … y ${ds.length - 20} más`);
  };

  let plan;
  try {
    plan = buildPlan(root, loadConfig(root));
  } catch (e) {
    fail(`sync: configuración inválida — ${e.message}`);
    return 1;
  }
  if (plan.errors.length) {
    for (const e of plan.errors) fail(`sync: ${e}`);
    return 1;
  }
  const result = check ? diffPlan(root, plan) : applyPlan(root, plan, { force, allowDirty });
  for (const name of result.skipped) warn(`sync: app "${name}" sin clonar; se omite`);
  for (const w of result.warnings) warn(`sync: ${w}`);
  if (check) {
    if (result.diffs.length === 0) {
      ok("sync: las copias de las apps coinciden con la raíz");
      return 0;
    }
    list(result.diffs);
    fail("sync: hay copias desalineadas. Edita la fuente en la raíz y corre `pnpm sync:apps`.");
    return 1;
  }
  if (!result.applied) {
    const porConflicto = result.conflicts.length > 0 && !force;
    if (porConflicto) {
      list(result.conflicts);
      fail(
        "sync: estas copias se cambiaron dentro de la app y se perderían. Si el cambio " +
          "vale, pásalo a la fuente de la raíz; si no, repite con `pnpm sync:apps --force` " +
          "para pisarlo.",
      );
    }
    for (const b of result.blocked) {
      const rama = b.branch ? `rama "${b.branch}"` : "HEAD suelto";
      const muestra = b.rutas.slice(0, 5).join(", ") + (b.rutas.length > 5 ? ", …" : "");
      fail(
        `sync: [${b.app}] tiene ${b.rutas.length} archivo(s) sin commitear (${rama}): ` +
          `${muestra}. Las copias se mezclarían con ese trabajo. Haz commit o stash en la ` +
          "app y repite; o usa `pnpm sync:apps --permitir-cambios` si ese trabajo es tuyo.",
      );
    }
    fail("sync: no se escribió nada en ninguna app.");
    return 1;
  }
  if (result.conflicts.length) warn(`sync: --force pisó ${result.conflicts.length} copia(s) cambiadas en las apps`);
  // Dónde quedaron las copias: cada app es un repo propio y hay que commitearlas allí.
  for (const app of appsQueCambian(plan, result.diffs)) {
    if (!app.git.repo) {
      warn(`sync: [${app.name}] no es un repo git propio; sus copias quedan sin control de versiones`);
    } else if (app.git.branch === null) {
      warn(`sync: [${app.name}] copias escritas con HEAD suelto; crea una rama antes de commitear`);
    } else if (app.git.sinCommits) {
      // El primer commit de un repo nuevo no tiene rama de la que salir: va en esta.
      ok(`sync: [${app.name}] copias escritas en "${app.git.branch}" (repo aún sin commits: irán en el primero)`);
    } else if (RAMAS_PROTEGIDAS.has(app.git.branch)) {
      warn(
        `sync: [${app.name}] copias escritas en "${app.git.branch}", que no recibe commits ` +
          `directos. Antes de commitear: git -C ${app.path} checkout -b chore/sync-<tema>`,
      );
    } else {
      ok(`sync: [${app.name}] copias escritas en la rama "${app.git.branch}"`);
    }
  }
  ok(`sync: ${result.diffs.length} cambio(s) aplicados`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exit(
    runSync(process.cwd(), {
      check: process.argv.includes("--check"),
      force: process.argv.includes("--force"),
      allowDirty: process.argv.includes("--permitir-cambios"),
    }),
  );
}
