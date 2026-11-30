#!/usr/bin/env node
// index.mjs (ROOT) — ORQUESTADOR multi-app del tracker.
//
// El root NO habla directo con el tablero: delega en el tracker de cada app
// (`<app>/scripts/tracker/index.mjs`). Cada app filtra por su propio repo
// (tracker.github.repo), así que:
//   - la colisión de ids entre repos desaparece (front #19 ≠ back #19: cada
//     tracker solo ve las cards de SU repo);
//   - el guard Ref-C (no cerrar una feature SDD sin su `specs/<name>/`) corre
//     dentro del tracker de la app, donde el spec vive local.
// El humano interactúa por el root; no hace falta abrir una sesión por app.
//
// Uso:
//   node scripts/tracker/index.mjs pull [app|--all]         # default: --all
//   node scripts/tracker/index.mjs push <app> <id|name> <status>
//
// <app> = clave de feature_list.json → apps  (p.ej. "front", "back").

import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const STATUSES = ["pending", "spec_ready", "in_progress", "in_review", "done", "blocked"];

function loadApps() {
  const data = JSON.parse(readFileSync("feature_list.json", "utf8"));
  const apps = data.apps ?? {};
  if (!Object.keys(apps).length) {
    throw new Error("feature_list.json → apps está vacío; no hay a quién delegar.");
  }
  return apps;
}

function runAppTracker(name, app, args) {
  if (!app?.path) throw new Error(`La app "${name}" no tiene "path" en el registro.`);
  console.log(`\n▸ [${name}] (cwd: ${app.path}) tracker ${args.join(" ")}`);
  execFileSync("node", ["scripts/tracker/index.mjs", ...args], {
    cwd: app.path,
    stdio: "inherit",
  });
}

function resolveApp(apps, name) {
  if (!apps[name]) {
    throw new Error(`App desconocida: "${name}". Registradas: ${Object.keys(apps).join(", ")}.`);
  }
  return apps[name];
}

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  const apps = loadApps();

  if (cmd === "pull") {
    const target = args[0] ?? "--all";
    const names = target === "--all" ? Object.keys(apps) : [target];
    for (const n of names) runAppTracker(n, resolveApp(apps, n), ["pull"]);
  } else if (cmd === "push") {
    const [app, idOrName, status] = args;
    if (!app || !idOrName || !STATUSES.includes(status)) {
      console.error(
        `uso: push <app> <id|name> <${STATUSES.join("|")}>  ` +
          `— app ∈ {${Object.keys(apps).join(", ")}}`,
      );
      process.exit(1);
    }
    runAppTracker(app, resolveApp(apps, app), ["push", idOrName, status]);
  } else {
    console.error(
      "uso: node scripts/tracker/index.mjs <pull [app|--all] | push <app> <id|name> <status>>",
    );
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(`[tracker] ${e.message}`);
  process.exit(1);
});
