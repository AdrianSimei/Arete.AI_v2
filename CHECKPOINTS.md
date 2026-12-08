# CHECKPOINTS — Evaluación del estado final

> En sistemas multi-agente no se evalúa el camino, se evalúa el destino. Estos son los
> checkpoints objetivos que un juez (humano o `code-reviewer`) usa para decidir si el
> proyecto está sano. El reviewer marca `[x]`/`[ ]` y rechaza el cierre si quedan vacíos.

## C1 — El arnés está completo

- [ ] Existen los archivos base: `AGENTS.md`, `CLAUDE.md`, `package.json`,
      `feature_list.json` (con registro `apps`), `progress/current.md`.
- [ ] Existen los docs de raíz (`docs/architecture.md`, `docs/conventions.md`,
      `docs/verification.md`, `docs/specs.md`, `docs/git-flow.md`) y los de cada app
      (`<app>/docs/architecture.md`, `<app>/docs/conventions.md`).
- [ ] `pnpm check:harness` termina con exit code 0 (en la raíz comprueba además que las
      copias de lo común de cada app coinciden con la raíz y que el repo de la raíz no
      guarda la carpeta de ninguna app).

## C2 — El estado es coherente

- [ ] Como mucho una feature activa (`in_progress` o `in_review`) **por app** (en el
      `feature_list.json` de cada app).
- [ ] Toda feature `done` tiene tests asociados que pasan.
- [ ] `progress/current.md` está vacío o describe solo la sesión activa.

## C3 — El código respeta la arquitectura

- [ ] La estructura respeta `docs/architecture.md` (capas, fronteras, dependencias).
- [ ] Se cumplen las `docs/conventions.md` (TS strict, sin `any`, Server/Client, errores).
- [ ] No hay código muerto, `console.log` de debug ni TODOs sin contexto.

## C4 — La verificación es real

- [ ] `pnpm verify` está verde: `check-harness` + el `verify` de cada app implicada
      (tipos + lint + tests, según `domains` de la feature).
- [ ] Cada unidad pública tiene al menos un test que asierta comportamiento.
- [ ] En features multi-app, ambos lados del contrato se implementaron según el
      `design.md` del spec (congelado antes de implementar; front y back trabajan en paralelo contra él).
- [ ] Las features de UI con flujo tienen cobertura E2E (Playwright) o verificación en
      runtime documentada.

## C5 — La sesión se cerró bien

- [ ] No hay archivos temporales sospechosos sin trackear.
- [ ] `progress/history.md` tiene una entrada por la última sesión.
- [ ] La última feature trabajada refleja su estado correcto (y se empujó al tracker).

## C6 — Spec Driven Development

- [ ] Toda feature `sdd: true` en `spec_ready`/`in_progress`/`done` tiene su carpeta
      `<app>/specs/<name>/` con los archivos que su `complexity` exige (design.md solo si
      es `media` o `compleja`): en el árbol o, antes del merge, en su rama `feature/*`.
- [ ] `requirements.md` usa EARS estricto.
- [ ] Toda feature `done` con `sdd: true` tiene todas sus tasks `[x]` en `tasks.md`.
- [ ] Cada `R<n>` de `requirements.md` está cubierto por al menos un test concreto.
