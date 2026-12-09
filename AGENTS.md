# AGENTS.md — Mapa e indicaciones para agentes de IA

> Punto de entrada para cualquier agente que trabaje en este proyecto. Es un **mapa**,
> no una biblia: lee solo lo que necesites, cuando lo necesites.
>
> Esto es **la raíz** de un **arnés SDD multi-app**: la carpeta que contiene a las apps
> registradas en `feature_list.json → apps` (por defecto `front/` y `back/`) y desde la
> que se orquesta UN flujo SDD para todas.
>
> - **Cada app es un repo git independiente**, descargado dentro de la raíz. Tiene su
>   propio `package.json`, su `verify`, su backlog, sus specs y sus docs, y funciona sola.
> - **La raíz es otro repo, y nunca guarda las apps**: su `.gitignore` excluye `front/`,
>   `back/`… Guarda lo común (agentes, skills, docs del sistema, scripts del arnés) y es
>   su **única fuente**: cada app lleva una copia de lo que le toca, que mantiene
>   `pnpm sync:apps`.

---

## 0. Perfil del proyecto

> Estado real montado en el arranque (2026-11-30). Sustituye a la checklist de
> preparación de la plantilla. **En otra máquina:** `git clone` de este repo y
> `pnpm apps:clone` para descargar las apps dentro; no hay que repetir el arranque.

**Arete.AI_v2: el sitio del estudio Areté.AI (marca padre).** Areté.AI construye agentes
de IA para empresas; sus productos (Arete Palestra y los que vengan) viven en repos
aparte y **no** se construyen aquí. Visión de sistema: `docs/architecture.md`.

| Pieza | Valor |
|---|---|
| Repo raíz | `AdrianSimei/Arete.AI_v2` (público) — solo `main`, commits directos |
| Apps | **una**: `front/` → `AdrianSimei/Arete.AI_v2_landing` (privado), ramas `main` + `develop`, molde `sdd-template-front` |
| Stack de `front` | Next.js (App Router) + TS · Tailwind v4 + shadcn/ui · GSAP + `@gsap/react` · next-intl (ES por defecto + EN; `/` detecta el idioma del navegador) · Vercel AI SDK + `@ai-sdk/anthropic` · Supabase (solo servidor; `@supabase/supabase-js` se instala con la feature del formulario) · Zod · Phosphor (Light) · Poppins · ESLint 9 · Vitest + Testing Library · Playwright |
| Alcance de `front` | landing que cuenta qué hace el estudio · sección de productos (Palestra v1 + ejemplos marcados) · formulario de contacto → Supabase · chat de IA emergente que también agenda. Sin login ni backend propio. |
| Diseño | Sistema de diseño de Areté.AI copiado en `front/design-system/`; `front/PRODUCT.md` + `front/DESIGN.md` son el contexto de diseño que el leader pasa a `frontend-developer`. `tokens.css` es la única fuente de tokens. |
| Tracker | GitHub Projects, adapter `github`. Tablero **«Arete.AI_v2»** = https://github.com/users/AdrianSimei/projects/6 (privado, vinculado a `Arete.AI_v2_landing`) |
| IDs del tablero | projectId `PVT_kwHOCAPZO84Bt2O4` · Status fieldId `PVTSSF_lAHOCAPZO84Bt2O4zhr9kOs` · Backlog `5459d306` · Spec Ready `311c0680` · In Progress `53462c62` · In review `3599efe9` · Done `c18a35b3` · Blocked `67ed0e2f` |
| Labels en `Arete.AI_v2_landing` | `complexity:trivial/baja/media/compleja` · `domain:ui` · `domain:ia` · `domain:supabase` · `sdd:false` |
| Agentes | `leader`, `spec_author`, `code-reviewer`, `frontend-developer`, `prompt-engineer`, `database-architect` (`backend-architect` y `backend-developer` siguen en la raíz, sin app que los use). Cada uno lleva sus reglas de proyecto al final. |
| Skills | las de `feature_list.json → apps.front.skills`, como copias reales (`skills-lock.json`) |

**Pendientes del arranque:**
- Proteger `main` y `develop` en `Arete.AI_v2_landing` (GitHub → Settings → Branches).
- Quedan abiertos en `front/PRODUCT.md`: lema en inglés en ambos idiomas (inferido), métricas de éxito, resto de productos, a dónde enlaza Palestra y cómo agenda el chat.
- `--muted` (variable CSS) sigue siendo el texto secundario de marca; solo las clases
  siguen la convención de shadcn (`bg-muted` = surface-raised, `text-muted-foreground`).
- **Añadir otra app** (p. ej. una API): regístrala en `feature_list.json → apps`, añade su
  carpeta al `.gitignore`, `pnpm apps:crear --dry-run` → OK del humano → `pnpm apps:crear`,
  y `pnpm sync:apps`. Las variantes por app de la plantilla están en
  `AdrianSimei/sdd-template` (AGENTS.md §0.1).

### 0.2 — Notas de versión del stack

- **Next.js 16 eliminó `next lint`.** El lint usa `eslint .` (flat config
  `eslint.config.mjs` con `eslint-config-next`). No uses `next lint`.
- **Sin auth; Supabase solo desde el servidor** (ver `docs/architecture.md`): el sitio
  no tiene login. El servidor de Next guarda lo que envía el visitante con la clave
  secreta; el navegador nunca toca Supabase y cada tabla lleva RLS sin políticas públicas.
- **Node 24+** (`engines.node >=24`, `.nvmrc` = `24`) es la versión de referencia del
  arnés. Ya no la impone Impeccable: desde la 4.x usa un binario autónomo que no necesita
  Node y que se descarga en el primer uso a `~/.impeccable/` (fuera del repo: no va al
  `.gitignore`).
- **Impeccable: fija la variante para Claude.** Upstream hay dos; el lock apunta a
  `.claude/skills/impeccable/SKILL.md`. La genérica (que el CLI elige si no le indicas
  la ruta) apunta a scripts en `.agents/` y no se puede invocar con `/impeccable`.
- **Impeccable y `PRODUCT.md`:** sin él, el trabajo de diseño **nuevo** pasa primero por
  `impeccable init`; los ajustes pequeños sobre lo existente siguen sin él.
  `/impeccable doctor` detecta y repara desfases entre `PRODUCT.md`, `DESIGN.md`,
  `.impeccable/` y la versión instalada — córrelo tras actualizar la skill.
- **UI de chat: patrones de AI Elements de shadcn.** Skill `shadcn`, regla `rules/chat.md`
  (`https://ui.shadcn.com/docs/ai-elements`). La skill `ai-elements` es la librería antigua
  (elements.ai-sdk.dev), que shadcn sustituye: no se usa (2026-12-08).
- **La skill `shadcn` ejecuta `npx shadcn@latest info --json` al cargarse.** Socket lo marca
  como riesgo de cadena de suministro; el humano aceptó ese riesgo (2026-12-08): no se cambia.
- **Actualizar una skill ya instalada:** `npx skills update <skill> -p -y` en la raíz
  (`-p` = solo las del proyecto; `-y` = sin preguntas; sin `<skill>` las actualiza todas). El
  CLI descarga el repo entero de la skill, así que puede tardar: no teclees en esa terminal
  mientras clona, porque se cancela. Después, `pnpm sync:apps` y `pnpm verify`.

---

## 1. Antes de empezar cada sesión (obligatorio)

1. Corre `pnpm check:harness` (o `pnpm verify`). Si falla, **para** y resuelve antes
   de tocar código.
2. Lee `progress/current.md` para saber en qué quedó la última sesión.
3. Lee `feature_list.json` (backlog + registro `apps`). Toda feature con `"sdd": true`
   pasa por Spec Driven Development — ver `docs/specs.md`.

## 1.5 Comandos del arnés (dónde se corre cada cosa)

Tu interacción principal es **desde la raíz** (desde aquí se orquestan las apps). Los
comandos con **argumento de app** (`--all`, `front`, `back`) son del **orquestador**:

| Comando (desde la raíz) | Qué hace |
|-------------------------|----------|
| `node scripts/tracker/index.mjs pull --all` | Sincroniza el backlog de **todas** las apps (o `pull <app>`) |
| `node scripts/tracker/index.mjs push <app> <id\|name> <estado>` | Mueve la card de esa app (**guard Ref-C** en `done`) |
| `pnpm check:harness` | Valida la raíz (registro, git, copias) y **delega** en el check-harness de cada app |
| `pnpm verify` · `pnpm verify:<app>` | Pruebas del arnés + check-harness + verify (tsc+lint+test) de las apps · solo el verify de una app |
| `pnpm sync:apps` (`--check`) | Copia lo común de la raíz a cada app (o solo dice qué cambiaría) |
| `pnpm apps:crear` (`--dry-run`) | Crea en GitHub el repo de cada app que falta, desde su molde, y lo descarga |
| `pnpm apps:clone` | Descarga las apps cuyo repo ya existe y aún no están en disco |

**Regla mnemotécnica:** *con argumento de app → raíz; sin argumento → sesión dentro del
repo de una app.* Cada app tiene su propio arnés y funciona sola: entra a su carpeta y usa
la versión **sin** argumento de app (ver el `AGENTS.md` de esa app). El backlog y los specs
viven en cada app; la raíz registra, delega, orquesta y es la fuente de lo común.

## 2. Mapa del proyecto

| Archivo / carpeta            | Qué contiene                                          | Cuándo leerlo |
|------------------------------|-------------------------------------------------------|---------------|
| `feature_list.json`          | **Registro de apps** + tracker (el backlog vive en cada app) | Siempre, al empezar |
| `progress/current.md`        | Estado de la sesión actual                            | Siempre, al empezar |
| `progress/history.md`        | Bitácora append-only                                  | Contexto histórico |
| `<app>/specs/<feature>/`     | `requirements.md` + `design.md`* + `tasks.md` — **una parte por app** (los specs viven en cada app) | Antes de implementar |
| `docs/specs.md`              | Proceso SDD: EARS, complexity, trazabilidad, puerta humana | Antes de redactar o leer un spec |
| `docs/architecture.md`       | Visión de SISTEMA: apps, contrato entre ellas, Patrón A | Antes de diseñar/implementar |
| `docs/verification.md`       | Cómo verificar (verify por app según domains)         | Antes de declarar `done` |
| `docs/git-flow.md`           | Qué repo guarda qué, ramas, PR y cómo cambiar algo común | Antes de crear ramas, abrir un PR o tocar lo común |
| `docs/tracker.md`            | Formato del tablero (columnas ↔ estados) y de cada card (título, labels, criterios) | Antes de crear o mover cards |
| `<app>/docs/architecture.md` | Capas y flujo internos de ESA app                     | Antes de implementar en esa app |
| `<app>/docs/conventions.md`  | Convenciones de código de ESA app                     | Antes de escribir código en esa app |
| `PRODUCT.md` + `DESIGN.md`   | Contexto de diseño de Impeccable (si existen)         | Antes de diseñar/implementar UI |
| `CHECKPOINTS.md`             | Criterios objetivos de estado final                   | Para auto-evaluarte |
| `.claude/agents/` · `.claude/skills/` | **Todos** los agentes y skills (fuente única; cada app recibe los suyos) | Si orquestas trabajo |
| `<app>/docs/sistema/`, `<app>/.claude/agents/`, `<app>/.claude/skills/` | **Copias** de lo común dentro de cada app — no se editan ahí | Nunca para editar |
| `scripts/`                   | `check-harness.mjs`, `verify-apps.mjs`, `tracker/` (orquestan); `sync-apps.mjs`, `create-apps.mjs`, `clone-apps.mjs`, `git-raiz.mjs`; `app/` (fuente de los scripts que se copian a cada app) | Verificación y sync |

\* `design.md` solo existe si la feature no es `complexity: trivial` ni `complexity: baja`.

## 3. Reglas duras (no negociables)

- **El tracker remoto es la única fuente de verdad del backlog.** Aplica a CUALQUIER
  adaptador (GitHub Projects, Azure DevOps, …). `feature_list.json` es un espejo
  desechable: toda edición local del estado se empuja al remoto en el acto
  (`node scripts/tracker/index.mjs push <app> <id|name> <estado>`; el orquestador entra al
  repo de esa app, sin colisión de ids entre repos).
- **Toda feature nueva nace con Issue del repo + card del Project vinculados**, nunca
  una card suelta (draft de `item-create`) ni un Issue sin card. El `leader` los crea
  al registrar la feature como `pending`, antes de despachar `spec_author`. Ambos
  cierran JUNTOS al llegar a `done`. Comandos: `.claude/agents/leader.md`
  §"Tracker: Issue + card".
- **Una feature a la vez POR APP** (≤1 activa por app: `in_progress` o `in_review`, hasta
  el merge de su PR; varias apps pueden avanzar en paralelo). Una feature multi-app =
  **una parte de spec por app**.
- **Cada repo lleva su propio git, y siempre es una rama por repo.** Una feature de dos
  apps son dos ramas y dos PR, uno por repo de app. El repo de la raíz es aparte: solo
  `main`, commits directos y `git push`, sin ramas ni PR. Ver `docs/git-flow.md`.
- **El repo de la raíz nunca guarda la carpeta de una app.** Su `.gitignore` las excluye:
  no quites esas líneas ni hagas `git add -f front/`. Si el git de la raíz llega a
  registrar una app, un cambio de rama ahí borra archivos del repo de la app (incidente
  real). `pnpm verify`, `apps:crear` y `apps:clone` fallan si lo detectan.
- **Lo común se edita solo en la raíz** y se copia con `pnpm sync:apps`. Las copias de
  las apps (`.claude/agents/`, `.claude/skills/`, `docs/sistema/`…) no se tocan. Si el
  sync se niega a escribir, **para y pregunta**: `--force` y `--permitir-cambios` solo
  con permiso explícito del humano.
- **Un repo = un working tree = un `HEAD`.** El tope de features activas habla del *backlog*;
  esto habla del *árbol de git*, y son cosas distintas. **Dos agentes a la vez en un repo
  solo si ninguno mueve `HEAD`**; para trabajar en otra rama del mismo repo se usa
  `isolation: "worktree"` del `Agent` — posible, pero un worktree **no trae `node_modules`**,
  así que ahí **no corre `pnpm verify`**: sirve para `spec_author` y docs, no para
  implementar ni revisar. Incidente real y las cinco precauciones:
  `.claude/agents/leader.md` §"Un repo = un working tree".
- **No declares `done` sin `pnpm verify` verde** (verifica las apps implicadas).
- **No saltes la fase de spec** para features `sdd: true`.
- **No cruces la puerta de aprobación humana** entre `spec_ready` e `in_progress`.
- **Ni `main` ni `develop` (de ningún repo de app) reciben commits directos** — features,
  spec incluido, en `feature/*` + un PR (ver `docs/git-flow.md`).
- **Cada worker toca solo su app.** Los contratos entre apps viven en el spec
  (`design.md`) y no se cambian unilateralmente.
- **Documenta en `progress/current.md` mientras trabajas**, no al final.
- **Si no sabes algo, búscalo en `docs/` (raíz) o `<app>/docs/`** antes de inventarlo.

## 4. Flujo de trabajo (SDD)

```
pending → [rama feature/* por app] → [spec_author] → spec_ready → ⏸ HUMANO
        → in_progress → [workers por app, misma rama] → in_review → [code-reviewer]
        → un PR a develop por repo (spec + código) → merge → done
```

1. El `leader` detecta la primera feature `pending` con `"sdd": true` y crea la rama
   `feature/<id>-<slug>` desde `develop` **en el repo de cada app implicada**.
2. Lanza `spec_author`, que crea `<app>/specs/<name>/` en cada app implicada (contrato
   entre apps congelado en el `design.md`), lo commitea en esa rama y marca
   `spec_ready`.
3. **Pausa.** El humano lee el spec en la rama y aprueba (o pide cambios, que se
   corrigen en la misma rama).
4. Aprobado: `in_progress`, y el leader despacha en **la misma rama** los workers de
   esas apps **en paralelo** (contrato ya congelado en el spec; ver
   `.claude/agents/leader.md` §"Features multi-app").
5. Cada worker ejecuta SUS tasks marcando `[x]`, con test por cada `R<n>` suyo.
6. La card pasa a **In review** (`in_review`) y el `code-reviewer` verifica trazabilidad
   y `pnpm verify`. Si rechaza, vuelve a `in_progress` con los cambios pedidos.
7. Si aprueba: en la misma rama, resumen a `history.md`; luego un único PR
   `feature/* → develop` en cada repo implicado (spec + código, con salida de verify).
   Tras el merge, `done` (push al tracker) y se cierra el Issue.

Detalle del despacho por etapa/dominio/app: `.claude/agents/leader.md`.

## 5. Cierre de sesión

1. Corre `pnpm verify` — todo verde (el hook `Stop` también lo valida).
2. Si la feature está acabada y su PR mergeado: `done` (leader), empuja la card
   a Done (`push <app> <name> done`, tras OK del reviewer) **y cierra el Issue del repo**
   (`gh issue close <n> --comment "…"`).
   **Issue y card cierran SIEMPRE juntos** — no es un extra opcional. Después corre
   `gh issue list --state open` y confirma que ninguna feature `done` sigue apareciendo.
3. Mueve el resumen de `progress/current.md` a `progress/history.md`.
4. Vacía `progress/current.md` dejando solo la plantilla.
5. No dejes archivos temporales, `console.log` de debug ni TODOs sin contexto.

## 6. Si te bloqueas

- Relee la sección relevante de `docs/` (raíz) o `<app>/docs/`.
- Si una herramienta no hace lo que esperas, **no inventes un workaround**: documenta
  el bloqueo en `progress/current.md`, pon la feature en `blocked` y para.
