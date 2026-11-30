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

## 0. Preparación del proyecto (SOLO la primera vez)

La plantilla son **tres repos**: `sdd-template` (esta raíz, con todo lo común) y los
moldes de las apps, `sdd-template-front` y `sdd-template-back`. Un proyecto nuevo:

- crea **el repo de la raíz** desde `sdd-template` — en GitHub, **New repository →
  Repository template → `sdd-template`**, y luego `git clone`; o en un comando:

  ```bash
  gh repo create <dueño>/<proyecto> --template AdrianSimei/sdd-template --private --clone
  ```

- y crea **cada app como repo propio** desde su molde, con `pnpm apps:crear` (paso 3).
  Quedan descargadas en `front/` y `back/`, que el repo de la raíz **ignora**.

Cuando el humano te pida **«prepara el proyecto»** en una raíz recién clonada, ejecuta
esta checklist **en este orden** (el orden importa: el sync no escribe en una app con
trabajo sin commitear) y confirma cada paso:

1. **Datos del proyecto.** Pregunta al humano lo que no sepas y sustituye en la raíz:
   `{{PROJECT_NAME}}` y `{{PROJECT_DESCRIPTION}}` (`feature_list.json`,
   `docs/architecture.md`) y el `name` de `package.json`.

2. **Confirmar el registro de apps.** Revisa `feature_list.json → apps` con el humano:
   ¿este proyecto usa `front` + `back`? ¿solo una? ¿una app extra (§0.1)? Quita las que
   no apliquen y, en cada una que quede, pon el nombre real de su repo en `repo`
   (`<dueño>/<nombre>`, en lugar de `{{GITHUB_OWNER}}/{{FRONT_REPO}}`…). `template` es el
   molde del que se crea; `agents` y `skills`, lo que recibirá del sync.

3. **Crear las apps.** Requiere `gh auth login`. Crear repos en GitHub no se deshace
   solo, así que:
   - corre `pnpm apps:crear --dry-run` y **enseña el plan al humano**;
   - con su OK, corre `pnpm apps:crear` (repos privados; `--public` si los quiere
     públicos). Por cada app crea el repo desde su molde, lo descarga en su carpeta y
     crea la rama `develop`. Si se corta a medias, se puede repetir: continúa.
   - Si los repos **ya existen** (otra máquina, proyecto ya empezado): `pnpm apps:clone`.

   Recuérdale al humano **proteger `main` y `develop`** en cada repo de GitHub.

4. **Abrir la rama de preparación en cada app.**
   `git -C <app> checkout -b chore/preparar-proyecto` (desde `develop`). Todo lo que
   sigue se commitea ahí y entra por PR a `develop` (ver `docs/git-flow.md`).

5. **Rellenar lo común, en la raíz.**
   - `docs/architecture.md` = visión de sistema: apps, contrato entre ellas, flujo de
     datos extremo a extremo (plantilla con `{{huecos}}`).
   - **Reglas del proyecto por agente:** cada `.claude/agents/<agente>.md` termina en una
     sección «Reglas de este proyecto» con el hueco `{{reglas del proyecto}}`. Pregunta
     al humano y sustitúyelo por sus reglas, o por «Ninguna.».

6. **Skills sin symlinks.** Regla del arnés: skills como archivos reales bajo
   `.claude/skills/` **de la raíz**, cero symlinks (a las apps llegan por el sync). Sin
   menú interactivo, con el flag de copia:
   `npx skills add <repo> -s <skill> -a claude-code --copy -y`. Sin `--copy`, el CLI
   instala symlinks hacia `.agents/`, que no son la skill. Cada entrada de
   `skills-lock.json` lleva `"installMode": "copy"` para que `npx skills update` las
   reinstale como copia. `check-harness` **falla** si encuentra symlinks en
   `.claude/skills/`, y **avisa** (sin fallar) si queda la carpeta `.agents/`: es la caché
   de descarga del CLI, que también queda tras una instalación correcta como
   `npx skills install`; se puede borrar sin más.
   **Ojo al actualizar:** si upstream mueve una skill de ruta, `npx skills check` **no
   avisa** — dice que está al día y la skill se queda congelada. Tras actualizar,
   comprueba que el `skillPath` de cada entrada del lock sigue existiendo upstream.
   Si añades una skill nueva, declárala en `feature_list.json → apps.<app>.skills` de la
   app que la usa: sin eso el sync no se la copia.

7. **Copiar lo común a las apps.** `pnpm sync:apps`, y commit de las copias en cada app
   (`git -C <app> add -A && git -C <app> commit -m "chore: sincroniza lo común"`).
   A partir de aquí las copias **no se editan dentro de las apps**.

8. **Preparar cada app, dentro de su carpeta.**
   - Sustituye sus huecos: `{{PROJECT_NAME}}`, `{{PROJECT_SLUG}}`, `{{GITHUB_OWNER}}`,
     `{{FRONT_REPO}}`/`{{BACK_REPO}}` (`<app>/feature_list.json`,
     `<app>/package.json`, `<app>/AGENTS.md`).
   - **Instala la app + TODO su stack** (ver variantes en §0.1). Cada app trae su
     `package.json` con los scripts **`typecheck`**, **`lint`** y **`test`** (ajusta
     `test` al runner real), y `scripts/verify-code.mjs`, que los corre en orden — o
     avisa y no falla si la app aún no está instalada. Es la **única** definición de
     "verificar el código" de la app: la usa su `verify` (tras el `check:harness`) y la
     usa el registro de la raíz (`feature_list.json → apps`). No basta el framework:
     deja todo instalado para que el worker no tenga que instalar a mitad de una feature.
   - Rellena `<app>/docs/architecture.md` y `<app>/docs/conventions.md` (plantillas con
     `{{huecos}}`).
   - Commit en la rama de preparación.

9. **Elegir y configurar el tracker de backlog.** La config vive en el
   `feature_list.json` de **cada app** → `tracker.adapter`: `"github"` (GitHub Projects)
   o `"azure-devops"` (vía MCP). Ver `<app>/scripts/tracker/`. Si es GitHub:
   - Recuerda al humano correr `gh auth login -s project` una vez.
   - Crea **en el repo de cada app** las **labels del convenio** (los metadatos SDD
     viven en labels): `complexity:trivial`, `complexity:baja`, `complexity:media`,
     `complexity:compleja`; `domain:ui`, `domain:api`, `domain:ia`, `domain:supabase`,
     `domain:prisma` (y las que necesites); opcionales `name:<slug>` y `sdd:false`.
   - **El tablero no se configura a mano: se copia** del tablero de referencia "SDD —
     plantilla" (`gh project copy 5 --source-owner AdrianSimei --target-owner <owner>
     --title "<Proyecto>"`), que ya trae las 6 columnas, los campos y las vistas. Un
     tablero para todo el proyecto; cada app filtra sus cards por su `repo`.
     Formato completo, pasos siguientes y equivalencia con Azure DevOps:
     **`docs/tracker.md`**.
   - Convenio de cards: **cada feature = Issue del repo + card vinculada**
     (`gh issue create` + `gh project item-add`), nunca drafts de `item-create`. Título
     `<slug> — <qué pasa>` y sección `## Criterios de aceptación` (ver `docs/tracker.md`).
     Anota los IDs del Project (projectId, Status fieldId, optionIds) en el
     "Perfil del proyecto" al reescribir este §0 (paso 11).

10. **Verificar, guardar la raíz y abrir los PR.** Corre `pnpm verify` desde la raíz y
    confirma que queda verde (el hook `Stop` ya invoca esto mismo). Después:
    - en la raíz, commit en `main` y `git push` (la raíz no usa ramas ni PR; ver
      `docs/git-flow.md`);
    - en el repo de cada app, PR `chore/preparar-proyecto → develop`.

11. **Reescribe este §0 como "Perfil del proyecto".** Al terminar el arranque, sustituye
    esta checklist por un resumen del estado real montado (repos, stack por app, tracker
    y tablero, skills instaladas, agentes) — como referencia canónica para futuras
    sesiones. La checklist ya cumplió su función. Haz lo mismo con el §0 del `AGENTS.md`
    de cada app.

> **En otra máquina, con el proyecto ya creado:** `git clone` del repo de la raíz y
> `pnpm apps:clone` para descargar las apps dentro. No se repite esta checklist.

### 0.1 — Variantes por app

- **App `front` (Next.js):**
  **Instala:** Next.js + TypeScript + ESLint + Vitest + Testing Library + Playwright;
  **Tailwind CSS** y **shadcn/ui** (`npx shadcn@latest init`, que trae **Radix UI**); si
  hay IA, `ai` + `@ai-sdk/*` (Vercel AI SDK) y **ai-elements**; si consume Supabase,
  `@supabase/ssr` (solo auth/sesión — **Patrón A**, ver `docs/architecture.md`).
  **`verify`:** `check:harness` + `verify-code.mjs` → `typecheck` (`tsc --noEmit`) +
  `lint` (`eslint .`) + `test` (`vitest run`).
  Skills que usa: `frontend-design`, `shadcn`, `impeccable`, `vercel-react-best-practices`,
  `next-*`, `gsap-*` para animación (+ `ai-sdk`/`ai-elements` si hay IA, y
  `migrate-ai-sdk-v6-to-v7` si hay que migrar código de AI SDK v6). En el arranque corre `impeccable init`
  para generar **`PRODUCT.md`** y **`DESIGN.md`** (son de cada producto: la plantilla no
  los trae); son el contexto de diseño que el leader pasa al `frontend-developer`. Si
  quieres que `PRODUCT.md` llegue también a las apps, déjalo en la raíz y añádelo a
  `feature_list.json → sync.files`.

- **App `back` (API Node):** framework a elección (**NestJS**, Express o Fastify).
  **Instala:** el framework + TypeScript + ESLint + runner (**Jest** si NestJS, Vitest
  si Express/Fastify); **Prisma** como ORM (`prisma` + `@prisma/client`, `prisma init`);
  cliente/CLI de Supabase si aplica.
  **`verify`:** `check:harness` + `verify-code.mjs` → `typecheck` + `lint` + `test`
  (`jest` con NestJS, `vitest run` con Express/Fastify — ajústalo en el `package.json`).
  Skills que usa: `nodejs-backend-patterns` — patrones **generales** de backend Node
  (capas, DI, errores, validación, rate limiting, caching, API design); sus ejemplos
  usan Express/Fastify pero **también sirve con NestJS**. Más `prisma-*`, `supabase-*`
  y `ai-sdk` si hay IA (+ `migrate-ai-sdk-v6-to-v7` para migrar código de AI SDK v6).

- **¿Añadir OTRA app?** (mobile/, workers/, admin/…): es otro repo. Regístrala en
  `feature_list.json → apps` con `path`, `repo`, `domains`, `verify`, `agents` y
  `skills`; como `template` usa el molde que más se parezca (lo más fácil: el de una app
  existente) y adapta después. Añade su carpeta al `.gitignore` de la raíz, créala con
  `pnpm apps:crear` y corre `pnpm sync:apps`. Su `verify` debe **saltarse a sí mismo**
  (aviso + exit 0) mientras la app no esté instalada: la raíz no lo comprueba por ella.
  Las apps Node usan `scripts/verify-code.mjs`; una app que no sea Node implementa lo
  mismo con su propio stack. El desacoplamiento es la regla: nada en la raíz debe asumir
  qué apps existen ni con qué están hechas.

### 0.2 — Notas de versión del stack

- **Next.js 16 eliminó `next lint`.** El lint usa `eslint .` (flat config
  `eslint.config.mjs` con `eslint-config-next`). No uses `next lint`.
- **Auth = Patrón A** (ver `docs/architecture.md`): el front usa `@supabase/ssr` solo
  para login/sesión y envía el JWT a la API; los datos de dominio siempre pasan por el
  backend, nunca por tablas de Supabase desde el front.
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
- **Una feature a la vez POR APP** (≤1 `in_progress` por app; varias apps pueden avanzar en
  paralelo). Una feature multi-app = **una parte de spec por app**.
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
- **Un repo = un working tree = un `HEAD`.** El tope de `in_progress` habla del *backlog*;
  esto habla del *árbol de git*, y son cosas distintas. **Dos agentes a la vez en un repo
  solo si ninguno mueve `HEAD`**; para trabajar en otra rama del mismo repo se usa
  `isolation: "worktree"` del `Agent` — posible, pero un worktree **no trae `node_modules`**,
  así que ahí **no corre `pnpm verify`**: sirve para `spec_author` y docs, no para
  implementar ni revisar. Incidente real y las cinco precauciones:
  `.claude/agents/leader.md` §"Un repo = un working tree".
- **No declares `done` sin `pnpm verify` verde** (verifica las apps implicadas).
- **No saltes la fase de spec** para features `sdd: true`.
- **No cruces la puerta de aprobación humana** entre `spec_ready` e `in_progress`.
- **Ni `main` ni `develop` (de ningún repo de app) reciben commits directos** — features
  en `feature/*` + PR (ver `docs/git-flow.md`).
- **Cada worker toca solo su app.** Los contratos entre apps viven en el spec
  (`design.md`) y no se cambian unilateralmente.
- **Documenta en `progress/current.md` mientras trabajas**, no al final.
- **Si no sabes algo, búscalo en `docs/` (raíz) o `<app>/docs/`** antes de inventarlo.

## 4. Flujo de trabajo (SDD)

```
pending → [spec_author] → spec_ready → ⏸ HUMANO → in_progress
        → [rama feature/* + workers por app] → in_review → [code-reviewer]
        → PR a develop → done
```

1. El `leader` detecta la primera feature `pending` con `"sdd": true`.
2. Lanza `spec_author`, que crea `<app>/specs/<name>/` en cada app implicada (contrato
   entre apps congelado en el `design.md`) y marca `spec_ready`.
3. **Pausa.** El humano lee el spec y aprueba (o pide cambios).
4. Aprobado: `in_progress`, rama `feature/<id>-<slug>` desde `develop` **en el repo de
   cada app implicada**, y el leader despacha los workers de esas apps **en paralelo**
   (contrato ya congelado en el spec; ver `.claude/agents/leader.md` §"Features
   multi-app").
5. Cada worker ejecuta SUS tasks marcando `[x]`, con test por cada `R<n>` suyo.
6. La card pasa a **In review** (`in_review`) y el `code-reviewer` verifica trazabilidad
   y `pnpm verify`. Si rechaza, vuelve a `in_progress` con los cambios pedidos.
7. Si aprueba: PR `feature/* → develop` en cada repo implicado (con salida de verify),
   merge, `done`, push al tracker y resumen a `history.md`.

Detalle del despacho por etapa/dominio/app: `.claude/agents/leader.md`.

## 5. Cierre de sesión

1. Corre `pnpm verify` — todo verde (el hook `Stop` también lo valida).
2. Si la feature está acabada: `done` (reviewer/leader), empuja la card a Done
   (`push <app> <name> done`, tras OK del reviewer) **y cierra el Issue del repo**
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
