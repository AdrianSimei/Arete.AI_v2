// Pruebas de scripts/clone-apps.mjs (solo la planificación; no clona nada).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { planClone } from "./clone-apps.mjs";

function tmp() {
  return mkdtempSync(join(tmpdir(), "clone-apps-"));
}

test("planifica clonar solo las apps que no están en disco", () => {
  const root = tmp();
  mkdirSync(join(root, "front"));
  const data = {
    apps: {
      front: { path: "front", repo: "AdrianSimei/arete-front" },
      back: { path: "back", repo: "AdrianSimei/arete-back" },
    },
  };
  assert.deepEqual(planClone(root, data), {
    toClone: [{ name: "back", path: "back", repo: "AdrianSimei/arete-back" }],
    present: ["front"],
    errors: [],
  });
  rmSync(root, { recursive: true });
});

test("rechaza repos con huecos de plantilla, vacíos o mal formados", () => {
  const root = tmp();
  const data = {
    apps: {
      a: { path: "a", repo: "{{GITHUB_OWNER}}/{{FRONT_REPO}}" },
      b: { path: "b" },
      c: { path: "c", repo: "solo-nombre" },
      d: { path: "d", repo: "https://github.com/x/y" },
    },
  };
  const { toClone, errors } = planClone(root, data);
  assert.deepEqual(toClone, []);
  assert.equal(errors.length, 4);
  assert.match(errors[0], /app "a": "repo" debe ser "dueño\/nombre"/);
  assert.match(errors[1], /tiene null/);
  rmSync(root, { recursive: true });
});

test("una app ya en disco no exige repo válido", () => {
  const root = tmp();
  mkdirSync(join(root, "front"));
  const { errors, present } = planClone(root, { apps: { front: { path: "front" } } });
  assert.deepEqual(errors, []);
  assert.deepEqual(present, ["front"]);
  rmSync(root, { recursive: true });
});

test("app sin path es un error", () => {
  const { errors } = planClone(tmp(), { apps: { x: { repo: "a/b" } } });
  assert.match(errors[0], /falta "path"/);
});
