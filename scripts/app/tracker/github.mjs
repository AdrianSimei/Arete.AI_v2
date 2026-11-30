// github.mjs — Adaptador de GitHub Projects (usa la CLI `gh`).
//
// Requisitos:
//   - gh autenticado con scope `project`:  gh auth login -s project
//   - feature_list.json → tracker.github = { owner, projectNumber, statusField?, repo? }
//
// MULTI-REPO: si varios repos (p. ej. front y back) comparten UN Project, pon en cada
// repo `tracker.github.repo` (ej. "mi-org/mi-repo-back"). El pull/push filtrará solo
// las tarjetas de ese repo. Sin `repo`, opera sobre todas las tarjetas del Project.
//
// FUENTE DE VERDAD: el tablero. `feature_list.json` es un espejo desechable; toda
// edición local del estado de una feature se empuja al tablero en el acto (ver la
// regla dura en AGENTS.md §3). Por eso `pull` sobrescribe sin miedo: nada vive solo
// en local.
//
// Convenio de metadatos vía LABELS del issue (robusto, visible en el tablero):
//   - Estado           → columna del campo Status (Backlog / Spec Ready / …)
//   - complexity:<v>    → label, v ∈ {trivial, baja, media, compleja}   (default: media)
//   - domain:<d>        → uno o varios labels (ui, api, ia, supabase, …)
//   - name:<slug>       → label opcional; si falta, se deriva del título
//   - sdd:false         → label opcional para desactivar SDD (por defecto sdd = true)
// La descripción y los acceptance se leen del cuerpo del issue (los acceptance como
// viñetas `- …`).
//
// ⚠️ Funcional pero SIN validar contra un Project real (requiere auth + tablero).

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const STATUS_TO_COLUMN = {
  pending: "Backlog",
  spec_ready: "Spec Ready",
  in_progress: "In Progress",
  in_review: "In review",
  done: "Done",
  blocked: "Blocked",
};
const COLUMN_TO_STATUS = Object.fromEntries(
  Object.entries(STATUS_TO_COLUMN).map(([k, v]) => [v, k]),
);

function gh(args) {
  return execFileSync("gh", args, { encoding: "utf8" });
}

function requireConfig(tracker) {
  const cfg = tracker.github ?? {};
  if (!cfg.owner || !cfg.projectNumber) {
    throw new Error(
      "Falta config: feature_list.json → tracker.github = { owner, projectNumber }",
    );
  }
  return { statusField: "Status", ...cfg };
}

// Tildes y ñ pasan a su letra base ("Añadir catálogo" → "Anadir catalogo") en vez de
// borrarse ("a-adir-cat-logo"): NFD separa la letra de su marca y se quitan las marcas.
function sinTildes(s) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}
function slug(s) {
  return sinTildes(s)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

// Nombre de la feature (= carpeta specs/<name>/ y rama feature/<id>-<name>). Orden:
//   1. el label `name:<slug>`, si existe;
//   2. el prefijo del título cuando sigue el convenio "<slug> — <descripción>" y ese
//      prefijo ya es un slug (minúsculas, números y guiones);
//   3. el título entero pasado a slug (cards antiguas sin convenio);
//   4. `issue-<número>` si lo anterior queda vacío (título solo de emojis o símbolos),
//      para no crear una carpeta specs/ sin nombre.
// Las tildes se quitan ANTES de buscar el convenio: "diseño-x — y" → "diseno-x".
// pull, findItem y push lo calculan AQUÍ: si cada uno lo calculara a su manera, `push`
// por nombre no encontraría las cards que `pull` nombró de otro modo.
function nombreDesdeTitulo(titulo) {
  const m = titulo.match(/^\s*([a-z0-9]+(?:-[a-z0-9]+)*)\s+[—–]\s+\S/);
  return m ? m[1] : null;
}
export function nombreFeature(item) {
  const meta = parseLabels(item.labels ?? item.content?.labels ?? []);
  const titulo = sinTildes(sanitizarTextoRemoto(item.content?.title ?? "sin-titulo", 200));
  const nombre = slug(meta.nameLabel ?? nombreDesdeTitulo(titulo) ?? titulo);
  if (nombre) return nombre;
  const numero = item.content?.number;
  return numero != null ? `issue-${numero}` : "sin-titulo";
}

// Lee los metadatos SDD desde las labels del issue (no del cuerpo).
function parseLabels(labels = []) {
  const names = labels
    .map((l) => (typeof l === "string" ? l : l?.name))
    .filter(Boolean);
  const complexity = names.find((n) => n.startsWith("complexity:"))?.split(":")[1];
  const domains = names
    .filter((n) => n.startsWith("domain:"))
    .map((n) => n.split(":")[1]);
  const nameLabel = names.find((n) => n.startsWith("name:"))?.split(":")[1];
  const sdd = !names.includes("sdd:false");
  return { complexity, domains, nameLabel, sdd };
}

// Neutraliza texto libre que llega del tablero remoto (título, cuerpo y acceptance del
// issue). El tablero es escribible por cualquiera que pueda abrir un issue, así que ese
// texto es DATO NO CONFIABLE: los agentes del arnés (leader/spec_author) leen estos campos
// desde feature_list.json como metadatos de backlog. Quitamos los caracteres de control y
// de escape (C0 salvo \t y \n, DEL y el rango C1) —que podrían colar secuencias ANSI o
// romper el espejo— y acotamos la longitud para que un issue gigante no lo inunde. El
// resultado es texto plano; una entrada benigna se conserva salvo el recorte por longitud.
function sanitizarTextoRemoto(texto, maxLen = 2000) {
  if (typeof texto !== "string") return "";
  const limpio = texto
    .replace(/\r\n?/g, "\n") // CRLF/CR → LF; conserva \t y \n como whitespace normal
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, "");
  return limpio.length > maxLen ? limpio.slice(0, maxLen) : limpio;
}

// Criterios de aceptación = las viñetas de la sección "Criterios de aceptación" del
// cuerpo (cualquier nivel de título, sin distinguir mayúsculas ni acentos; también vale
// "Acceptance criteria"). SOLO esa sección: el resto del cuerpo —contexto, alternativas
// entre las que elegir, notas— no son requisitos, y el spec_author convierte cada
// criterio en un requisito obligatorio con su test. Una sub-sección dentro de la de
// criterios sigue contando; la sección termina en el siguiente título de igual o
// mayor nivel. Se quitan las casillas de checklist ("- [ ] …") y se ignoran las viñetas
// dentro de bloques de código.
// Si la card no tiene esa sección (cards antiguas), se usan todas las viñetas del
// cuerpo, como antes, y `seccion: false` permite a pull avisarlo.
const RE_TITULO_MD = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const RE_VINETA_MD = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/;
function esTituloCriterios(texto) {
  const plano = texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  return /^(criterios de aceptacion|acceptance criteria)\b/.test(plano);
}
export function parseAcceptance(body = "") {
  const todas = [];
  const enSeccion = [];
  let nivelSeccion = 0; // > 0 mientras estamos dentro de la sección de criterios
  let hallada = false;
  let enCodigo = false;
  for (const linea of String(body).split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(linea)) {
      enCodigo = !enCodigo;
      continue;
    }
    if (enCodigo) continue;
    const titulo = linea.match(RE_TITULO_MD);
    if (titulo) {
      const nivel = titulo[1].length;
      if (esTituloCriterios(titulo[2])) {
        nivelSeccion = nivel;
        hallada = true;
      } else if (nivelSeccion && nivel <= nivelSeccion) {
        nivelSeccion = 0;
      }
      continue;
    }
    const vineta = linea.match(RE_VINETA_MD);
    if (!vineta) continue;
    const texto = vineta[1].replace(/^\[[ xX]\]\s*/, "").trim();
    if (!texto) continue;
    todas.push(texto);
    if (nivelSeccion) enSeccion.push(texto);
  }
  return hallada ? { criterios: enSeccion, seccion: true } : { criterios: todas, seccion: false };
}

// Filtra por repo cuando varios repos comparten un mismo Project (multi-repo).
function matchesRepo(cfg, item) {
  if (!cfg.repo) return true;
  const repo = item.content?.repository ?? "";
  return repo === cfg.repo || repo.endsWith(`/${cfg.repo}`) || repo.endsWith(cfg.repo);
}

function itemList(cfg) {
  const raw = gh([
    "project", "item-list", String(cfg.projectNumber),
    "--owner", cfg.owner, "--format", "json", "-L", "200",
  ]);
  return (JSON.parse(raw).items ?? []).filter((it) => matchesRepo(cfg, it));
}

export async function pull(tracker) {
  const cfg = requireConfig(tracker);
  const items = itemList(cfg);
  const data = JSON.parse(readFileSync("feature_list.json", "utf8"));

  // El tablero es la fuente de verdad: sobrescribimos el espejo local. Todo el texto
  // libre del issue (título, cuerpo, acceptance) es dato no confiable → se sanea en el
  // borde, antes de entrar a `data`, para no envenenar lo que leen los agentes.
  const avisos = [];
  data.features = items.map((it) => {
    const title = sanitizarTextoRemoto(it.content?.title ?? "sin-titulo", 200);
    const body = it.content?.body ?? "";
    const meta = parseLabels(it.labels ?? it.content?.labels ?? []);
    const id = it.content?.number ?? it.id;
    const name = nombreFeature(it);
    const status = COLUMN_TO_STATUS[it.status];
    if (it.status && !status) {
      avisos.push(`#${id} ${name}: columna "${it.status}" desconocida → se toma como pending`);
    }
    const acc = parseAcceptance(body);
    // Solo importa en las pendientes: son las que el spec_author va a convertir en spec.
    if ((status ?? "pending") === "pending") {
      if (!acc.seccion) {
        avisos.push(
          `#${id} ${name}: sin sección "Criterios de aceptación" — se usan todas las ` +
            `viñetas del cuerpo como criterios (${acc.criterios.length})`,
        );
      } else if (acc.criterios.length === 0) {
        avisos.push(`#${id} ${name}: sección "Criterios de aceptación" vacía — 0 criterios`);
      }
    }
    return {
      id,
      name,
      title,
      description: sanitizarTextoRemoto(body.trim(), 8000),
      complexity: meta.complexity ?? "media",
      domains: meta.domains,
      sdd: meta.sdd,
      status: status ?? "pending",
      acceptance: acc.criterios.map((a) => sanitizarTextoRemoto(a, 500)),
    };
  });

  writeFileSync("feature_list.json", JSON.stringify(data, null, 2) + "\n");
  console.log(`[tracker:github] pull OK — ${data.features.length} features sincronizadas`);
  for (const a of avisos) console.log(`[tracker:github] AVISO ${a}`);
}

// Resuelve los node-ids necesarios para editar el campo Status (single-select).
function statusFieldMeta(cfg) {
  const raw = gh([
    "project", "field-list", String(cfg.projectNumber),
    "--owner", cfg.owner, "--format", "json",
  ]);
  const field = (JSON.parse(raw).fields ?? []).find((f) => f.name === cfg.statusField);
  if (!field) throw new Error(`El Project no tiene el campo "${cfg.statusField}"`);
  return field; // { id, options: [{ id, name }] }
}

function projectId(cfg) {
  const raw = gh([
    "project", "view", String(cfg.projectNumber),
    "--owner", cfg.owner, "--format", "json",
  ]);
  return JSON.parse(raw).id;
}

// ── Guard Ref-C: una feature SDD no llega a Done sin su carpeta de spec ─────────
// Archivos de spec obligatorios según complexity (misma regla que check-harness.mjs):
// trivial/baja embeben el diseño en requirements.md; media/compleja llevan design.md.
function specRequiredFiles(complexity) {
  const files = ["requirements.md", "tasks.md"];
  if (complexity && !["trivial", "baja"].includes(complexity)) files.push("design.md");
  return files;
}

// Puro y testeable: archivos de spec que FALTAN para poder cerrar la feature.
// sdd:false → [] (card sin pipeline propio: fix pequeño o absorbida en otra feature).
export function specFaltante({ name, complexity, sdd }, baseDir = "specs") {
  if (!sdd) return [];
  const dir = join(baseDir, name);
  return specRequiredFiles(complexity).filter((f) => !existsSync(join(dir, f)));
}

// Localiza el item del Project por número de issue O por name-label/slug del título.
// Dentro de un repo (cfg.repo) el número es único; el name es único en todo el workspace.
function findItem(cfg, idOrName) {
  const items = itemList(cfg);
  const asNum = String(idOrName).trim();
  if (/^\d+$/.test(asNum)) {
    const byNum = items.find((it) => String(it.content?.number ?? it.id) === asNum);
    if (byNum) return byNum;
  }
  return items.find((it) => nombreFeature(it) === idOrName);
}

export async function push(tracker, idOrName, status) {
  const cfg = requireConfig(tracker);
  const column = STATUS_TO_COLUMN[status];
  if (!column) throw new Error(`Status inválido: "${status}"`);

  const item = findItem(cfg, idOrName);
  if (!item) throw new Error(`No encuentro la feature "${idOrName}" en el Project`);

  const meta = parseLabels(item.labels ?? item.content?.labels ?? []);
  const name = nombreFeature(item);

  // Guard Ref-C: no marcamos Done una feature SDD sin su carpeta de spec.
  if (status === "done") {
    const faltan = specFaltante({ name, complexity: meta.complexity, sdd: meta.sdd });
    if (faltan.length) {
      throw new Error(
        `No puedo mover "${name}" a Done: falta ` +
          faltan.map((f) => `specs/${name}/${f}`).join(", ") +
          ".\n  → Si la card no lleva SDD propio (fix pequeño o absorbida en otra feature), ponle el label sdd:false.",
      );
    }
  }

  const field = statusFieldMeta(cfg);
  const option = field.options.find((o) => o.name === column);
  if (!option) throw new Error(`El campo Status no tiene la columna "${column}"`);

  gh([
    "project", "item-edit",
    "--id", item.id,
    "--project-id", projectId(cfg),
    "--field-id", field.id,
    "--single-select-option-id", option.id,
  ]);
  console.log(`[tracker:github] push OK — "${name}" (#${item.content?.number ?? item.id}) → ${column}`);
}
