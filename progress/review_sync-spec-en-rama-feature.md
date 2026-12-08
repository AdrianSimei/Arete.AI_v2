# Revisión — `chore/sync-spec-en-rama-feature` (cambio de lo común), quinta pasada

Veredicto: APPROVED

**Fuente.**
- Decisión del humano (2026-12-07): el spec, sus revisiones y la implementación de una feature
  van en su rama `feature/<id>-<slug>`, creada en el Caso A, con un único PR a `develop`. Nunca
  van en una rama aparte ni con un merge previo.
- Decisión del humano (2026-12-08): la feature pasa a `done` después del merge de su PR. Hasta
  entonces sigue en `in_review` y ocupa su sitio en la app. Issue y card se cierran juntos.

**Alcance revisado (archivos leídos completos).**
- Raíz, sin commit en `main`: `.claude/agents/{leader,spec_author,code-reviewer}.md`,
  `AGENTS.md`, `CHECKPOINTS.md`, `CLAUDE.md`, `README.md`,
  `docs/{git-flow,specs,tracker,verification}.md`, `scripts/app/check-harness.mjs` y
  `scripts/app/check-harness.test.mjs` (nuevo).
- `front`, rama `chore/sync-spec-en-rama-feature`: commits `ef66559`, `036b462`, `d44d120`,
  `a3d4396` y `8422a04` (`AGENTS.md` y `CLAUDE.md` propios) y las copias re-sincronizadas sin
  commit (`leader.md`, `spec_author.md`, `code-reviewer.md`, `CHECKPOINTS.md`,
  `docs/sistema/{git-flow,specs,tracker,verification}.md`, `scripts/check-harness.mjs`,
  `.sync-estado.json`).

**Verificación.**
- `pnpm verify` (raíz): verde, exit 0. Pasan los tests del arnés, con
  `check-harness.test.mjs` 9/9, el arnés de la raíz y el de `front`, las copias al día y el
  verify de `front` (82 archivos, 2447 tests).
- `node scripts/sync-apps.mjs --check`: las copias de `front` coinciden con la raíz.
- Prosa: ninguna línea añadida pasa de 100 caracteres. Solo pasan la celda de tabla de
  `docs/git-flow.md:88` y las líneas en inglés de `code-reviewer.md:70-71`, que siguen el
  estilo de su lista.
- No queda ninguna mención de «tope de `in_progress`» ni de «≤1 `in_progress`» en la raíz ni
  en `front/AGENTS.md` ni en `front/CLAUDE.md`.

## Estado de los hallazgos de la cuarta pasada

| # | Sev. | Estado | Comprobación |
|---|---|---|---|
| U1 | LOW | Corregido | `AGENTS.md:138-140` y `docs/verification.md:45-47`, con ≤100 caracteres. |
| U2 | LOW | Corregido | `leader.md:160-162` y `:271-273`, `code-reviewer.md:31-35` y `front/AGENTS.md:110-112`, ya envueltos. |
| U3 | LOW | Corregido | `AGENTS.md:151`, `leader.md:167-170` y `front/AGENTS.md:114`. |

Los hallazgos de las pasadas anteriores (1-12, N1-N7 y T1-T6) siguen corregidos. Volví a
leer los archivos completos y no encontré regresiones.

## Coherencia final

- **Rama desde el spec.** `CLAUDE.md`, `AGENTS.md` (§3 y §4), `leader.md` (arranque, Caso A,
  §Git-flow y «Qué NO haces»), `spec_author.md` (pasos 2 y 7 y reglas duras),
  `docs/git-flow.md` (introducción, tabla de prefijos, flujo y reglas duras), `docs/specs.md`,
  `README.md`, `front/AGENTS.md` y `front/CLAUDE.md` dicen lo mismo.
- **`done` tras el merge.** Coinciden el Caso B (`APPROVED`), el Caso D (estado del PR),
  «Al cerrar», `git-flow.md` (pasos 4-6), `AGENTS.md` §4.7 y §5, `front/AGENTS.md` §4 y §5,
  `front/CLAUDE.md`, `code-reviewer.md` paso 6, `README.md`, `docs/tracker.md` (In review y
  Done) y `docs/specs.md` (tabla de estados).
- **Una feature activa por app (`in_progress` o `in_review`) hasta el merge.** Lo dicen
  `AGENTS.md`, `leader.md`, `CHECKPOINTS.md` C2, `verification.md` y `front/AGENTS.md`, y
  coincide con el check-harness (`ACTIVAS`).
- **Specs presentes.** El check-harness los busca en el árbol, en `feature/\d+-<name>` (local
  y `origin/`) y en `origin/develop`. No mira ramas si la carpeta no es la raíz de su repo. Los
  9 tests cubren los casos positivos y negativos y limpian sus carpetas con `t.after`.
  `CHECKPOINTS.md` C6, `verification.md` y `specs.md` están alineados.
- **Guard Ref-C.** Con `develop` actualizado tras el merge, el spec está en el árbol cuando se
  hace `push done`.
- **Worktrees.** El Caso A aplica la regla de un working tree, el worktree va fuera del
  proyecto y se borra antes del Caso B. El `spec_author` comprueba la rama en la ruta correcta.

## Hallazgos

Ninguno.

## Checkpoints

- [x] C1 `pnpm check:harness` termina en exit 0 (raíz y `front`).
- [x] C2 el estado es coherente: el límite de features activas está documentado igual que lo
  aplica el check-harness.
- [x] C4 `pnpm verify` verde en la raíz, con los tests nuevos del arnés.
- [x] C6 specs presentes: la invariante se cumple con el spec en su rama o mergeado.

> Review Summary: examined 24 files, found 0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW findings. Top
> priority: ninguna pendiente. Siguientes pasos del cambio común: commit y push en `main` de la
> raíz, y commit de las copias y PR `chore/sync-spec-en-rama-feature → develop` en `front`.
> Merge recommendation: **APPROVE**.
