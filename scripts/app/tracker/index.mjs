#!/usr/bin/env node
// index.mjs — Interfaz NEUTRAL del tracker de backlog.
//
// Carga el adaptador concreto según feature_list.json → tracker.adapter y expone
// dos operaciones. El resto del arnés (el leader) solo habla con este archivo;
// nunca con un tracker concreto. Cambiar de backend = cambiar tracker.adapter.
//
// CONTRATO (lo cumple TODO adaptador: github, azure-devops, cualquiera):
//   - El tracker remoto es la ÚNICA fuente de verdad; feature_list.json es un espejo.
//   - pull(tracker)             : remoto → local, SOBRESCRIBE el espejo.
//   - push(tracker, id, status) : local → remoto, INMEDIATO en cada cambio de estado.
//   Regla del arnés (AGENTS.md §3): nunca edites el estado en local sin empujarlo al
//   acto. Así el pull-sobrescribe nunca pierde nada, con cualquier tracker.
//
// Uso:
//   node scripts/tracker/index.mjs pull                 # remoto → feature_list.json
//   node scripts/tracker/index.mjs push <id> <status>   # estado local → remoto

import { readFileSync } from "node:fs";

const STATUSES = ["pending", "spec_ready", "in_progress", "in_review", "done", "blocked"];

function loadTrackerConfig() {
  const data = JSON.parse(readFileSync("feature_list.json", "utf8"));
  return data.tracker ?? { adapter: "github" };
}

async function loadAdapter(name) {
  switch (name) {
    case "github":
      return import("./github.mjs");
    case "azure-devops":
      return import("./azure-devops.mjs");
    default:
      throw new Error(`Adaptador de tracker desconocido: "${name}"`);
  }
}

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  const tracker = loadTrackerConfig();
  const adapter = await loadAdapter(tracker.adapter);

  if (cmd === "pull") {
    await adapter.pull(tracker);
  } else if (cmd === "push") {
    const [idOrName, status] = args;
    if (!idOrName || !STATUSES.includes(status)) {
      console.error(`uso: push <id|name> <${STATUSES.join("|")}>`);
      process.exit(1);
    }
    await adapter.push(tracker, idOrName, status);
  } else {
    console.error("uso: node scripts/tracker/index.mjs <pull|push> [...]");
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(`[tracker] ${e.message}`);
  process.exit(1);
});
