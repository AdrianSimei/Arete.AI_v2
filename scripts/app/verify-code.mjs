#!/usr/bin/env node
// verify-code.mjs — Comprobaciones de CÓDIGO de esta app: typecheck + lint + test.
//
// Es la ÚNICA definición de "verificar el código" de la app. La usan:
//   - su propio `pnpm verify` (después del check:harness) y, con él, su hook Stop;
//   - el verify del root (feature_list.json → apps → verify).
//
// Si la app aún no está instalada, avisa y termina en 0, así el arnés funciona desde el
// minuto cero. El root NO comprueba esto: confía en que cada app se salte a sí misma.
//
// "Instalada" = su package.json declara dependencias Y existe node_modules/. Solo
// node_modules/ NO basta: pnpm crea uno vacío al correr cualquier script, aunque la app
// no declare nada.
//
// Ojo, según cómo se invoque (detalle en docs/verification.md):
//   - con `node` (así lo llama el root) o sin dependencias declaradas: se salta con aviso;
//   - con `pnpm verify` DENTRO de la app (y su hook Stop) y dependencias declaradas pero
//     sin instalar: pnpm las INSTALA antes de correr este script, así que el aviso no
//     llega y se verifica de verdad. Pasa en el primer verify de una app recién clonada.

import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const YELLOW = "\x1b[33m";
const RED = "\x1b[31m";
const RESET = "\x1b[0m";

function estadoInstalacion() {
  let pkg;
  try {
    pkg = JSON.parse(readFileSync("package.json", "utf8"));
  } catch (e) {
    return { error: `package.json ilegible: ${e.message}` };
  }
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  if (Object.keys(deps).length === 0) return { instalada: false, motivo: "package.json no declara dependencias" };
  if (!existsSync("node_modules")) return { instalada: false, motivo: "no existe node_modules/" };
  return { instalada: true };
}

const estado = estadoInstalacion();
if (estado.error) {
  console.log(`${RED}[FAIL]${RESET}  ${estado.error}`);
  process.exit(1);
}
if (!estado.instalada) {
  console.log(
    `${YELLOW}[WARN]${RESET}  app sin instalar (${estado.motivo}): se omiten typecheck, ` +
      "lint y test. Instala su stack con pnpm install (ver AGENTS.md §0).",
  );
  process.exit(0);
}

// En orden y deteniéndose en el primer fallo, igual que encadenarlos con &&.
for (const script of ["typecheck", "lint", "test"]) {
  const r = spawnSync("pnpm", ["run", script], {
    stdio: "inherit",
    shell: process.platform === "win32", // pnpm es pnpm.cmd en Windows
  });
  if (r.error) {
    console.log(`${RED}[FAIL]${RESET}  no se pudo ejecutar pnpm: ${r.error.message}`);
    process.exit(1);
  }
  if (r.status !== 0) process.exit(r.status ?? 1);
}
