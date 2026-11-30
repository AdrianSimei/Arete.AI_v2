// Pruebas de scripts/create-apps.mjs. Corren con `node --test` (sin dependencias).
// `gh` y `git` se simulan: ninguna prueba toca GitHub.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp, planCreate } from "./create-apps.mjs";

const tmp = () => mkdtempSync(join(tmpdir(), "create-apps-"));
const APP = { name: "front", path: "front", repo: "yo/mi-front", template: "AdrianSimei/sdd-template-front" };
const NO_EXISTE = {
  ok: false,
  stdout: "",
  stderr: "GraphQL: Could not resolve to a Repository with the name 'yo/mi-front'. (repository)",
};
const info = (isEmpty, tpl) =>
  JSON.stringify({
    isEmpty,
    templateRepository: tpl ? { name: tpl.split("/")[1], owner: { login: tpl.split("/")[0] } } : null,
  });

// Simulador: `respuestas` es una lista de [patrón, respuesta | función]. Se usa la primera
// cuyo patrón aparece en el comando; una función recibe cuántas veces se ha llamado.
function fake(respuestas) {
  const calls = [];
  const veces = new Map();
  const run = (cmd, args) => {
    const line = `${cmd} ${args.join(" ")}`;
    calls.push(line);
    for (const [patron, resp] of respuestas) {
      if (line.includes(patron)) {
        const n = (veces.get(patron) ?? 0) + 1;
        veces.set(patron, n);
        return typeof resp === "function" ? resp(n) : resp;
      }
    }
    return { ok: true, stdout: "", stderr: "" };
  };
  return { run, calls };
}
const OK = { ok: true, stdout: "", stderr: "" };
const sinEspera = async () => {};

// ── planCreate ──────────────────────────────────────────────────────────────

test("plan: crea las apps que faltan en disco y salta las presentes", () => {
  const root = tmp();
  mkdirSync(join(root, "back"));
  const plan = planCreate(root, {
    apps: {
      front: { path: "front", repo: "yo/mi-front", template: "AdrianSimei/sdd-template-front" },
      back: { path: "back", repo: "yo/mi-back", template: "AdrianSimei/sdd-template-back" },
    },
  });
  assert.deepEqual(plan.errors, []);
  assert.deepEqual(plan.present, ["back"]);
  assert.deepEqual(plan.toCreate, [APP]);
  rmSync(root, { recursive: true });
});

test("plan: rechaza huecos {{…}}, falta de template, repo = template y falta de path", () => {
  const root = tmp();
  const plan = planCreate(root, {
    apps: {
      a: { path: "a", repo: "{{GITHUB_OWNER}}/{{FRONT_REPO}}", template: "t/front" },
      b: { path: "b", repo: "yo/b" },
      c: { path: "c", repo: "T/Front", template: "t/front" },
      d: { repo: "yo/d", template: "t/front" },
    },
  });
  const errors = plan.errors.join("\n");
  assert.match(errors, /app "a": "repo" debe ser "dueño\/nombre"/);
  assert.match(errors, /app "b": "template" debe ser "dueño\/nombre" \(tiene null\)/);
  assert.match(errors, /app "c": "repo" y "template" son el mismo repo/);
  assert.match(errors, /app "d": falta "path"/);
  assert.deepEqual(plan.toCreate, []);
  rmSync(root, { recursive: true });
});

test("plan: dos apps no pueden compartir repo ni carpeta", () => {
  const root = tmp();
  const plan = planCreate(root, {
    apps: {
      a: { path: "app", repo: "yo/uno", template: "t/front" },
      b: { path: "app", repo: "YO/UNO", template: "t/back" },
    },
  });
  const errors = plan.errors.join("\n");
  assert.match(errors, /apps "a" y "b": mismo "repo"/);
  assert.match(errors, /apps "a" y "b": mismo "path"/);
  rmSync(root, { recursive: true });
});

test("plan: sin apps registradas no hay nada que crear ni errores", () => {
  const root = tmp();
  assert.deepEqual(planCreate(root, {}), { toCreate: [], present: [], errors: [] });
  rmSync(root, { recursive: true });
});

// ── createApp ───────────────────────────────────────────────────────────────

test("crea el repo desde la plantilla, espera a que tenga contenido, clona y sube develop", async () => {
  const { run, calls } = fake([
    ["repo view yo/mi-front --json isEmpty,templateRepository", NO_EXISTE],
    // GitHub tarda: vacío dos veces y luego ya tiene contenido.
    ["repo view yo/mi-front --json isEmpty", (n) => ({ ok: true, stdout: info(n < 3), stderr: "" })],
    ["ls-remote", { ok: false, stdout: "", stderr: "" }], // develop aún no existe
  ]);
  const r = await createApp("/raiz", APP, { run, sleep: sinEspera });
  assert.deepEqual(r, { ok: true, creado: true, avisos: [] });
  assert.deepEqual(calls, [
    "gh repo view yo/mi-front --json isEmpty,templateRepository",
    "gh repo create yo/mi-front --template AdrianSimei/sdd-template-front --private",
    "gh repo view yo/mi-front --json isEmpty",
    "gh repo view yo/mi-front --json isEmpty",
    "gh repo view yo/mi-front --json isEmpty",
    "gh repo clone yo/mi-front front",
    "git -C /raiz/front ls-remote --exit-code --heads origin develop",
    "git -C /raiz/front checkout -b develop",
    "git -C /raiz/front push -u origin develop",
  ]);
});

test("--public crea el repo público", async () => {
  const { run, calls } = fake([
    ["isEmpty,templateRepository", NO_EXISTE],
    ["--json isEmpty", { ok: true, stdout: info(false), stderr: "" }],
  ]);
  await createApp("/raiz", APP, { run, sleep: sinEspera, visibility: "public" });
  assert.ok(calls.includes("gh repo create yo/mi-front --template AdrianSimei/sdd-template-front --public"));
});

test("retoma: el repo ya existe y viene de la misma plantilla → no lo crea de nuevo", async () => {
  const { run, calls } = fake([
    // GitHub puede devolver el dueño con otras mayúsculas.
    ["isEmpty,templateRepository", { ok: true, stdout: info(false, "adriansimei/SDD-Template-Front"), stderr: "" }],
    ["--json isEmpty", { ok: true, stdout: info(false), stderr: "" }],
    ["ls-remote", OK], // develop ya está en el remoto
  ]);
  const r = await createApp("/raiz", APP, { run, sleep: sinEspera });
  assert.deepEqual(r, { ok: true, creado: false, avisos: [] });
  assert.ok(!calls.some((c) => c.includes("repo create")));
  assert.ok(calls.includes("git -C /raiz/front checkout develop"));
  assert.ok(!calls.some((c) => c.includes("push")));
});

test("el repo existe pero NO viene de la plantilla → se detiene sin crear ni clonar", async () => {
  for (const origen of [null, "otro/molde"]) {
    const { run, calls } = fake([
      ["isEmpty,templateRepository", { ok: true, stdout: info(false, origen), stderr: "" }],
    ]);
    const r = await createApp("/raiz", APP, { run, sleep: sinEspera });
    assert.equal(r.ok, false);
    assert.match(r.error, /ya existe y no viene de la plantilla AdrianSimei\/sdd-template-front/);
    assert.match(r.error, /pnpm apps:clone/);
    assert.equal(calls.length, 1);
  }
});

test("error de red o de permisos al consultar → NO crea nada a ciegas", async () => {
  const { run, calls } = fake([
    ["isEmpty,templateRepository", { ok: false, stdout: "", stderr: "error connecting to api.github.com" }],
  ]);
  const r = await createApp("/raiz", APP, { run, sleep: sinEspera });
  assert.equal(r.ok, false);
  assert.match(r.error, /no se pudo consultar yo\/mi-front.*No se creó nada/);
  assert.deepEqual(calls, ["gh repo view yo/mi-front --json isEmpty,templateRepository"]);
});

test("gh no instalado (el comando ni arranca) → error, nada creado", async () => {
  const { run, calls } = fake([["gh ", { ok: false, stdout: "", stderr: "spawnSync gh ENOENT" }]]);
  const r = await createApp("/raiz", APP, { run, sleep: sinEspera });
  assert.equal(r.ok, false);
  assert.equal(calls.length, 1);
});

test("falla la creación (p. ej. la plantilla no existe) → error con el motivo, sin clonar", async () => {
  const { run, calls } = fake([
    ["isEmpty,templateRepository", NO_EXISTE],
    ["repo create", { ok: false, stdout: "", stderr: "aviso\nHTTP 404: template not found" }],
  ]);
  const r = await createApp("/raiz", APP, { run, sleep: sinEspera });
  assert.equal(r.ok, false);
  assert.match(r.error, /no se pudo crear yo\/mi-front: HTTP 404: template not found/);
  assert.ok(!calls.some((c) => c.includes("clone")));
});

test("GitHub no termina de copiar la plantilla → no clona un repo vacío y dice que se repita", async () => {
  let esperas = 0;
  const { run, calls } = fake([
    ["isEmpty,templateRepository", NO_EXISTE],
    ["--json isEmpty", { ok: true, stdout: info(true), stderr: "" }],
  ]);
  const r = await createApp("/raiz", APP, { run, sleep: async () => void esperas++, intentos: 4 });
  assert.equal(r.ok, false);
  assert.match(r.error, /aún no terminó de copiar la plantilla.*Repite `pnpm apps:crear`/);
  assert.equal(calls.filter((c) => c.endsWith("--json isEmpty")).length, 4);
  assert.equal(esperas, 3); // no espera tras el último intento
  assert.ok(!calls.some((c) => c.includes("clone")));
});

test("una consulta que falla o llega a medias durante la espera se reintenta", async () => {
  const { run } = fake([
    ["isEmpty,templateRepository", NO_EXISTE],
    [
      "--json isEmpty",
      (n) => (n === 1 ? { ok: false, stdout: "", stderr: "timeout" } : n === 2 ? { ok: true, stdout: "{", stderr: "" } : { ok: true, stdout: info(false), stderr: "" }),
    ],
  ]);
  assert.equal((await createApp("/raiz", APP, { run, sleep: sinEspera })).ok, true);
});

test("falla la descarga → error que dice que el repo ya está creado y que se repita", async () => {
  const { run } = fake([
    ["isEmpty,templateRepository", NO_EXISTE],
    ["--json isEmpty", { ok: true, stdout: info(false), stderr: "" }],
    ["repo clone", { ok: false, stdout: "", stderr: "fatal: unable to access" }],
  ]);
  const r = await createApp("/raiz", APP, { run, sleep: sinEspera });
  assert.equal(r.ok, false);
  assert.match(r.error, /está creado pero no se pudo descargar en front: fatal: unable to access/);
});

test("falla subir develop → la app queda creada, con aviso y el comando para hacerlo a mano", async () => {
  const { run } = fake([
    ["isEmpty,templateRepository", NO_EXISTE],
    ["--json isEmpty", { ok: true, stdout: info(false), stderr: "" }],
    ["ls-remote", { ok: false, stdout: "", stderr: "" }],
    ["push", { ok: false, stdout: "", stderr: "remote: Permission denied" }],
  ]);
  const r = await createApp("/raiz", APP, { run, sleep: sinEspera });
  assert.equal(r.ok, true);
  assert.equal(r.avisos.length, 1);
  assert.match(r.avisos[0], /Permission denied.*git -C front checkout -b develop && git -C front push -u origin develop/);
});
