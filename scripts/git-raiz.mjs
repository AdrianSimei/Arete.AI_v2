// git-raiz.mjs (RAÍZ) — Freno contra un accidente real: que el git de la RAÍZ borre
// archivos del repo de una APP.
//
// Cada app vive en su propio repo, dentro de la carpeta de la raíz. Si la raíz también
// tiene git y ALGÚN commit suyo contiene la carpeta de una app (p. ej. `front/`), cambiar
// de rama o de commit en la raíz hace que git escriba y borre archivos en esa carpeta: son
// los mismos archivos físicos del repo de la app, y se pierden sin que nadie lo haya pedido.
//
// Regla: el git de la raíz NUNCA debe haber registrado la carpeta de una app. La raíz es
// un repo propio cuyo .gitignore excluye las carpetas de las apps desde el primer commit;
// este freno salta si esa protección se rompe (o si el historial ya venía sucio).

import { execFileSync } from "node:child_process";

function git(root, args) {
  return execFileSync("git", ["-C", root, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
}

// ¿Hay un git que gobierne la carpeta `root`? Cuenta tanto si `root` es la raíz de un repo
// como si está DENTRO del repo de otro (p. ej. el proyecto guardado en una carpeta con
// git): ese git de fuera puede borrar archivos de las apps igual.
export function raizTieneGit(root) {
  try {
    return git(root, ["rev-parse", "--is-inside-work-tree"]).trim() === "true";
  } catch {
    return false; // sin git, o git no instalado
  }
}

// Carpetas de app que el git de la raíz registra hoy o registró en algún commit alcanzable
// desde cualquier rama, etiqueta, rama remota o stash. Devuelve [{ path, donde }], con
// `donde` = "ahora" (está en el índice) o "historial" (solo en commits anteriores).
// Sin git en la raíz devuelve [] (no hay nada que pueda borrar archivos de las apps).
// Las rutas se resuelven desde `root`, así que también funciona si el git es de una carpeta
// superior.
export function appsEnElGitDeLaRaiz(root, appPaths) {
  if (!raizTieneGit(root)) return [];
  const out = [];
  for (const path of appPaths) {
    if (git(root, ["ls-files", "--", path]).trim() !== "") {
      out.push({ path, donde: "ahora" });
      continue;
    }
    let enHistorial = false;
    try {
      enHistorial = git(root, ["log", "--all", "--format=%H", "-1", "--", path]).trim() !== "";
    } catch {
      enHistorial = false; // repo sin commits
    }
    if (enHistorial) out.push({ path, donde: "historial" });
  }
  return out;
}

// Texto del problema, para mostrarlo igual desde cualquier script.
export function explicaPeligro(hallados) {
  const lista = hallados
    .map((h) => `${h.path}/ (${h.donde === "ahora" ? "registrada ahora" : "en commits anteriores"})`)
    .join(", ");
  return (
    `PELIGRO: el git de la raíz registra carpetas de app: ${lista}. Con un repo de app ` +
    "dentro de esa carpeta, cambiar de rama o de commit en la raíz borraría archivos de la " +
    "app. El repo de la raíz debe ignorar las carpetas de las apps (.gitignore) y su " +
    "historial no puede contenerlas. Ver docs/git-flow.md."
  );
}
