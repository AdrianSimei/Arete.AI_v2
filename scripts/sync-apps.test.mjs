// Pruebas de scripts/sync-apps.mjs. Corren con `node --test` (sin dependencias).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { execFileSync } from "node:child_process";
import {
  applyPlan,
  appsQueCambian,
  buildPlan,
  diffPlan,
  gitState,
  loadConfig,
  runSync,
  trabajoAMedias,
} from "./sync-apps.mjs";

function write(root, rel, content) {
  const full = join(root, rel);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

function read(root, rel) {
  return readFileSync(join(root, rel), "utf8");
}

// Escribe un archivo CON permiso de ejecución (como el lanzador de una skill).
function writeExec(root, rel, content) {
  write(root, rel, content);
  chmodSync(join(root, rel), 0o755);
}

// ¿Tiene permiso de ejecución? (el bit del dueño: lo único que git guarda del modo).
function isExec(root, rel) {
  return (statSync(join(root, rel)).mode & 0o100) !== 0;
}

// Windows no tiene permiso de ejecución en disco: estos tests no aplican allí.
const SIN_PERMISOS = { skip: process.platform === "win32" };

const LOCK = {
  version: 2,
  skills: {
    shadcn: { source: "shadcn/ui", installMode: "copy" },
    prisma: { source: "prisma/skills", installMode: "copy" },
  },
};

// Workspace mínimo: 2 apps (front, back), 3 agentes, 2 skills, docs comunes.
function fixture({ registry, lock = LOCK, apps = ["front", "back"] } = {}) {
  const root = mkdtempSync(join(tmpdir(), "sync-apps-"));
  write(root, "PRODUCT.md", "# Producto\n");
  write(root, "docs/specs.md", "# Specs\n");
  write(root, ".github/ISSUE_TEMPLATE/feature.yml", "name: Feature\n");
  write(root, ".claude/agents/leader.md", "---\nname: leader\n---\n");
  write(root, ".claude/agents/frontend-developer.md", "---\nname: fe\n---\n");
  write(root, ".claude/agents/backend-developer.md", "---\nname: be\n---\n");
  write(root, ".claude/skills/shadcn/SKILL.md", "shadcn\n");
  write(root, ".claude/skills/shadcn/rules/icons.md", "icons\n");
  write(root, ".claude/skills/prisma/SKILL.md", "prisma\n");
  if (lock) write(root, "skills-lock.json", JSON.stringify(lock));
  for (const a of apps) write(root, `${a}/AGENTS.md`, `# ${a}\n`);
  const data = registry ?? {
    apps: {
      front: { path: "front", agents: ["leader", "frontend-developer"], skills: ["shadcn"] },
      back: { path: "back", agents: ["leader", "backend-developer"], skills: ["prisma"] },
    },
    sync: {
      files: {
        "PRODUCT.md": "PRODUCT.md",
        "docs/specs.md": "docs/sistema/specs.md",
        ".github/ISSUE_TEMPLATE/feature.yml": ".github/ISSUE_TEMPLATE/feature.yml",
      },
      contracts: [{ from: "back/openapi.json", to: "front/contract/openapi.json" }],
    },
  };
  write(root, "feature_list.json", JSON.stringify(data));
  return root;
}

function plan(root) {
  return buildPlan(root, loadConfig(root));
}

// Captura lo que imprime fn: { code, out }.
function captura(fn) {
  const original = console.log;
  const lines = [];
  console.log = (...a) => lines.push(a.join(" "));
  try {
    return { code: fn(), out: lines.join("\n") };
  } finally {
    console.log = original;
  }
}

// git aislado de la configuración del usuario (firma, hooks, plantillas).
function git(dir, ...args) {
  return execFileSync(
    "git",
    ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" } },
  );
}

// Convierte la carpeta de una app en su repo propio, con todo commiteado en `branch`.
function repoPropio(root, app, branch = "feature/7-x") {
  const dir = join(root, app);
  git(dir, "init", "-q", "-b", branch);
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "inicial");
  return dir;
}

function quiet(fn) {
  const original = console.log;
  console.log = () => {};
  try {
    return fn();
  } finally {
    console.log = original;
  }
}

test("copia archivos comunes, agentes y skills (con subcarpetas) a cada app", () => {
  const root = fixture();
  const p = plan(root);
  assert.deepEqual(p.errors, []);
  applyPlan(root, p);

  assert.equal(read(root, "front/PRODUCT.md"), "# Producto\n");
  assert.equal(read(root, "back/docs/sistema/specs.md"), "# Specs\n");
  assert.equal(read(root, "front/.github/ISSUE_TEMPLATE/feature.yml"), "name: Feature\n");
  assert.equal(read(root, "front/.claude/agents/frontend-developer.md"), "---\nname: fe\n---\n");
  assert.equal(read(root, "front/.claude/skills/shadcn/rules/icons.md"), "icons\n");
  assert.ok(existsSync(join(root, "back/.claude/skills/prisma/SKILL.md")));
  rmSync(root, { recursive: true });
});

test("cada app recibe SOLO sus agentes y skills", () => {
  const root = fixture();
  applyPlan(root, plan(root));
  assert.ok(!existsSync(join(root, "front/.claude/agents/backend-developer.md")));
  assert.ok(!existsSync(join(root, "front/.claude/skills/prisma")));
  assert.ok(!existsSync(join(root, "back/.claude/agents/frontend-developer.md")));
  assert.ok(!existsSync(join(root, "back/.claude/skills/shadcn")));
  rmSync(root, { recursive: true });
});

test("genera skills-lock.json filtrado a las skills de la app, conservando la versión", () => {
  const root = fixture();
  applyPlan(root, plan(root));
  const lock = JSON.parse(read(root, "front/skills-lock.json"));
  assert.equal(lock.version, 2);
  assert.deepEqual(Object.keys(lock.skills), ["shadcn"]);
  assert.deepEqual(lock.skills.shadcn, LOCK.skills.shadcn);
  rmSync(root, { recursive: true });
});

test("genera docs/sistema/README.md con la tabla de origen → copia", () => {
  const root = fixture();
  applyPlan(root, plan(root));
  const readme = read(root, "front/docs/sistema/README.md");
  assert.match(readme, /No edites estos archivos aquí/);
  assert.match(readme, /\| `docs\/specs.md` \| `docs\/sistema\/specs.md` \|/);
  // Lo que no va a docs/sistema sale en la segunda tabla ("tampoco se editan aquí").
  const [docs, otros] = readme.split("Otras copias");
  assert.doesNotMatch(docs, /`PRODUCT\.md` \| `PRODUCT\.md`/);
  assert.match(otros, /\| `PRODUCT\.md` \| `PRODUCT\.md` \|/);
  assert.match(otros, /feature\.yml/);
  assert.doesNotMatch(readme, /docs\/individual/);
  rmSync(root, { recursive: true });
});

test("tras aplicar, la comprobación no encuentra diferencias (y aplicar de nuevo no cambia nada)", () => {
  const root = fixture();
  applyPlan(root, plan(root));
  assert.deepEqual(diffPlan(root, plan(root)).diffs, []);
  assert.deepEqual(applyPlan(root, plan(root)).diffs, []);
  rmSync(root, { recursive: true });
});

test("detecta una copia editada dentro de la app (distinto)", () => {
  const root = fixture();
  applyPlan(root, plan(root));
  write(root, "front/docs/sistema/specs.md", "editado a mano\n");
  const { diffs } = diffPlan(root, plan(root));
  assert.deepEqual(diffs, [
    { app: "front", tipo: "distinto", ruta: "docs/sistema/specs.md", origen: "app" },
  ]);
  rmSync(root, { recursive: true });
});

test("sin force NO pisa una copia editada en la app, ni escribe nada más (todo o nada)", () => {
  const root = fixture();
  applyPlan(root, plan(root));
  write(root, "front/docs/sistema/specs.md", "editado a mano\n");
  rmSync(join(root, "back/PRODUCT.md")); // algo que solo falta, en otra app
  const result = applyPlan(root, plan(root));
  assert.equal(result.applied, false);
  assert.deepEqual(result.conflicts, [
    { app: "front", tipo: "distinto", ruta: "docs/sistema/specs.md", origen: "app" },
  ]);
  assert.equal(read(root, "front/docs/sistema/specs.md"), "editado a mano\n");
  assert.ok(!existsSync(join(root, "back/PRODUCT.md")));
  rmSync(root, { recursive: true });
});

test("con force pisa la copia editada y escribe lo que faltaba", () => {
  const root = fixture();
  applyPlan(root, plan(root));
  write(root, "front/docs/sistema/specs.md", "editado a mano\n");
  rmSync(join(root, "back/PRODUCT.md"));
  const result = applyPlan(root, plan(root), { force: true });
  assert.equal(result.applied, true);
  assert.equal(read(root, "front/docs/sistema/specs.md"), "# Specs\n");
  assert.equal(read(root, "back/PRODUCT.md"), "# Producto\n");
  rmSync(root, { recursive: true });
});

test("si cambió la FUENTE (la copia sigue como la dejó el sync), se actualiza sin force", () => {
  const root = fixture();
  applyPlan(root, plan(root));
  write(root, "docs/specs.md", "# Specs v2\n");
  write(root, ".claude/agents/leader.md", "---\nname: leader\n---\nv2\n");
  const { diffs } = diffPlan(root, plan(root));
  assert.ok(diffs.length > 0);
  assert.ok(diffs.every((d) => d.origen === "fuente" || d.tipo === "falta"));
  const result = applyPlan(root, plan(root));
  assert.equal(result.applied, true);
  assert.deepEqual(result.conflicts, []);
  assert.equal(read(root, "front/docs/sistema/specs.md"), "# Specs v2\n");
  assert.equal(read(root, "back/.claude/agents/leader.md"), "---\nname: leader\n---\nv2\n");
  assert.deepEqual(diffPlan(root, plan(root)).diffs, []);
  rmSync(root, { recursive: true });
});

test("fuente cambiada + copia editada en la app: conflicto solo por la editada", () => {
  const root = fixture();
  applyPlan(root, plan(root));
  write(root, "docs/specs.md", "# Specs v2\n"); // cambia la fuente
  write(root, "front/PRODUCT.md", "cambiado en la app\n"); // y se edita una copia
  const result = applyPlan(root, plan(root));
  assert.equal(result.applied, false);
  assert.deepEqual(result.conflicts.map((d) => `${d.app}:${d.ruta}`), ["front:PRODUCT.md"]);
  assert.equal(read(root, "front/docs/sistema/specs.md"), "# Specs\n"); // todo o nada
  rmSync(root, { recursive: true });
});

test("si la fuente deja de enviar un agente, la copia sobrante se borra sin force", () => {
  const root = fixture();
  applyPlan(root, plan(root));
  const data = JSON.parse(read(root, "feature_list.json"));
  data.apps.front.agents = ["leader"];
  write(root, "feature_list.json", JSON.stringify(data));
  const { diffs } = diffPlan(root, plan(root));
  assert.ok(
    diffs.some(
      (d) => d.tipo === "sobra" && d.ruta === ".claude/agents/frontend-developer.md" && d.origen === "fuente",
    ),
  );
  assert.equal(applyPlan(root, plan(root)).applied, true);
  assert.ok(!existsSync(join(root, "front/.claude/agents/frontend-developer.md")));
  rmSync(root, { recursive: true });
});

test("sin registro previo (.sync-estado.json) una copia distinta cuenta como cambiada en la app", () => {
  const root = fixture();
  applyPlan(root, plan(root));
  rmSync(join(root, "front/.sync-estado.json"));
  write(root, "docs/specs.md", "# Specs v2\n");
  const result = applyPlan(root, plan(root));
  assert.equal(result.applied, false);
  assert.ok(result.conflicts.every((d) => d.app === "front" && d.origen === "app"));
  assert.equal(applyPlan(root, plan(root), { force: true }).applied, true);
  assert.ok(existsSync(join(root, "front/.sync-estado.json")));
  rmSync(root, { recursive: true });
});

test(".sync-estado.json registra la huella de cada copia y la comprobación exige que esté", () => {
  const root = fixture();
  applyPlan(root, plan(root));
  const st = JSON.parse(read(root, "front/.sync-estado.json"));
  assert.equal(st.version, 1);
  assert.match(st.archivos["PRODUCT.md"], /^[0-9a-f]{64}$/);
  assert.ok(st.archivos[".claude/skills/shadcn/rules/icons.md"]);
  assert.ok(!(".sync-estado.json" in st.archivos));
  rmSync(join(root, "back/.sync-estado.json"));
  assert.deepEqual(diffPlan(root, plan(root)).diffs, [
    { app: "back", tipo: "falta", ruta: ".sync-estado.json" },
  ]);
  rmSync(root, { recursive: true });
});

test(".sync-estado.json editado a mano se regenera sin conflicto", () => {
  const root = fixture();
  applyPlan(root, plan(root));
  write(root, "front/.sync-estado.json", JSON.stringify({ version: 1, archivos: {} }));
  const result = applyPlan(root, plan(root));
  // Con el registro vaciado, las copias no tienen huella registrada, pero coinciden con
  // la fuente: no son diferencias. Solo se regenera el estado.
  assert.equal(result.applied, true);
  assert.deepEqual(result.diffs.map((d) => d.ruta), [".sync-estado.json"]);
  rmSync(root, { recursive: true });
});

test("error: .sync-estado.json ilegible o con formato inesperado", () => {
  const root = fixture();
  applyPlan(root, plan(root));
  write(root, "front/.sync-estado.json", "{no es json");
  assert.match(plan(root).errors.join("\n"), /app "front": \.sync-estado\.json ilegible/);
  write(root, "front/.sync-estado.json", JSON.stringify({ version: 2, archivos: {} }));
  assert.match(plan(root).errors.join("\n"), /formato inesperado/);
  rmSync(root, { recursive: true });
});

test("lo que solo falta se escribe sin force", () => {
  const root = fixture();
  applyPlan(root, plan(root));
  rmSync(join(root, "front/.claude/agents/leader.md"));
  const result = applyPlan(root, plan(root));
  assert.equal(result.applied, true);
  assert.deepEqual(result.conflicts, []);
  assert.ok(existsSync(join(root, "front/.claude/agents/leader.md")));
  rmSync(root, { recursive: true });
});

test("detecta una copia que falta", () => {
  const root = fixture();
  applyPlan(root, plan(root));
  rmSync(join(root, "back/PRODUCT.md"));
  assert.deepEqual(diffPlan(root, plan(root)).diffs, [
    { app: "back", tipo: "falta", ruta: "PRODUCT.md" },
  ]);
  rmSync(root, { recursive: true });
});

test("lo que sobra en carpetas gestionadas se detecta y se borra (incluidas carpetas vacías)", () => {
  const root = fixture();
  applyPlan(root, plan(root));
  write(root, "front/.claude/agents/agente-suelto.md", "x");
  write(root, "front/.claude/skills/vieja/SKILL.md", "x");
  write(root, "front/docs/sistema/obsoleto.md", "x");
  const tipos = diffPlan(root, plan(root)).diffs.map((d) => `${d.tipo}:${d.ruta}`).sort();
  assert.deepEqual(tipos, [
    "sobra:.claude/agents/agente-suelto.md",
    "sobra:.claude/skills/vieja/SKILL.md",
    "sobra:docs/sistema/obsoleto.md",
  ]);
  assert.equal(applyPlan(root, plan(root)).applied, false); // sobra = conflicto
  assert.ok(existsSync(join(root, "front/.claude/agents/agente-suelto.md")));
  applyPlan(root, plan(root), { force: true });
  assert.ok(!existsSync(join(root, "front/.claude/agents/agente-suelto.md")));
  assert.ok(!existsSync(join(root, "front/.claude/skills/vieja")));
  assert.ok(existsSync(join(root, "front/.claude/skills"))); // la carpeta gestionada se conserva
  rmSync(root, { recursive: true });
});

test("no toca archivos propios de la app fuera de las carpetas gestionadas", () => {
  const root = fixture();
  write(root, "front/.claude/settings.json", "{}");
  write(root, "front/docs/architecture.md", "propio\n");
  applyPlan(root, plan(root));
  assert.equal(read(root, "front/.claude/settings.json"), "{}");
  assert.equal(read(root, "front/docs/architecture.md"), "propio\n");
  assert.deepEqual(diffPlan(root, plan(root)).diffs, []);
  rmSync(root, { recursive: true });
});

test("una app sin clonar se omite sin error", () => {
  const root = fixture({ apps: ["front"] });
  const result = applyPlan(root, plan(root));
  assert.deepEqual(result.skipped, ["back"]);
  assert.ok(!existsSync(join(root, "back")));
  assert.deepEqual(diffPlan(root, plan(root)).diffs, []);
  rmSync(root, { recursive: true });
});

// ── Errores de configuración ────────────────────────────────────────────────

function registryWith(patch) {
  return {
    apps: {
      front: { path: "front", agents: ["leader"], skills: ["shadcn"], ...patch.front },
    },
    sync: { files: { "PRODUCT.md": "PRODUCT.md", ...patch.files }, contracts: patch.contracts ?? [] },
  };
}

test("error: agente que no existe", () => {
  const root = fixture({ registry: registryWith({ front: { agents: ["fantasma"] } }) });
  assert.match(plan(root).errors.join("\n"), /agente "fantasma" no existe/);
  rmSync(root, { recursive: true });
});

test("error: skill que no existe", () => {
  const root = fixture({ registry: registryWith({ front: { skills: ["fantasma"] } }) });
  assert.match(plan(root).errors.join("\n"), /skill "fantasma" no existe/);
  rmSync(root, { recursive: true });
});

test("error: origen de un archivo común que no existe", () => {
  const root = fixture({ registry: registryWith({ files: { "docs/nada.md": "docs/sistema/nada.md" } }) });
  assert.match(plan(root).errors.join("\n"), /origen "docs\/nada.md" no existe/);
  rmSync(root, { recursive: true });
});

test("error: rutas que salen de su carpeta o son absolutas", () => {
  const root = fixture({
    registry: registryWith({ files: { "../fuera.md": "x.md", "docs/specs.md": "/etc/x" } }),
  });
  const errors = plan(root).errors.join("\n");
  assert.match(errors, /"\.\.\/fuera\.md" debe ser relativa/);
  assert.match(errors, /"\/etc\/x" debe ser relativa/);
  rmSync(root, { recursive: true });
});

test("error: destino dentro de una carpeta de agentes/skills, generado por el script, o repetido", () => {
  const root = fixture({
    registry: registryWith({
      files: {
        "docs/specs.md": ".claude/agents/specs.md",
        ".github/ISSUE_TEMPLATE/feature.yml": "skills-lock.json",
        "CHECKPOINTS.md": ".sync-estado.json",
        "PRODUCT.md": "PRODUCT.md",
      },
    }),
  });
  // Segundo origen al mismo destino:
  const data = JSON.parse(read(root, "feature_list.json"));
  write(root, "OTRO.md", "otro\n");
  data.sync.files["OTRO.md"] = "PRODUCT.md";
  write(root, "feature_list.json", JSON.stringify(data));

  const errors = plan(root).errors.join("\n");
  assert.match(errors, /carpeta gestionada/);
  assert.match(errors, /"\.sync-estado\.json" lo genera este script/);
  assert.match(errors, /"skills-lock.json" lo genera este script/);
  assert.match(errors, /destino "PRODUCT.md" aparece dos veces/);
  rmSync(root, { recursive: true });
});

test("error: skill sin entrada en skills-lock.json, o sin lock", () => {
  const sinEntrada = fixture({ lock: { version: 2, skills: {} } });
  assert.match(plan(sinEntrada).errors.join("\n"), /skills sin entrada en skills-lock.json: shadcn/);
  rmSync(sinEntrada, { recursive: true });

  const sinLock = fixture({ lock: null });
  assert.match(plan(sinLock).errors.join("\n"), /falta skills-lock.json/);
  rmSync(sinLock, { recursive: true });
});

test("error: configuración con tipos inválidos", () => {
  const root = fixture({ registry: { apps: { front: { path: "front", agents: "leader" } } } });
  assert.throws(() => loadConfig(root), /"agents" debe ser una lista/);
  write(root, "feature_list.json", JSON.stringify({ apps: {}, sync: { files: [] } }));
  assert.throws(() => loadConfig(root), /sync.files debe ser un objeto/);
  write(root, "feature_list.json", JSON.stringify({ apps: { x: {} } }));
  assert.throws(() => loadConfig(root), /falta "path"/);
  rmSync(root, { recursive: true });
});

// ── Contratos entre apps ────────────────────────────────────────────────────

test("contrato: si aún no existe en ningún lado, no hay diferencia", () => {
  const root = fixture();
  applyPlan(root, plan(root));
  assert.deepEqual(diffPlan(root, plan(root)).diffs, []);
  rmSync(root, { recursive: true });
});

test("contrato: falta en el front → se detecta y aplicar lo copia", () => {
  const root = fixture();
  applyPlan(root, plan(root));
  write(root, "back/openapi.json", '{"openapi":"3.1.0"}');
  assert.deepEqual(diffPlan(root, plan(root)).diffs, [
    {
      app: "contrato",
      tipo: "falta",
      ruta: "front/contract/openapi.json",
      from: "back/openapi.json",
      to: "front/contract/openapi.json",
    },
  ]);
  applyPlan(root, plan(root));
  assert.equal(read(root, "front/contract/openapi.json"), '{"openapi":"3.1.0"}');
  assert.deepEqual(diffPlan(root, plan(root)).diffs, []);
  rmSync(root, { recursive: true });
});

test("contrato: copia del front distinta del back → se actualiza sin force (no es conflicto)", () => {
  const root = fixture();
  write(root, "back/openapi.json", '{"v":2}');
  write(root, "front/contract/openapi.json", '{"v":1}');
  applyPlan(root, { ...plan(root), contracts: [] }); // sincroniza lo demás, no el contrato
  const { diffs } = diffPlan(root, plan(root));
  assert.deepEqual(diffs, [
    {
      app: "contrato",
      tipo: "distinto",
      ruta: "front/contract/openapi.json ≠ back/openapi.json",
      from: "back/openapi.json",
      to: "front/contract/openapi.json",
    },
  ]);
  const result = applyPlan(root, plan(root));
  assert.equal(result.applied, true);
  assert.deepEqual(result.conflicts, []);
  assert.equal(read(root, "front/contract/openapi.json"), '{"v":2}');
  rmSync(root, { recursive: true });
});

test("contrato: copia en el front sin origen en el back → aviso, no fallo", () => {
  const root = fixture();
  applyPlan(root, plan(root));
  write(root, "front/contract/openapi.json", "{}");
  const result = diffPlan(root, plan(root));
  assert.deepEqual(result.diffs, []);
  assert.match(result.warnings.join("\n"), /no su origen "back\/openapi.json"/);
  rmSync(root, { recursive: true });
});

test("contrato: front sin clonar → no hay diferencia ni se crea la carpeta", () => {
  const root = fixture({ apps: ["back"] });
  write(root, "back/openapi.json", "{}");
  applyPlan(root, plan(root));
  assert.deepEqual(diffPlan(root, plan(root)).diffs, []);
  assert.ok(!existsSync(join(root, "front")));
  rmSync(root, { recursive: true });
});

// ── Permiso de ejecución ────────────────────────────────────────────────────

const LANZADOR = ".claude/skills/shadcn/scripts/lanzador";

test("permiso: la copia de un ejecutable queda ejecutable; el resto, no", SIN_PERMISOS, () => {
  const root = fixture();
  writeExec(root, LANZADOR, "#!/bin/sh\n");
  applyPlan(root, plan(root));
  assert.equal(read(root, `front/${LANZADOR}`), "#!/bin/sh\n");
  assert.equal(isExec(root, `front/${LANZADOR}`), true);
  assert.equal(isExec(root, "front/.claude/skills/shadcn/SKILL.md"), false);
  assert.equal(isExec(root, "front/skills-lock.json"), false); // generado por el sync
  assert.equal(isExec(root, "front/.sync-estado.json"), false);
  assert.deepEqual(diffPlan(root, plan(root)).diffs, []);
  rmSync(root, { recursive: true });
});

test("permiso: un archivo común (sync.files) ejecutable también conserva el permiso", SIN_PERMISOS, () => {
  const root = fixture();
  chmodSync(join(root, "PRODUCT.md"), 0o755);
  applyPlan(root, plan(root));
  assert.equal(isExec(root, "front/PRODUCT.md"), true);
  assert.equal(isExec(root, "back/PRODUCT.md"), true);
  assert.equal(isExec(root, "front/docs/sistema/specs.md"), false);
  rmSync(root, { recursive: true });
});

test("permiso: copia igual pero SIN permiso → se detecta y se arregla sin force", SIN_PERMISOS, () => {
  // El caso real: el molde de la app traía el lanzador como 100644.
  const root = fixture();
  writeExec(root, LANZADOR, "#!/bin/sh\n");
  applyPlan(root, plan(root));
  chmodSync(join(root, "front", LANZADOR), 0o644);

  const { diffs } = diffPlan(root, plan(root));
  assert.deepEqual(diffs, [{ app: "front", tipo: "permiso", ruta: LANZADOR, exec: true }]);

  const result = applyPlan(root, plan(root));
  assert.equal(result.applied, true);
  assert.deepEqual(result.conflicts, []); // un permiso no es trabajo que se pierda
  assert.equal(isExec(root, `front/${LANZADOR}`), true);
  assert.equal(read(root, `front/${LANZADOR}`), "#!/bin/sh\n");
  assert.deepEqual(diffPlan(root, plan(root)).diffs, []);
  rmSync(root, { recursive: true });
});

test("permiso: copia ejecutable cuya fuente NO lo es → se le quita", SIN_PERMISOS, () => {
  const root = fixture();
  applyPlan(root, plan(root));
  chmodSync(join(root, "back/docs/sistema/specs.md"), 0o755);
  assert.deepEqual(diffPlan(root, plan(root)).diffs, [
    { app: "back", tipo: "permiso", ruta: "docs/sistema/specs.md", exec: false },
  ]);
  assert.equal(applyPlan(root, plan(root)).applied, true);
  assert.equal(isExec(root, "back/docs/sistema/specs.md"), false);
  rmSync(root, { recursive: true });
});

test("permiso: si la fuente gana o pierde el permiso, la copia lo sigue", SIN_PERMISOS, () => {
  const root = fixture();
  write(root, LANZADOR, "#!/bin/sh\n"); // aún sin permiso
  applyPlan(root, plan(root));
  assert.equal(isExec(root, `front/${LANZADOR}`), false);

  chmodSync(join(root, LANZADOR), 0o755);
  assert.equal(applyPlan(root, plan(root)).applied, true);
  assert.equal(isExec(root, `front/${LANZADOR}`), true);

  chmodSync(join(root, LANZADOR), 0o644);
  assert.equal(applyPlan(root, plan(root)).applied, true);
  assert.equal(isExec(root, `front/${LANZADOR}`), false);
  rmSync(root, { recursive: true });
});

test("permiso: contenido cambiado en la fuente + permiso perdido → un solo cambio que arregla ambos", SIN_PERMISOS, () => {
  const root = fixture();
  writeExec(root, LANZADOR, "#!/bin/sh\n");
  applyPlan(root, plan(root));
  chmodSync(join(root, "front", LANZADOR), 0o644);
  writeExec(root, LANZADOR, "#!/bin/sh\necho v2\n");

  const { diffs } = diffPlan(root, plan(root));
  assert.deepEqual(
    diffs.filter((d) => d.ruta === LANZADOR),
    [{ app: "front", tipo: "distinto", ruta: LANZADOR, origen: "fuente" }],
  );
  assert.equal(applyPlan(root, plan(root)).applied, true);
  assert.equal(read(root, `front/${LANZADOR}`), "#!/bin/sh\necho v2\n");
  assert.equal(isExec(root, `front/${LANZADOR}`), true);
  rmSync(root, { recursive: true });
});

test("permiso: copia editada en la app sigue siendo conflicto; con force queda bien y ejecutable", SIN_PERMISOS, () => {
  const root = fixture();
  writeExec(root, LANZADOR, "#!/bin/sh\n");
  applyPlan(root, plan(root));
  write(root, `front/${LANZADOR}`, "editado en la app\n");
  chmodSync(join(root, "front", LANZADOR), 0o644);

  const sinForce = applyPlan(root, plan(root));
  assert.equal(sinForce.applied, false);
  assert.deepEqual(sinForce.conflicts.map((d) => d.ruta), [LANZADOR]);
  assert.equal(isExec(root, `front/${LANZADOR}`), false); // todo o nada

  assert.equal(applyPlan(root, plan(root), { force: true }).applied, true);
  assert.equal(read(root, `front/${LANZADOR}`), "#!/bin/sh\n");
  assert.equal(isExec(root, `front/${LANZADOR}`), true);
  rmSync(root, { recursive: true });
});

test("permiso: git de la app registra el ejecutable como 100755", SIN_PERMISOS, () => {
  const root = fixture();
  writeExec(root, LANZADOR, "#!/bin/sh\n");
  const front = repoPropio(root, "front", "chore/sync-permisos");
  assert.equal(applyPlan(root, plan(root)).applied, true);
  git(front, "add", "-A");
  const modos = git(front, "ls-files", "-s", "--", LANZADOR, ".claude/skills/shadcn/SKILL.md");
  assert.match(modos, new RegExp(`^100755 .*\\t${LANZADOR}$`, "m"));
  assert.match(modos, /^100644 .*\t\.claude\/skills\/shadcn\/SKILL\.md$/m);
  rmSync(root, { recursive: true });
});

test("permiso: arreglarlo cuenta como escribir en la app (lo frena el trabajo a medias)", SIN_PERMISOS, () => {
  const root = fixture();
  writeExec(root, LANZADOR, "#!/bin/sh\n");
  applyPlan(root, plan(root));
  const front = repoPropio(root, "front");
  chmodSync(join(front, LANZADOR), 0o644); // cambio de permiso: es del sync, no frena
  write(root, "front/src/pagina.tsx", "a medias\n"); // trabajo de otro: sí frena

  const frenado = applyPlan(root, plan(root));
  assert.equal(frenado.applied, false);
  assert.deepEqual(frenado.blocked, [
    { app: "front", branch: "feature/7-x", rutas: ["src/pagina.tsx"] },
  ]);
  assert.equal(isExec(root, `front/${LANZADOR}`), false);

  assert.equal(applyPlan(root, plan(root), { allowDirty: true }).applied, true);
  assert.equal(isExec(root, `front/${LANZADOR}`), true);
  rmSync(root, { recursive: true });
});

test("runSync --check: un permiso desalineado sale con 1 y dice qué archivo y qué le falta", SIN_PERMISOS, () => {
  const root = fixture();
  writeExec(root, LANZADOR, "#!/bin/sh\n");
  quiet(() => runSync(root, { check: false }));
  assert.equal(quiet(() => runSync(root, { check: true })), 0);
  chmodSync(join(root, "front", LANZADOR), 0o644);

  const { code, out } = captura(() => runSync(root, { check: true }));
  assert.equal(code, 1);
  assert.match(out, /\[front\] permiso \(debe ser ejecutable\): \.claude\/skills\/shadcn\/scripts\/lanzador/);
  assert.equal(isExec(root, `front/${LANZADOR}`), false); // --check solo lee

  assert.equal(quiet(() => runSync(root, { check: false })), 0);
  assert.equal(quiet(() => runSync(root, { check: true })), 0);
  rmSync(root, { recursive: true });
});

// ── CLI ─────────────────────────────────────────────────────────────────────

test("runSync --check: 1 con copias desalineadas, 0 tras sincronizar", () => {
  const root = fixture();
  assert.equal(quiet(() => runSync(root, { check: true })), 1);
  assert.equal(quiet(() => runSync(root, { check: false })), 0);
  assert.equal(quiet(() => runSync(root, { check: true })), 0);
  rmSync(root, { recursive: true });
});

test("runSync: sin --force sale con 1 ante conflictos y no toca la app; con --force, 0", () => {
  const root = fixture();
  quiet(() => runSync(root, { check: false }));
  write(root, "front/PRODUCT.md", "cambiado en la app\n");
  assert.equal(quiet(() => runSync(root, { check: false })), 1);
  assert.equal(read(root, "front/PRODUCT.md"), "cambiado en la app\n");
  assert.equal(quiet(() => runSync(root, { check: false, force: true })), 0);
  assert.equal(read(root, "front/PRODUCT.md"), "# Producto\n");
  rmSync(root, { recursive: true });
});

test("contrato desactualizado + copia editada: sin force no escribe NADA (ni el contrato)", () => {
  const root = fixture();
  applyPlan(root, plan(root));
  write(root, "back/openapi.json", '{"v":2}');
  write(root, "front/contract/openapi.json", '{"v":1}');
  write(root, "front/PRODUCT.md", "cambiado en la app\n");
  const result = applyPlan(root, plan(root));
  assert.equal(result.applied, false);
  assert.deepEqual(result.conflicts.map((d) => d.ruta), ["PRODUCT.md"]);
  assert.equal(read(root, "front/contract/openapi.json"), '{"v":1}');
  rmSync(root, { recursive: true });
});

test("runSync: configuración inválida sale con 1 y no escribe nada", () => {
  const root = fixture({ registry: registryWith({ front: { agents: ["fantasma"] } }) });
  assert.equal(quiet(() => runSync(root, { check: false })), 1);
  assert.ok(!existsSync(join(root, "front/PRODUCT.md")));
  rmSync(root, { recursive: true });
});

// ── Estado git de cada app ──────────────────────────────────────────────────

test("gitState: una carpeta sin git no es un repo propio", () => {
  const root = fixture();
  assert.deepEqual(gitState(join(root, "front")), { repo: false });
  rmSync(root, { recursive: true });
});

test("gitState: una carpeta DENTRO del repo de otro no cuenta como repo propio", () => {
  const root = fixture();
  git(root, "init", "-q", "-b", "main"); // la raíz con git; front es solo una subcarpeta
  assert.deepEqual(gitState(join(root, "front")), { repo: false });
  assert.equal(gitState(root).repo, true);
  rmSync(root, { recursive: true });
});

test("gitState: repo limpio → rama y sin cambios; repo sin commits también da su rama", () => {
  const root = fixture();
  const dir = join(root, "front");
  git(dir, "init", "-q", "-b", "develop");
  const nuevo = gitState(dir); // aún sin ningún commit
  assert.equal(nuevo.branch, "develop");
  assert.equal(nuevo.sinCommits, true);
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "inicial");
  assert.deepEqual(gitState(dir), { repo: true, branch: "develop", dirty: [], sinCommits: false });
  rmSync(root, { recursive: true });
});

test("gitState: lista modificados, nuevos sin seguimiento, borrados y renombrados (ruta nueva)", () => {
  const root = fixture();
  write(root, "front/src/a.ts", "a\n");
  write(root, "front/src/viejo nombre.ts", "contenido largo para que git detecte el renombrado\n");
  write(root, "front/src/borrado.ts", "x\n");
  const dir = repoPropio(root, "front");
  write(root, "front/src/a.ts", "a2\n"); // modificado
  write(root, "front/src/nuevo.ts", "n\n"); // sin seguimiento
  rmSync(join(dir, "src/borrado.ts")); // borrado
  git(dir, "mv", "src/viejo nombre.ts", "src/nuevo nombre.ts"); // renombrado (con espacio)
  assert.deepEqual(gitState(dir).dirty.sort(), [
    "src/a.ts",
    "src/borrado.ts",
    "src/nuevo nombre.ts",
    "src/nuevo.ts",
  ]);
  rmSync(root, { recursive: true });
});

test("gitState: HEAD suelto → branch null", () => {
  const root = fixture();
  const dir = repoPropio(root, "front");
  git(dir, "checkout", "-q", "--detach");
  assert.equal(gitState(dir).branch, null);
  rmSync(root, { recursive: true });
});

// ── Freno: trabajo a medias en el repo de una app ───────────────────────────

test("app con repo limpio: el sync escribe y el plan sabe en qué rama", () => {
  const root = fixture();
  repoPropio(root, "front", "chore/sync-docs");
  const p = plan(root);
  const result = applyPlan(root, p);
  assert.equal(result.applied, true);
  assert.deepEqual(result.blocked, []);
  const front = appsQueCambian(p, result.diffs).find((a) => a.name === "front");
  assert.equal(front.git.branch, "chore/sync-docs");
  rmSync(root, { recursive: true });
});

test("trabajo sin commitear en una app: no escribe NADA en ninguna app y dice qué archivos", () => {
  const root = fixture();
  repoPropio(root, "front");
  write(root, "front/src/pagina.tsx", "a medias\n"); // otro agente trabajando en front
  const p = plan(root);
  const result = applyPlan(root, p);
  assert.equal(result.applied, false);
  assert.deepEqual(result.blocked, [
    { app: "front", branch: "feature/7-x", rutas: ["src/pagina.tsx"] },
  ]);
  assert.ok(!existsSync(join(root, "front/PRODUCT.md")));
  assert.ok(!existsSync(join(root, "back/PRODUCT.md"))); // todo o nada: back tampoco
  rmSync(root, { recursive: true });
});

test("con allowDirty escribe aunque haya trabajo sin commitear, sin tocarlo", () => {
  const root = fixture();
  repoPropio(root, "front");
  write(root, "front/src/pagina.tsx", "a medias\n");
  const result = applyPlan(root, plan(root), { allowDirty: true });
  assert.equal(result.applied, true);
  assert.equal(read(root, "front/PRODUCT.md"), "# Producto\n");
  assert.equal(read(root, "front/src/pagina.tsx"), "a medias\n");
  rmSync(root, { recursive: true });
});

test("las copias de un sync anterior sin commitear NO cuentan como trabajo a medias", () => {
  const root = fixture();
  repoPropio(root, "front");
  assert.equal(applyPlan(root, plan(root)).applied, true); // deja copias sin commitear
  write(root, "docs/specs.md", "# Specs v2\n"); // se corrige la fuente y se repite
  const result = applyPlan(root, plan(root));
  assert.equal(result.applied, true);
  assert.equal(read(root, "front/docs/sistema/specs.md"), "# Specs v2\n");
  rmSync(root, { recursive: true });
});

test("si el sync no va a escribir en esa app, su trabajo a medias no frena a las demás", () => {
  const root = fixture();
  repoPropio(root, "front");
  applyPlan(root, plan(root));
  git(join(root, "front"), "add", "-A");
  git(join(root, "front"), "commit", "-q", "-m", "sync");
  write(root, "front/src/pagina.tsx", "a medias\n"); // front queda a medias…
  write(root, ".claude/agents/backend-developer.md", "---\nname: be\n---\nv2\n"); // …y solo cambia back
  const p = plan(root);
  const { diffs } = diffPlan(root, p);
  assert.deepEqual(trabajoAMedias(p, diffs), []);
  assert.equal(applyPlan(root, p).applied, true);
  rmSync(root, { recursive: true });
});

test("el contrato cuenta como escritura en la app que lo recibe (y su copia es del sync)", () => {
  const root = fixture();
  repoPropio(root, "front");
  applyPlan(root, plan(root));
  git(join(root, "front"), "add", "-A");
  git(join(root, "front"), "commit", "-q", "-m", "sync");
  write(root, "back/openapi.json", '{"v":1}');
  // Front limpio: el contrato entra.
  assert.equal(applyPlan(root, plan(root)).applied, true);
  assert.equal(read(root, "front/contract/openapi.json"), '{"v":1}');
  // La copia del contrato sin commitear no frena el siguiente sync…
  write(root, "back/openapi.json", '{"v":2}');
  assert.equal(applyPlan(root, plan(root)).applied, true);
  // …pero trabajo ajeno en front sí frena la llegada de un contrato nuevo.
  write(root, "front/src/pagina.tsx", "a medias\n");
  write(root, "back/openapi.json", '{"v":3}');
  const result = applyPlan(root, plan(root));
  assert.equal(result.applied, false);
  assert.deepEqual(result.blocked.map((b) => b.app), ["front"]);
  assert.equal(read(root, "front/contract/openapi.json"), '{"v":2}');
  rmSync(root, { recursive: true });
});

test("conflicto + trabajo a medias: force solo no basta; hacen falta los dos permisos", () => {
  const root = fixture();
  repoPropio(root, "front");
  applyPlan(root, plan(root));
  git(join(root, "front"), "add", "-A");
  git(join(root, "front"), "commit", "-q", "-m", "sync");
  write(root, "front/PRODUCT.md", "cambiado en la app\n"); // conflicto (copia editada)
  write(root, "front/src/pagina.tsx", "a medias\n"); // trabajo a medias
  assert.equal(applyPlan(root, plan(root), { force: true }).applied, false);
  assert.equal(applyPlan(root, plan(root), { allowDirty: true }).applied, false);
  assert.equal(read(root, "front/PRODUCT.md"), "cambiado en la app\n");
  assert.equal(applyPlan(root, plan(root), { force: true, allowDirty: true }).applied, true);
  assert.equal(read(root, "front/PRODUCT.md"), "# Producto\n");
  rmSync(root, { recursive: true });
});

test("runSync: trabajo a medias → sale 1 y nombra la app, la rama y el archivo", () => {
  const root = fixture();
  repoPropio(root, "front", "feature/7-alta-atleta");
  write(root, "front/src/pagina.tsx", "a medias\n");
  const { code, out } = captura(() => runSync(root, { check: false }));
  assert.equal(code, 1);
  assert.match(out, /\[front\] tiene 1 archivo\(s\) sin commitear \(rama "feature\/7-alta-atleta"\): src\/pagina\.tsx/);
  assert.match(out, /--permitir-cambios/);
  assert.match(out, /no se escribió nada en ninguna app/);
  assert.equal(captura(() => runSync(root, { check: false, allowDirty: true })).code, 0);
  rmSync(root, { recursive: true });
});

test("runSync: dice en qué rama quedaron las copias y avisa si es main/develop o no hay repo", () => {
  const root = fixture();
  repoPropio(root, "front", "chore/sync-docs");
  repoPropio(root, "back", "develop");
  let { code, out } = captura(() => runSync(root, { check: false }));
  assert.equal(code, 0);
  assert.match(out, /\[OK\].*\[front\] copias escritas en la rama "chore\/sync-docs"/);
  assert.match(out, /\[WARN\].*\[back\] copias escritas en "develop".*checkout -b chore\/sync-<tema>/);

  const sinRepo = fixture();
  ({ code, out } = captura(() => runSync(sinRepo, { check: false })));
  assert.equal(code, 0);
  assert.match(out, /\[WARN\].*\[front\] no es un repo git propio/);
  rmSync(root, { recursive: true });
  rmSync(sinRepo, { recursive: true });
});

test("runSync --check no se frena por trabajo a medias (solo lee)", () => {
  const root = fixture();
  repoPropio(root, "front");
  quiet(() => runSync(root, { check: false }));
  write(root, "front/src/pagina.tsx", "a medias\n");
  assert.equal(quiet(() => runSync(root, { check: true })), 0);
  rmSync(root, { recursive: true });
});

test("runSync: en un repo recién creado (sin commits) no avisa de rama protegida", () => {
  const root = fixture();
  git(join(root, "front"), "init", "-q", "-b", "main");
  // Sus archivos propios aún no tienen commit: es trabajo sin commitear y frena…
  assert.equal(captura(() => runSync(root, { check: false })).code, 1);
  // …y al permitirlo, dice que las copias irán en el primer commit, sin el aviso de main.
  const { code, out } = captura(() => runSync(root, { check: false, allowDirty: true }));
  assert.equal(code, 0);
  assert.match(out, /\[OK\].*\[front\] copias escritas en "main" \(repo aún sin commits/);
  assert.doesNotMatch(out, /\[front\].*no recibe commits directos/);
  rmSync(root, { recursive: true });
});
