# sdd-template — Arnés SDD multi-app (cada app en su propio repo)

Plantilla para proyectos con **un flujo de Spec Driven Development** que orquesta **apps
desacopladas** (por defecto `front/` Next.js y `back/` API Node). **Cada app es un repo
git independiente**, con su propio arnés (backlog, specs, verify), y funciona sola. Esta
carpeta es **la raíz**: otro repo, que contiene a las apps **sin guardarlas** (su
`.gitignore` las excluye), y desde el que se registra, se delega y se orquesta. Así el front y el back nunca divergen: comparten el contrato
congelado en el spec y pueden avanzar **en paralelo**.

La plantilla son **tres repos**:

| Repo | Qué es |
|---|---|
| `sdd-template` | **La raíz.** Fuente única de lo común: agentes, skills, docs del sistema y scripts del arnés. |
| `sdd-template-front` | Molde de la app front (Next.js + TypeScript). |
| `sdd-template-back` | Molde de la app back (API Node + Prisma). |

Cada app lleva una **copia** de lo común que le toca (sus agentes, sus skills,
`docs/sistema/`, los scripts del arnés). Se edita solo en la raíz y se copia con
`pnpm sync:apps`.

> El stack por defecto es Next.js + TypeScript (front) y API Node + Prisma (back), pero
> las apps son autocontenidas: cada una puede cambiar su stack sin tocar el arnés. Añadir
> una app nueva = registrar una entrada en `feature_list.json → apps`.

## Cómo se usa (resumen)

1. Crea el repo de la raíz desde esta plantilla: en GitHub, **New repository →
   Repository template → `sdd-template`**, y clónalo. O en un comando:

   ```bash
   gh repo create <dueño>/<proyecto> --template AdrianSimei/sdd-template --private --clone
   ```

2. Abre Claude Code en esa carpeta (`claude`) y di **«prepara el proyecto»**. El agente
   sigue la checklist de `AGENTS.md` §0: te pide los datos, te enseña qué repos va a
   crear (`pnpm apps:crear --dry-run`) y, con tu OK, crea el repo de cada app desde su
   molde, lo descarga en `front/` y `back/`, instala cada stack y configura el tracker.
3. Copia el tablero de referencia (`gh project copy`, ver `docs/tracker.md`), crea tus
   tarjetas con el formato `<slug> — <qué pasa>` y labels `domain:ui` / `domain:api`
   (una feature puede llevar varios), y di **«implementa la siguiente feature del
   backlog»**.

**En otra máquina, con el proyecto ya creado:** clona el repo de la raíz y corre
`pnpm apps:clone`, que descarga dentro el repo de cada app.

## El flujo, en una imagen

```
TÚ (tablero)          AGENTE (Claude Code)                       TÚ (aprobación)
Backlog card   ─►  pull → rama feature/<id>-<slug> POR REPO
(domain:ui,api)     → spec_author → specs/<name>/ (en esa rama) ─►  ⏸ lees y dices "aprobado"
                    (una parte de spec POR APP + contrato)              │
                   ◄────────────────────────────────────────────────────┘
                   la MISMA rama feature/<id>-<slug>  ── EN PARALELO ──
                     ├─ backend-developer  → back/   (expone el contrato)
                     ├─ frontend-developer → front/  (consume el contrato)
                     └─ code-reviewer → un PR a develop por repo → merge → done → tarjeta a Done
                              │
                        pnpm verify  (arnés + verify de las apps implicadas)
```

Tu trabajo se reduce a: **crear la tarjeta**, **aprobar el spec** y **aprobar los PR**.

## Pilares del arnés

| Pilar | Manifestación |
|-------|---------------|
| **Los archivos SON el sistema** | `AGENTS.md`, `feature_list.json` (raíz: registro de apps; app: su backlog), `<app>/specs/`, `progress/`, `docs/`, `scripts/` |
| **Una sola fuente de lo común** | La raíz tiene todos los agentes y skills; `pnpm sync:apps` copia a cada app los suyos, y `pnpm verify` falla si una copia difiere |
| **Orquestación multi-agente** | `.claude/agents/`: `leader` despacha a `spec_author`, workers de dominio POR APP y `code-reviewer` |
| **Spec Driven Development** | `docs/specs.md`: EARS + complejidad adaptativa + contrato entre apps + puerta humana |
| **Verificación no saltable** | `pnpm verify` = arnés + verify de las apps implicadas (hook `Stop`) |
| **Git-flow** | `docs/git-flow.md`: en cada app, siempre una rama por repo + PR a `develop`, nada directo a `main`/`develop`; la raíz, solo `main` |
| **La raíz nunca guarda las apps** | `.gitignore` + alarma (`scripts/git-raiz.mjs`): `pnpm verify` falla si el git de la raíz registra la carpeta de una app |
| **Backlog conectable** | `<app>/scripts/tracker/` (GitHub Projects por defecto; Azure DevOps intercambiable). La raíz delega: `push <app> <id|name> <estado>` |
| **Puerta de cierre (Ref-C)** | Una feature `sdd:true` no llega a `done` sin su `<app>/specs/<name>/`: lo valida el `code-reviewer` y lo respalda un guard en el `push` |

## Estructura

```
<proyecto>/                # LA RAÍZ — repo propio; ignora front/ y back/
├── AGENTS.md              # Mapa e indicaciones (incl. §0 arranque → luego "perfil del proyecto")
├── CLAUDE.md              # Fuerza el rol leader
├── CHECKPOINTS.md         # Criterios objetivos de "estado final correcto"
├── feature_list.json      # REGISTRO DE APPS (repo, molde, agentes, skills) + qué se sincroniza
├── package.json           # scripts del arnés: verify, sync:apps, apps:crear, apps:clone…
├── .claude/               # TODOS los agentes y skills (reales, sin symlinks), hooks
├── docs/                  # proceso: specs, git-flow, verificación, tracker + arquitectura de SISTEMA
├── scripts/               # check-harness · verify-apps · tracker/ (orquestan)
│   │                      # sync-apps · create-apps · clone-apps · git-raiz
│   └── app/               #   fuente de los scripts que se copian a cada app
├── .gitignore             # excluye /front/ y /back/: la raíz nunca guarda las apps
├── progress/              # estado de sesión de la raíz
├── front/                 # REPO PROPIO — app Next.js autocontenida:
│   ├── feature_list.json  #   su backlog · specs/ sus specs · progress/
│   ├── AGENTS.md CLAUDE.md docs/architecture.md docs/conventions.md   (propios)
│   ├── .claude/agents/ .claude/skills/ docs/sistema/ scripts/          (copias: no se editan)
│   └── .sync-estado.json  #   registro del sync
└── back/                  # REPO PROPIO — app API Node autocontenida (misma estructura)
```

## Requisitos

- **Node.js 24+** (`.nvmrc` = `24`; versión de referencia del arnés) + `pnpm`.
- `gh` CLI autenticado con scope `project` si usas GitHub Projects
  (`gh auth login -s project`).

## Setup por desarrollador (por máquina)

Algunas piezas son **por máquina** y NO viajan con los repos (viven en archivos
gitignored). Cada colaborador debe configurarlas una vez:

1. **Node 24**: `nvm use` (lee el `.nvmrc`).
2. **Dependencias**: `pnpm install` dentro de **cada app** (`front/`, `back/` — son
   independientes a propósito; cada una tiene su `package.json` y su `verify`).
3. **Hook de diseño de Impeccable** *(opcional, recomendado para trabajo de UI)*:

   ```bash
   npx impeccable install
   ```

   Revisa los archivos de UI tras cada edición del agente y le reporta anti-patrones.
   Escribe en `.claude/settings.local.json` y `.impeccable/config.local.json` — ambos
   **gitignored a propósito** (config personal por-desarrollador), por eso hay que
   correrlo en cada máquina. Se administra con `/impeccable hooks on|off`.
4. **Verifica**: `pnpm verify` (raíz) debe quedar en verde.

## Mantener la plantilla

Los tres repos de la plantilla se trabajan como un proyecto más: la raíz
(`sdd-template`) con los moldes `front/` y `back/` (`sdd-template-front`,
`sdd-template-back`) descargados dentro.

- Un cambio en lo común: edítalo en la raíz, corre `pnpm sync:apps`, pasa la revisión del
  `code-reviewer` (paso 4 de `docs/git-flow.md` §"Cambiar algo común") y haz commit **en
  los tres repos** (la raíz y cada molde con sus copias).
- `pnpm verify` debe quedar verde antes de publicar: comprueba, entre otras cosas, que
  los moldes llevan las copias al día y que el git de la raíz no registra ninguna app.
