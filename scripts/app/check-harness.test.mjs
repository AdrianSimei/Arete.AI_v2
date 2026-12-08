// Pruebas de la regla 3 de scripts/app/check-harness.mjs (specs presentes). El spec se
// commitea en la rama feature/<id>-<name> de su feature y llega a develop con su PR
// (docs/git-flow.md): fuera de esa rama no está en el árbol, y no debe ser un fallo.
// Corren con `node --test` (sin dependencias).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "check-harness.mjs");
const ENV = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" };

function write(root, rel, content = "x\n") {
  const full = join(root, rel);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

function git(dir, ...args) {
  return execFileSync(
    "git",
    ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: ENV },
  );
}

function harness(dir) {
  const r = spawnSync("node", [SCRIPT], { cwd: dir, encoding: "utf8", env: ENV });
  return { code: r.status, out: r.stdout + r.stderr };
}

function backlog(dir, feature) {
  write(dir, "feature_list.json", JSON.stringify({ features: [feature] }));
}

const FEATURE = { id: 40, name: "x-nueva", sdd: true, complexity: "baja", status: "spec_ready" };

function spec(dir, name = FEATURE.name) {
  write(dir, `specs/${name}/requirements.md`);
  write(dir, `specs/${name}/tasks.md`);
}

// App con git en develop, sin el spec en el árbol.
function appEnDevelop() {
  const dir = mkdtempSync(join(tmpdir(), "check-harness-"));
  git(dir, "init", "-q", "-b", "develop");
  write(dir, "README.md");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "base");
  return dir;
}

test("spec en el árbol: exit 0", (t) => {
  const dir = appEnDevelop();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  backlog(dir, FEATURE);
  spec(dir);
  const r = harness(dir);
  assert.equal(r.code, 0, r.out);
});

test("spec solo en su rama feature/<id>-<name> local: exit 0 y aviso con la ref", (t) => {
  const dir = appEnDevelop();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  git(dir, "switch", "-q", "-c", "feature/40-x-nueva");
  spec(dir);
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "spec");
  git(dir, "switch", "-q", "develop");
  backlog(dir, FEATURE);
  const r = harness(dir);
  assert.equal(r.code, 0, r.out);
  assert.match(
    r.out,
    /\[WARN\].*no está en este árbol; está en refs\/heads\/feature\/40-x-nueva/,
  );
});

test("spec solo en origin/feature/<id>-<name>: exit 0", (t) => {
  const dir = appEnDevelop();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  git(dir, "switch", "-q", "-c", "feature/40-x-nueva");
  spec(dir);
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "spec");
  git(dir, "update-ref", "refs/remotes/origin/feature/40-x-nueva", "HEAD");
  git(dir, "switch", "-q", "develop");
  git(dir, "branch", "-q", "-D", "feature/40-x-nueva");
  backlog(dir, FEATURE);
  const r = harness(dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /refs\/remotes\/origin\/feature\/40-x-nueva/);
});

test("spec ya mergeado a origin/develop y el árbol en una rama vieja: exit 0", (t) => {
  const dir = appEnDevelop();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  git(dir, "switch", "-q", "-c", "feature/41-otra");
  git(dir, "switch", "-q", "develop");
  spec(dir);
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "merge del spec");
  git(dir, "update-ref", "refs/remotes/origin/develop", "HEAD");
  git(dir, "switch", "-q", "feature/41-otra");
  backlog(dir, { ...FEATURE, status: "done" });
  const r = harness(dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /refs\/remotes\/origin\/develop/);
});

test("spec en ningún sitio: exit 1", (t) => {
  const dir = appEnDevelop();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  backlog(dir, FEATURE);
  const r = harness(dir);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /falta specs\/x-nueva\/requirements\.md \(ni aquí ni en su rama/);
});

test("rama de otra feature cuyo nombre acaba igual no cuenta: exit 1", (t) => {
  const dir = appEnDevelop();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  git(dir, "switch", "-q", "-c", "feature/12-otra-x-nueva");
  spec(dir);
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "spec de otra");
  git(dir, "switch", "-q", "develop");
  backlog(dir, FEATURE);
  const r = harness(dir);
  assert.equal(r.code, 1, r.out);
});

test("rama con el spec incompleto (falta tasks.md): exit 1", (t) => {
  const dir = appEnDevelop();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  git(dir, "switch", "-q", "-c", "feature/40-x-nueva");
  write(dir, "specs/x-nueva/requirements.md");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "spec a medias");
  git(dir, "switch", "-q", "develop");
  backlog(dir, FEATURE);
  const r = harness(dir);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /falta specs\/x-nueva\/tasks\.md/);
});

test("carpeta sin git: solo cuenta el árbol, como antes (exit 1)", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "check-harness-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  backlog(dir, FEATURE);
  const r = harness(dir);
  assert.equal(r.code, 1, r.out);
});

test("carpeta dentro del git de otro repo (como una app bajo la raíz): no mira sus ramas", (t) => {
  const padre = appEnDevelop();
  t.after(() => rmSync(padre, { recursive: true, force: true }));
  git(padre, "switch", "-q", "-c", "feature/40-x-nueva");
  spec(padre, "x-nueva");
  git(padre, "add", "-A");
  git(padre, "commit", "-q", "-m", "spec en el padre");
  // La app vive en <padre>/app/specs/... ; el spec del padre está en <padre>/specs/...
  // pero aun así no debe contar: la app no es la raíz de ese repo.
  const app = join(padre, "app");
  backlog(app, FEATURE);
  const r = harness(app);
  assert.equal(r.code, 1, r.out);
});
