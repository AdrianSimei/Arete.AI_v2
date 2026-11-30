#!/usr/bin/env node
// clone-apps.mjs (RAÍZ) — Descarga dentro de la raíz las apps que viven en su propio
// repo y aún no están en disco. Cada app se clona en su `path` desde su `repo`
// (feature_list.json → apps) y queda en la rama `develop` si existe.
//
// Uso:
//   node scripts/clone-apps.mjs           # clona las que falten
//   node scripts/clone-apps.mjs --dry-run # solo dice qué haría
//
// Usa `gh repo clone` (respeta la sesión de `gh auth login`, necesaria en repos privados).
// No toca apps que ya están en disco: para actualizarlas, `git pull` dentro de cada una.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { appsEnElGitDeLaRaiz, explicaPeligro } from "./git-raiz.mjs";

export const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

export function planClone(root, data) {
  // Devuelve { toClone: [{ name, path, repo }], present: [name], errors: [texto] }
  const toClone = [];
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
    if (!app.repo || !REPO_RE.test(app.repo)) {
      errors.push(
        `app "${name}": "repo" debe ser "dueño/nombre" (tiene ${JSON.stringify(app.repo ?? null)})`,
      );
      continue;
    }
    toClone.push({ name, path: app.path, repo: app.repo });
  }
  return { toClone, present, errors };
}

function main() {
  const root = process.cwd();
  const dryRun = process.argv.includes("--dry-run");
  const data = JSON.parse(readFileSync(join(root, "feature_list.json"), "utf8"));
  const { toClone, present, errors } = planClone(root, data);
  // Nunca se mete un repo de app en una carpeta que el git de la raíz registra o registró.
  const peligro = appsEnElGitDeLaRaiz(root, toClone.map((a) => a.path));
  if (peligro.length > 0) {
    console.log(`[FAIL]  ${explicaPeligro(peligro)}`);
    console.log("[FAIL]  No se clonó ninguna app.");
    process.exit(1);
  }
  for (const name of present) console.log(`[OK]    app "${name}" ya está en disco`);
  for (const e of errors) console.log(`[FAIL]  ${e}`);
  for (const app of toClone) {
    console.log(`[..]    clonando ${app.repo} → ${app.path}${dryRun ? " (dry-run)" : ""}`);
    if (dryRun) continue;
    execFileSync("gh", ["repo", "clone", app.repo, app.path], { cwd: root, stdio: "inherit" });
    try {
      execFileSync("git", ["checkout", "develop"], { cwd: join(root, app.path), stdio: "ignore" });
      console.log(`[OK]    ${app.path} en la rama develop`);
    } catch {
      console.log(`[WARN]  ${app.path}: sin rama develop; queda en la rama por defecto`);
    }
  }
  process.exit(errors.length ? 1 : 0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
