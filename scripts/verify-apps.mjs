#!/usr/bin/env node
// verify-apps.mjs — Corre el verify de las apps IMPLICADAS por la feature en curso.
//
// Implementa la verificación selectiva por domains: cada app del registro
// (feature_list.json → apps) declara sus domains; una feature activa las apps cuya
// lista de domains interseca con los suyos. Cada app es autocontenida: su verify se
// ejecuta DENTRO de su carpeta (cd <path> && <verify>), sin acoplamiento entre apps.
//
// Uso:
//   node scripts/verify-apps.mjs           # todas las apps instaladas (root = registro-solo)
//   node scripts/verify-apps.mjs --all     # idem (explícito)
//   node scripts/verify-apps.mjs front     # una app concreta por nombre (para enfocar)
//
// El root NO decide si una app está instalada ni asume su stack: solo ejecuta el
// verify registrado de cada una. Es responsabilidad de ese verify saltarse a sí mismo
// (aviso + exit 0) mientras la app no esté instalada — las apps Node lo hacen con
// <app>/scripts/verify-code.mjs (ver docs/verification.md). Así una app que no sea Node
// (Python, Go…) funciona aquí sin que el root sepa nada de ella.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { execSync } from "node:child_process";

const RESET = "\x1b[0m";
const RED = "\x1b[31m";
const GREEN = "\x1b[32m";
const YELLOW = "\x1b[33m";
const ok = (m) => console.log(`${GREEN}[OK]${RESET}    ${m}`);
const warn = (m) => console.log(`${YELLOW}[WARN]${RESET}  ${m}`);
const fail = (m) => console.log(`${RED}[FAIL]${RESET}  ${m}`);

const data = JSON.parse(readFileSync("feature_list.json", "utf8"));
const apps = Object.entries(data.apps ?? {});
if (apps.length === 0) {
  warn("sin apps registradas; nada que verificar aquí");
  process.exit(0);
}

const arg = process.argv[2];

function selectApps() {
  if (arg && arg !== "--all") {
    const found = apps.filter(([name]) => name === arg);
    if (found.length === 0) {
      fail(`app "${arg}" no está en el registro (${apps.map(([n]) => n).join(", ")})`);
      process.exit(1);
    }
    return found;
  }
  // Root registro-solo: las features viven en cada app, así que la selección por domains
  // de "la feature in_progress del root" ya no aplica. Sin arg → todas las apps; para
  // enfocar el trabajo en una, usa `verify <app>` (o el `verify` propio de esa app).
  return apps;
}

let errors = 0;
for (const [name, app] of selectApps()) {
  console.log(`\n── verify de "${name}" (${app.path}) ─────────────────`);
  try {
    execSync(app.verify, { cwd: app.path, stdio: "inherit" });
    ok(`app "${name}": verify sin errores`);
  } catch {
    fail(`app "${name}" en rojo`);
    errors++;
  }
}

process.exit(errors === 0 ? 0 : 1);
