# Git Flow — Ramas y Pull Requests

> Convenio de control de versiones del proyecto. Aplica a humanos y agentes. Todo el
> trabajo de una feature SDD, desde su spec hasta su implementación, se materializa en
> una rama `feature/*` y se integra por PR, nunca commiteando directo a `develop` ni a
> `main`.

## Qué repo guarda qué

| Repo | Qué guarda | Flujo |
|---|---|---|
| **La raíz** (la carpeta que contiene a las apps) | Lo común: docs del sistema, agentes, skills y scripts del arnés. **Nunca** las apps: su `.gitignore` excluye `front/`, `back/`… | **Solo `main`, commits directos, sin ramas ni PR.** Tras cada cambio: `pnpm verify` verde, commit y `git push`. |
| **Cada app** (`front/`, `back/`, …) | Su código, sus specs, su backlog y una copia de lo común que le toca. | El convenio completo de este documento (`main`, `develop`, ramas de soporte y PR). |

Las apps están descargadas dentro de la carpeta de la raíz, pero son repos aparte.
Reglas que salen de esto:

- **Siempre una rama por repo.** Una feature que toca una app es una rama y un PR en el
  repo de esa app. Una feature que toca dos apps son **dos ramas y dos PR**, uno por
  repo: cada rama lleva el número del issue **de su propio repo** y el mismo `<slug>`
  (p. ej. `feature/12-alta-cliente` en el back y `feature/7-alta-cliente` en el front).
  El `<slug>` (= `name` de la feature y su carpeta `specs/<name>/`) es lo que las une.
- **Cada commit va al repo dueño del archivo.** Desde la raíz, para una app:
  `git -C <app> …`.
- **El repo de la raíz nunca guarda la carpeta de una app.** Su `.gitignore` las excluye
  desde el primer commit: no quites esas líneas ni fuerces un `git add -f front/`. Si el
  git de la raíz llega a registrar una app, un cambio de rama en la raíz sobrescribe y
  **borra archivos del repo de la app** (ocurrió en un proyecto real, cuyo historial
  contenía esas carpetas). Hay una alarma para eso: `pnpm verify`, `pnpm apps:crear` y
  `pnpm apps:clone` fallan si el git de la raíz registra, o registró alguna vez, la
  carpeta de una app. En uso normal nunca salta.

### Cambiar algo común

Lo común se edita **solo en la raíz** y llega a las apps con `pnpm sync:apps`. Las copias
que hay dentro de cada app (`.claude/agents/`, `.claude/skills/`, `docs/sistema/`,
`CHECKPOINTS.md`, los scripts del arnés…) **no se editan ahí**.

1. En el repo de cada app que recibe la copia: rama `chore/sync-<tema>` desde `develop`
   actualizado. **Antes** de sincronizar, porque el sync escribe en la rama que esté
   puesta.
2. Edita el archivo en la raíz.
3. `pnpm sync:apps`. Con `--check` solo dice qué cambiaría.
4. Lanza `code-reviewer` sobre el cambio de la raíz y la rama de cada app, nombrando la fuente;
   el informe va en `progress/review_sync-<tema>.md` de la raíz. Lleva al humano solo lo que
   necesita su intervención (ver `leader.md`, «Bucle de revisión sin el humano»). Lo de la
   raíz lo corriges tú; lo propio de una app, su implementador en la rama `chore/sync-<tema>`.
   Vuelve a sincronizar y relanza la revisión hasta `APPROVED`.
5. `pnpm verify` verde; en la raíz, commit en `main` y `git push`.
6. Commit de las copias (y de lo propio que corrigió la revisión) y PR
   `chore/sync-<tema> → develop` en cada repo de app.

Mientras una copia no coincida con la raíz, `pnpm verify` (raíz) falla. El sync se niega
a escribir, **en todas las apps a la vez**, en dos casos:

- **Una copia fue editada dentro de una app.** Lleva ese cambio a la raíz. `--force` lo
  pisaría.
- **El repo de una app tiene trabajo sin commitear** fuera de las copias. Commitéalo
  primero. `--permitir-cambios` lo saltaría.

Los agentes no usan `--force` ni `--permitir-cambios` sin permiso explícito del humano.

El sync copia también el **permiso de ejecución**: una copia queda ejecutable solo si su
fuente lo es (p. ej. el lanzador de una skill). Si a una copia le falta o le sobra ese
permiso, `pnpm verify` lo señala como `permiso` y `pnpm sync:apps` lo corrige sin frenos.

**Contrato de la API.** Si el back publica `openapi.json`, `pnpm sync:apps` copia el
contrato a `front/contract/openapi.json`. Esa copia entra en el PR del front de la misma
feature.

El resto de este documento aplica al repo de **cada app**, no al de la raíz.

## Ramas de larga vida

| Rama       | Rol                                                                 | Se mergea a |
|------------|---------------------------------------------------------------------|-------------|
| `main`     | Producción. Solo código liberado y estable. Cada merge es una release. Protegida. | — |
| `develop`  | Integración. Estado acumulado de lo que irá en la próxima release.  | `main` (vía `release/*`) |

`main` y `develop` **nunca** reciben commits directos: solo merges por PR desde las ramas
de soporte de abajo.

## Ramas de soporte (efímeras)

| Prefijo      | Nace de   | Mergea a            | Para qué |
|--------------|-----------|---------------------|----------|
| `feature/*`  | `develop` | `develop`           | Una feature del backlog (una tarjeta / un `feature_list.json`). |
| `chore/*`    | `develop` | `develop`           | Cambios que no son de una feature: copias de lo común (`chore/sync-<tema>`), docs o config de la app. El spec y los documentos de una feature (su entrada de `history.md` incluida) **no** son `chore/*`: van en su `feature/*`. |
| `release/*`  | `develop` | `main` **y** `develop` | Preparar una versión: bugfixes de último minuto, bump de versión, changelog. |
| `hotfix/*`   | `main`    | `main` **y** `develop` | Arreglo urgente de producción sin esperar al ciclo normal. |

Tras mergear una `release/*` o `hotfix/*` a `main`, se etiqueta con la versión
(`vX.Y.Z`) y se propaga el merge a `develop` para no perder los cambios.

## Convenio de nombres

```
feature/<id>-<slug-corto>     p. ej.  feature/12-login-supabase
chore/<tema>                  p. ej.  chore/sync-agentes
release/<version>             p. ej.  release/0.2.0
hotfix/<slug>                 p. ej.  hotfix/token-refresh-loop
```

El `<slug>` de una `feature/*` coincide con el `name` de la feature en
`feature_list.json` / `specs/<name>/` (trazabilidad rama ↔ spec).

## Flujo de una feature (encaja con el pipeline SDD)

```
feature_list.json: pending → spec_ready → ⏸ HUMANO → in_progress → in_review → merge → done
                     │
                     ▼
        git:  develop ──► feature/<id>-<slug>  (spec → implementación + tests)
                              │  PR  ──►  develop   (tras pnpm verify verde + code-reviewer)
```

1. Antes de escribir el spec, se crea `feature/<id>-<slug>` desde `develop`
   **actualizado**. El spec (`specs/<name>/`), sus revisiones, sus notas de `progress/` y
   los cambios de estado del espejo `feature_list.json` (`spec_ready`, `in_progress`,
   `in_review`) se commitean en esa rama, nunca en una rama aparte ni directo a
   `develop`.
2. La feature pasa a `spec_ready` y el humano revisa el spec **en esa rama**. Si pide
   cambios, se corrigen en la misma rama.
3. Con el spec aprobado, la feature pasa a `in_progress` y el worker de dominio
   implementa `tasks.md` en la **misma rama**; cada commit deja `pnpm verify` en camino a
   verde.
4. Con el OK del `code-reviewer`, en la misma rama se añade la entrada de
   `progress/history.md` y el informe de revisión. La feature sigue en `in_review`.
5. Un único PR `feature/* → develop` con spec, implementación, tests y notas. No se
   mergea sin `pnpm verify` verde y sin la aprobación del `code-reviewer`. Si el PR se
   rechaza, la feature vuelve a `in_progress` en la rama y su entrada de `history.md`
   anota el rechazo y lo que pidió el humano.
6. Tras el merge, la feature pasa a `done` (tracker) y se cierra su Issue. Mientras el PR
   sigue abierto, la feature ocupa su sitio en la app: no arranca otra.

## Reglas duras

- Ni `main` ni `develop` reciben commits directos: todo entra por PR.
- Una rama `feature/*` = una feature del backlog en un repo. No mezclar features (espeja
  la regla «una feature a la vez por app» de `AGENTS.md` §3).
- El spec de una feature vive en su rama `feature/*` y llega a `develop` en el mismo PR
  que la implementación. Ni una rama aparte para el spec ni un merge previo a
  `develop`.
- Siempre una rama por repo: una feature de dos apps no comparte rama, tiene una en cada
  repo.
- No se mergea un PR con `pnpm verify` en rojo.
- `release/*` y `hotfix/*` se propagan a `main` **y** a `develop`.
- El nombre de la rama de feature referencia el `id`/`name` de `feature_list.json`.

## Mensajes de commit y PR

- Commits en imperativo y acotados (`add login form`, `validate session JWT`).
- El PR describe qué feature cierra (enlaza la tarjeta del Project) y pega la salida de
  `pnpm verify`. La verificación se demuestra, no se afirma (ver `docs/verification.md`).
