#!/usr/bin/env node
// check-harness.mjs — Valida los invariantes del arnés SDD. Sin dependencias.
//
// Comprueba el estado del backlog y la presencia de specs antes de avanzar.
// Lo invoca `pnpm verify` y el hook Stop de .claude/settings.json.
// Sale con código != 0 si algo viola las reglas, poniendo rojo la verificación.

import { readFileSync, existsSync, readdirSync, lstatSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const RESET = "\x1b[0m";
const RED = "\x1b[31m";
const GREEN = "\x1b[32m";
const YELLOW = "\x1b[33m";
const ok = (m) => console.log(`${GREEN}[OK]${RESET}    ${m}`);
const fail = (m) => console.log(`${RED}[FAIL]${RESET}  ${m}`);
const warn = (m) => console.log(`${YELLOW}[WARN]${RESET}  ${m}`);

const VALID_STATUS = new Set(["pending", "spec_ready", "in_progress", "in_review", "done", "blocked"]);
const VALID_COMPLEXITY = new Set(["trivial", "baja", "media", "compleja"]);
// Estados en los que una feature sdd DEBE tener su carpeta specs/<name>/.
const REQUIRES_SPEC = new Set(["spec_ready", "in_progress", "in_review", "done"]);

let errors = 0;

let data;
try {
  data = JSON.parse(readFileSync("feature_list.json", "utf8"));
} catch (e) {
  fail(`feature_list.json ilegible: ${e.message}`);
  process.exit(1);
}

const features = Array.isArray(data.features) ? data.features : [];

// 1. Estados y complejidad válidos.
for (const f of features) {
  if (!VALID_STATUS.has(f.status)) {
    fail(`feature ${f.id} (${f.name}): status inválido "${f.status}"`);
    errors++;
  }
  if (f.sdd && f.complexity && !VALID_COMPLEXITY.has(f.complexity)) {
    fail(`feature ${f.id} (${f.name}): complexity inválida "${f.complexity}"`);
    errors++;
  }
}

// 2. Regla dura: como mucho UNA feature activa a la vez en esta app. "Activa" =
//    in_progress (implementándose) o in_review (el code-reviewer la valida): las dos
//    ocupan el repo, así que in_review no libera el hueco para empezar otra.
const ACTIVAS = new Set(["in_progress", "in_review"]);
const inProgress = features.filter((f) => ACTIVAS.has(f.status));
if (inProgress.length > 1) {
  fail(
    `hay ${inProgress.length} features activas (in_progress/in_review; máximo 1): ` +
      inProgress.map((f) => `${f.name} [${f.status}]`).join(", "),
  );
  errors++;
}

// 3. Specs presentes para toda feature sdd en estado no-pending: en el árbol o, si no,
//    en su rama feature/<id>-<name> (local u origin/) o en origin/develop.
//    El spec se commitea en la rama de su feature y llega a develop con su PR
//    (docs/git-flow.md), así que con el árbol en otra rama no está aquí.
//    design.md solo es obligatorio para media/compleja (Capa 3: en trivial y baja
//    el diseño se embebe en requirements.md).
function git(args) {
  return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
}

// Refs donde puede estar el spec de `name`, o null si esta carpeta no es la raíz de un
// repo git (sin git, o dentro del git de otro, como la raíz que ignora las apps).
function refsDelSpec(name) {
  try {
    if (realpathSync(git(["rev-parse", "--show-toplevel"]).trim()) !== realpathSync(".")) {
      return null;
    }
    const rama = new RegExp(`^refs/(heads|remotes/origin)/feature/\\d+-${name}$`);
    const refs = git(["for-each-ref", "--format=%(refname)", "refs/heads/feature/",
      "refs/remotes/origin/feature/"]).split("\n").filter((r) => rama.test(r));
    const develop = git(["for-each-ref", "--format=%(refname)", "refs/remotes/origin/develop"])
      .split("\n").filter(Boolean);
    return [...refs, ...develop];
  } catch {
    return null;
  }
}

function refConArchivo(refs, ruta) {
  for (const ref of refs ?? []) {
    try {
      git(["cat-file", "-e", `${ref}:${ruta}`]);
      return ref;
    } catch {
      // no está en esa ref
    }
  }
  return null;
}

for (const f of features) {
  if (!f.sdd || !REQUIRES_SPEC.has(f.status)) continue;
  const dir = join("specs", f.name);
  const required = ["requirements.md", "tasks.md"];
  if (f.complexity && !["trivial", "baja"].includes(f.complexity)) required.push("design.md");
  let refs;
  for (const file of required) {
    if (existsSync(join(dir, file))) continue;
    refs ??= refsDelSpec(f.name);
    const ref = refConArchivo(refs, `specs/${f.name}/${file}`);
    if (ref) {
      warn(
        `feature ${f.id} (${f.name}) en ${f.status}: ${dir}/${file} no está en este árbol; ` +
          `está en ${ref}`,
      );
    } else {
      fail(
        `feature ${f.id} (${f.name}) en ${f.status}: falta ${dir}/${file} ` +
          `(ni aquí ni en su rama feature/* ni en origin/develop)`,
      );
      errors++;
    }
  }
}

// 4. Skills como archivos REALES: ni symlinks en .claude/skills/ ni carpeta .agents/.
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

if (errors === 0) {
  ok(`arnés válido (${features.length} features, ${inProgress.length} activa(s))`);
  process.exit(0);
}
fail(`${errors} problema(s) en el arnés. Resuélvelos antes de continuar.`);
process.exit(1);
