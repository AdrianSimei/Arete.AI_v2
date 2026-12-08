# Revisión: done-tras-merge (cambio de lo común, sin commitear) — segunda pasada

Veredicto: APPROVED

Fecha: 2026-12-08 · Revisor: code-reviewer (solo-lectura)

## Hallazgos de la primera pasada

| # | Hallazgo | Estado |
|---|----------|--------|
| 1 | [MEDIUM] `.claude/agents/leader.md:36` asignaba `in_review→done` al code-reviewer en la tabla de etapas | Corregido con el fix A: la fila `Revisar` queda en `in_review` (línea 36) y se añade `Cerrar (tras el merge)  in_review→done  — (leader)` (líneas 37-38). |
| 2 | [LOW] `docs/git-flow.md:110` saltaba `in_review` y no mostraba el merge | Corregido: `… → in_progress → in_review → merge → done`. |

No aparece nada que ya estuviera en la primera pasada y se escapara.

## Alcance de esta pasada

- Raíz (`main`, sin commitear): `.claude/agents/leader.md`, `docs/git-flow.md`,
  `docs/specs.md`. Leídos completos los tres.
- `front/` (rama `chore/sync-spec-en-rama-feature`, sin commitear): copias
  `.claude/agents/leader.md`, `docs/sistema/git-flow.md`, `docs/sistema/specs.md` y
  `.sync-estado.json` (solo los tres hashes de esas copias).
- Fuente: commit `9413468`, `docs/git-flow.md` §"Flujo de una feature" paso 6 y
  `.claude/agents/leader.md` §"Al cerrar" (líneas 395-421).
- No es una feature SDD: spec, trazabilidad `R<n>` y tasks no aplican.

## Coherencia

- Los cuatro sitios que describen el cierre (`docs/specs.md:43-44` y `:150`,
  `.claude/agents/leader.md:36-38`, `:58-59` y `:278`, `docs/git-flow.md:110`) dicen lo
  mismo que la fuente: la feature sigue en `in_review` hasta el merge y el `done` lo
  marca el leader después.
- Coherente con `.claude/agents/leader.md:107-114`, `123-128`, `294-297`, `395-421`;
  `.claude/agents/code-reviewer.md:30-35`; `AGENTS.md:136-138`, `159`, `172-174`,
  `190-203`; `README.md:58` y `77`; `CLAUDE.md:18-20`; `docs/tracker.md:38-39`;
  `docs/verification.md:13`, `107`, `110-117`; `CHECKPOINTS.md` (C2, C6).
- Lo propio de front (`front/AGENTS.md:111`, `122-123`, `138-139`, `148-149`;
  `front/CLAUDE.md:18-28`) es coherente.
- Búsqueda de diagramas y transiciones (`in_progress →`, `in_review →`, `→ done`) y de
  `done`/`cierre`/`cerrar` en `docs/`, `.claude/agents/`, `AGENTS.md`, `README.md`,
  `CLAUDE.md`, `CHECKPOINTS.md`, `.github/` y lo propio de front: ningún otro sitio dice
  que el `done` lo marque el reviewer ni que vaya antes del merge.

## Copias

- `node scripts/sync-apps.mjs --check`: OK.
- `diff` raíz↔front sin diferencias en los tres archivos.
- Hashes de `front/.sync-estado.json` = `shasum -a 256` de la raíz: `specs.md`
  `8917bb7a…`, `git-flow.md` `6e1c999f…`, `leader.md` `fdd6dbb7…`.

## Verificación

- Raíz: `pnpm verify` exit 0 (`test:harness` verde; `check:harness` OK con el WARN
  preexistente por `.agents/`; sync OK; front 82 archivos, 2447/2447 tests).
- `front/`: `pnpm verify` exit 0 (arnés válido, tsc + eslint + vitest 2447/2447).

## Observación (no es hallazgo, no bloquea)

- `.claude/agents/leader.md:36`: el `—` de la columna Skills en la fila `Revisar` queda
  dos columnas a la derecha del resto, porque `code-reviewer (solo-lectura)` es más
  largo que la columna. Ya estaba así en `HEAD`. Recomiendo dejarlo: alinearlo obligaría
  a acortar el nombre del rol o a ensanchar toda la tabla, y no cambia el significado.

## Checkpoints (CHECKPOINTS.md)

- C1 [x] archivos base y docs existen; `check:harness` exit 0 con copias alineadas.
- C2 [x] 0 features activas.
- C3 [x] no aplica código; sin TODOs nuevos.
- C4 [x] `pnpm verify` verde en raíz y front.
- C5 [ ] pendiente del leader: commit y push en `main` de la raíz, commit de las copias
  y PR `chore/sync-spec-en-rama-feature → develop` en front.
- C6 [x] no aplica (sin feature SDD).

## Cambios requeridos

Ninguno.

> Review Summary: examined 7 files in the diff (3 root, 4 front) plus 12 related docs,
> found 0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW findings. Top priority: ninguna; los dos
> hallazgos de la primera pasada están corregidos. Merge recommendation: **APPROVE**.
