# Tracker — formato del tablero y de las cards

> El tablero es la **fuente de verdad** del backlog; `feature_list.json` es solo su espejo.
> Este documento fija su formato para que todos los proyectos lo tengan igual y para que
> el tracker (`<app>/scripts/tracker/`) lo entienda. Es la referencia única: el resto de
> documentos remite aquí.

## 1. El tablero (GitHub Projects)

### Crearlo: copiar el tablero de referencia

No se configura a mano. Se **copia** el tablero de referencia **"SDD — plantilla"**
([AdrianSimei/projects/5](https://github.com/users/AdrianSimei/projects/5)), que ya trae
columnas, campos, vistas y automatizaciones. La copia sale **sin cards**:

```bash
gh project copy 5 --source-owner AdrianSimei --target-owner <owner> --title "<Proyecto>"
```

Después:

1. Vincula cada repo al tablero: `gh project link <N> --owner <owner> --repo <owner>/<repo>`.
2. Pon `owner` y `projectNumber` en `tracker.github` del `feature_list.json` de cada app
   (y `repo` si varios repos comparten el tablero).
3. Anota los IDs del Project (`projectId`, `fieldId` de Status y los `optionId`) en el
   "Perfil del proyecto" de `AGENTS.md` §0.

Si la plantilla se usa desde una cuenta sin acceso a ese tablero, recréalo a mano con el
formato de abajo: los **nombres de columna tienen que ser exactos**.

### Columnas (campo Status) ↔ estados SDD

| Columna | Color | Descripción en el tablero | Estado SDD |
|---|---|---|---|
| Backlog | verde | pending — sin empezar | `pending` |
| Spec Ready | azul | spec_ready — spec redactado, esperando aprobación humana | `spec_ready` |
| In Progress | amarillo | in_progress — implementándose | `in_progress` |
| In review | morado | code-reviewer validando, o PR abierto esperando el merge | `in_review` |
| Done | naranja | done — verificado, PR mergeado y cerrado | `done` |
| Blocked | rojo | blocked — bloqueado, ver progress/current.md | `blocked` |

El tracker traduce columna ↔ estado **por el nombre**. Una columna con otro nombre se lee
como `pending` y `pull` lo avisa.

### Campos y vistas

- **Campos:** Priority (P0 · P1 · P2), Size (XS · S · M · L · XL), Estimate (número),
  Start date y Target date. Son para planificar; el arnés no los lee.
- **Vistas:** Backlog (tablero por Status) · Priority board (tablero por Priority) ·
  Team items (tabla) · Roadmap.

## 2. Cada card = un Issue del repo (o un PBI)

Toda feature es un **Issue del repo vinculado como card**, nunca un draft suelto
(ver `.claude/agents/leader.md` §"Tracker: Issue + card").

### Título

```
<slug> — <qué pasa, en una línea>
```

- `<slug>`: kebab-case (minúsculas, números y guiones). Es el **nombre de la feature**:
  su carpeta `<app>/specs/<slug>/` y su rama `feature/<id>-<slug>`.
- Separador: raya `—` con un espacio a cada lado. Un guion normal (` - `) **no** separa:
  `login-social - Login` da el nombre `login-social-login`. Si no puedes escribir la raya,
  pon el label `name:`.
- Ejemplo: `imr-primera-clase — objetivos IMR como recurso propio`.

Si la card no tiene label `name:`, el tracker toma el nombre del prefijo del título.
Las tildes y la ñ pasan a su letra base (`Añadir catálogo` → `anadir-catalogo`,
`diseño-x — …` → `diseno-x`). Si el título no deja nada usable (solo emojis o símbolos),
el nombre es `issue-<número>`.
Por eso conviene respetar el formato aunque luego pongas el label.

### Labels

| Label | Obligatorio | Valores |
|---|---|---|
| `complexity:<nivel>` | sí | `trivial` · `baja` · `media` · `compleja` |
| `domain:<dominio>` | sí (uno o varios) | `ui` · `api` · `ia` · `supabase` · `prisma` · … |
| `name:<slug>` | recomendado | el mismo slug del título; fija el nombre aunque edites el título |
| `sdd:false` | opcional | la card no lleva spec propio (fix pequeño o absorbida en otra feature) |

### Cuerpo

Secciones libres de contexto, más una sección **`## Criterios de aceptación`**:

```markdown
## Contexto
Qué pasa hoy y por qué importa. Aquí caben alternativas, decisiones abiertas y notas.

## Qué se quiere
El resultado esperado.

## Criterios de aceptación
- [ ] Criterio verificable 1.
- [ ] Criterio verificable 2.
```

**Solo las viñetas de "Criterios de aceptación" se convierten en requisitos**: el
`spec_author` hace de cada una un requisito obligatorio con su test. El resto del cuerpo
es contexto. Si listas opciones entre las que hay que elegir, ponlas en otra sección, o
el spec las tomaría todas como obligatorias. Una card sin esa sección se lee con todas
sus viñetas como criterios, como antes, y `pull` lo avisa. También avisa si la sección
existe pero está vacía (0 criterios).

### Crearla

- **El leader:** con el comando de `.claude/agents/leader.md` §"Al registrar una feature
  nueva", que ya sigue este formato.
- **Tú, desde GitHub:** con el formulario **"Feature (SDD)"** (`.github/ISSUE_TEMPLATE/`).
  El formulario no puede poner labels; añádelos después, o lo hará el leader al tomar la
  card.

## 3. Azure DevOps (PBIs)

Mismo formato, en los campos nativos de un Product Backlog Item:

| GitHub | Azure DevOps (PBI) |
|---|---|
| Título `<slug> — …` | **Title**, igual |
| Cuerpo (contexto) | **Description** |
| `## Criterios de aceptación` | **Acceptance Criteria** (campo propio) |
| Labels | **Tags**: `complexity:*`, `domain:*`, `name:*`, `sdd:false` |
| Columnas | Columnas del board con los **mismos nombres** de la tabla de arriba |

> ⚠️ El adaptador `scripts/tracker/azure-devops.mjs` es todavía un esqueleto sin
> implementar. Este formato queda fijado para cuando se implemente.
