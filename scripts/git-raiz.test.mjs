// Pruebas de scripts/git-raiz.mjs. Corren con `node --test` (sin dependencias).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { appsEnElGitDeLaRaiz, explicaPeligro, raizTieneGit } from "./git-raiz.mjs";

function write(root, rel, content = "x\n") {
  const full = join(root, rel);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

function git(dir, ...args) {
  return execFileSync(
    "git",
    ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args],
    {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" },
    },
  );
}

function tmp() {
  return mkdtempSync(join(tmpdir(), "git-raiz-"));
}

const APPS = ["front", "back"];

test("raíz sin git: no hay peligro posible", () => {
  const root = tmp();
  write(root, "front/AGENTS.md");
  assert.equal(raizTieneGit(root), false);
  assert.deepEqual(appsEnElGitDeLaRaiz(root, APPS), []);
  rmSync(root, { recursive: true });
});

test("raíz con git recién creado (sin commits) y apps sin registrar: limpio", () => {
  const root = tmp();
  git(root, "init", "-q", "-b", "main");
  write(root, "front/AGENTS.md");
  assert.equal(raizTieneGit(root), true);
  assert.deepEqual(appsEnElGitDeLaRaiz(root, APPS), []);
  rmSync(root, { recursive: true });
});

test("raíz con git cuyo historial nunca tuvo las apps (ignoradas): limpio", () => {
  const root = tmp();
  git(root, "init", "-q", "-b", "main");
  write(root, ".gitignore", "/front/\n/back/\n");
  write(root, "AGENTS.md");
  write(root, "front/AGENTS.md");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "raíz");
  assert.deepEqual(appsEnElGitDeLaRaiz(root, APPS), []);
  rmSync(root, { recursive: true });
});

test("la raíz registra una app AHORA (aunque aún no haya commit)", () => {
  const root = tmp();
  git(root, "init", "-q", "-b", "main");
  write(root, "front/AGENTS.md");
  git(root, "add", "-A");
  assert.deepEqual(appsEnElGitDeLaRaiz(root, APPS), [{ path: "front", donde: "ahora" }]);
  rmSync(root, { recursive: true });
});

test("el caso del accidente: la raíz DEJÓ de registrar la app, pero sigue en su historial", () => {
  const root = tmp();
  git(root, "init", "-q", "-b", "main");
  write(root, "AGENTS.md");
  write(root, "front/AGENTS.md");
  write(root, "back/package.json");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "todo en un repo");
  git(root, "rm", "-r", "-q", "--cached", "front", "back");
  write(root, ".gitignore", "/front/\n/back/\n");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "separar apps");
  assert.deepEqual(appsEnElGitDeLaRaiz(root, APPS), [
    { path: "front", donde: "historial" },
    { path: "back", donde: "historial" },
  ]);
  rmSync(root, { recursive: true });
});

test("basta con que esté en OTRA rama (no en la actual)", () => {
  const root = tmp();
  git(root, "init", "-q", "-b", "main");
  write(root, "AGENTS.md");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "raíz limpia");
  git(root, "checkout", "-q", "-b", "vieja");
  write(root, "back/package.json");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "con back");
  git(root, "checkout", "-q", "main");
  assert.deepEqual(appsEnElGitDeLaRaiz(root, APPS), [{ path: "back", donde: "historial" }]);
  rmSync(root, { recursive: true });
});

test("un archivo con nombre parecido no cuenta (frontend.md no es front/)", () => {
  const root = tmp();
  git(root, "init", "-q", "-b", "main");
  write(root, "frontend.md");
  write(root, "docs/front/nota.md");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "docs");
  assert.deepEqual(appsEnElGitDeLaRaiz(root, APPS), []);
  rmSync(root, { recursive: true });
});

test("el proyecto DENTRO del repo de otro: ese git de fuera también cuenta", () => {
  const outer = tmp();
  git(outer, "init", "-q", "-b", "main");
  write(outer, "proyecto/AGENTS.md");
  write(outer, "proyecto/front/AGENTS.md");
  git(outer, "add", "-A");
  git(outer, "commit", "-q", "-m", "todo");
  const root = join(outer, "proyecto");
  assert.equal(raizTieneGit(root), true);
  assert.deepEqual(appsEnElGitDeLaRaiz(root, APPS), [{ path: "front", donde: "ahora" }]);
  // Otra carpeta `front` del repo de fuera, que NO es la de este proyecto, no cuenta.
  write(outer, "back/x.md");
  git(outer, "add", "-A");
  git(outer, "commit", "-q", "-m", "back de fuera");
  assert.deepEqual(appsEnElGitDeLaRaiz(root, APPS), [{ path: "front", donde: "ahora" }]);
  rmSync(outer, { recursive: true });
});

test("explicaPeligro nombra cada carpeta y si es de ahora o del historial", () => {
  const texto = explicaPeligro([
    { path: "front", donde: "ahora" },
    { path: "back", donde: "historial" },
  ]);
  assert.match(texto, /front\/ \(registrada ahora\)/);
  assert.match(texto, /back\/ \(en commits anteriores\)/);
  assert.match(texto, /borraría archivos/);
});
