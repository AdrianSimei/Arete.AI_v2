# Revisión — `chore/sync-shadcn-ai-elements` (cambio de lo común)

Veredicto: APPROVED

## Segunda pasada

**Alcance.** Toda la raíz sin commit en `main` (`leader.md`, `AGENTS.md`, `feature_list.json`,
`skills-lock.json`, skill `shadcn`, borrado de `ai-elements`), leída otra vez entera en lo
tocado. En `front`, rama `chore/sync-shadcn-ai-elements`: commits `e340dad` y `040b663`
(`CLAUDE.md`), el espejo `feature_list.json` sin commit y las copias re-sincronizadas sin
commit. Repetida la búsqueda de `ai-elements` / `AI Elements` / `elements.ai-sdk` en la raíz y
en `front`.

**Hallazgos de la primera pasada.**
1. [MEDIUM] `front/CLAUDE.md:43`, renglón de 375 caracteres: **corregido** en `040b663`
   con el texto propuesto, en líneas 42–47 de máx. 92. Solo queda por encima de 100
   `front/CLAUDE.md:28` (107), que es anterior y está fuera del alcance.
2. [HIGH] `feature/36-ejemplos-agentes:specs/ejemplos-agentes/tasks.md:32`, el spec nombra la
   skill `ai-elements`: **pendiente, diferido**. El leader lo aplica en
   `feature/36-ejemplos-agentes` justo después de integrar este chore en `develop` (merge de
   `develop` en la rama y el cambio de la línea 32), y no despacha la #36 antes. El orden es
   correcto, porque la rama necesita el sync de `develop` para quedar alineada (su
   `CLAUDE.md:43` aún es el viejo). No bloquea commitear ni integrar este chore. Sí bloquea
   despachar la #36. Para que no se pierda, anotarlo en `progress/current.md` de la raíz como
   paso previo al despacho de la #36.
3. [LOW] issue #36, decisión 6: **corregido (opción A)**. El espejo
   `front/feature_list.json:183` trae el texto propuesto y solo cambia esa línea (`git diff
   --stat`: 1+/1−). El commit aparte que anuncia el leader está pendiente; no bloquea.
4. [LOW] `leader.md:255`, «construidos con `Trace`»: **corregido** (líneas 255–256, 89 y
   87 caracteres). Copia del front igual (`sync-apps --check` OK).
5. [LOW] `.agents/`: **no aplicado, aceptado**. Es anterior a este cambio (la carpeta existe
   desde el 2026-12-02), está ignorada por git y no se versiona. `AGENTS.md` §0.2 ya la nombra
   como destino de la variante genérica de Impeccable. Si se borra o no queda fuera de este
   cambio. El aviso de `pnpm verify` sigue apareciendo.
6. [LOW] `AGENTS.md`, notas bajo «Pendientes del arranque»: **corregido (opción A)**. Las
   notas pasan a §0.2 (`AGENTS.md:70-74`, máx. 95 caracteres) y sale el pendiente viejo de
   `ai-elements`.

**Hallazgos nuevos.** Ninguno de lo ya revisado; no hay nada que debiera haberse visto en la
primera pasada. Uno sobre el añadido que pidió el humano en esta pasada (7).

**Añadido revisado: `AGENTS.md:75-78`, §0.2, «Actualizar una skill ya instalada».**
Contrastado con `npx skills --help` (sección «Update Options»): `update [skills...]` (sin
nombres actualiza todas), `-p, --project` («Update project skills only») y `-y, --yes` («Skip
scope prompt»). Los flags y el comando son correctos y no usa `--bypass-audit`. Este mismo
cambio prueba que `update` respeta `installMode: "copy"` del lock: no hay symlinks bajo
`.claude/skills/` y `pnpm verify` pasa. Renglones de 79 a 94 caracteres.

**7. [LOW] `AGENTS.md:76-78` — `-y` descrito de más y el paso posterior incompleto respecto a
`docs/verification.md`**
Risk: «`-y` = sin preguntas» promete más de lo que hace: según la ayuda, solo salta la
pregunta de alcance, y con `-p` el alcance ya está fijado. El texto manda a `pnpm verify`,
pero no dice que tras `update` queda la caché `.agents/` (aquí la refrescó a las 21:53) ni que
verify avisa por ella. `docs/verification.md:47-48` y `scripts/check-harness.mjs:110-116`
dicen que es una caché que se puede borrar. Además, actualizar una skill es un cambio de lo
común (revisión y PR `chore/sync-*` en cada app), y la viñeta no lo dice.
Fix (recomendada, A): sustituir las líneas 75–78 por (máx. 91 caracteres):
```
- **Actualizar una skill ya instalada:** `npx skills update <skill> -p -y` en la raíz
  (`-p` = solo las del proyecto; `-y` = sin la pregunta de alcance; sin `<skill>` las
  actualiza todas). El CLI descarga el repo entero de la skill, así que puede tardar: no
  teclees en esa terminal mientras clona, porque se cancela. Después, `pnpm sync:apps` y
  `pnpm verify`; su aviso de `.agents/` es la caché del CLI y se quita con `rm -rf .agents`
  (`docs/verification.md`, Nivel 0). Es un cambio de lo común: sigue `docs/git-flow.md`
  §"Cambiar algo común".
```
Alternativa B: cambiar solo «`-y` = sin preguntas» por «`-y` = sin la pregunta de alcance»,
sin añadir lo de `.agents/` ni lo de lo común.
Con A o con B, el texto se aleja del de la plantilla (`AdrianSimei/sdd-template`), así que se
aplica el mismo cambio allí para que sigan iguales.
Blocks: no — Decision: no

**Corrección al estado del hallazgo 5.** El motivo que dio el leader para no borrar `.agents/`
(«directorio universal del CLI para otros agentes») contradice al arnés:
`docs/verification.md:47-48` y el aviso de `scripts/check-harness.mjs:110-116` la tratan como
caché que se puede borrar. Su contenido (`shadcn`, `deploy-to-vercel`) es idéntico a
`.claude/skills/`. El estado sigue siendo «no aplicado, aceptado», porque es LOW, anterior y
no bloquea. El motivo válido es ese, no que otros agentes la necesiten. La viñeta del
hallazgo 7 (opción A) deja escrito el paso.

**Verificación.**
- `pnpm verify` (raíz): verde, exit 0. Pasan el arnés, las copias al día y `front` (82
  archivos de test, 2447 tests). El único aviso es el de `.agents/` (hallazgo 5).
- `node scripts/sync-apps.mjs --check`: OK.
- Referencias vivas a la skill `ai-elements`: ninguna en la raíz ni en lo propio de `front`
  (`CLAUDE.md:46`, `AGENTS.md`, `docs/conventions.md:121` dicen que no se usa o que el CLI está
  deprecado). Solo queda la del hallazgo 2 en la rama de la #36.
- Renglones ≤100 en todo lo añadido (también `AGENTS.md:75-78`).
- `pnpm verify` repetido tras el añadido de `AGENTS.md`: verde, exit 0.

**Checkpoints aplicables.**
- [x] `pnpm verify` verde en la raíz y en `front`.
- [x] Copias de `front` iguales a la raíz.
- [x] Lo común se editó en la raíz, no en las copias.
- [x] Sin secretos ni dependencias nuevas.
- [x] Renglones ≤100 en lo editado.
- [x] Sin referencias vivas a la skill retirada en este cambio. La de la #36 está diferida
  (hallazgo 2).

> Review Summary (segunda pasada): examined 15 files, found 0 CRITICAL, 0 HIGH, 0 MEDIUM,
> 1 LOW new findings (7, en el añadido de `AGENTS.md`); 4 corregidos, 1 diferido con condición (2) y 1 aceptado sin aplicar
> (5). Top priority: aplicar el hallazgo 2 en `feature/36-ejemplos-agentes` antes de
> despachar la #36. Merge recommendation: **APPROVE WITH SUGGESTIONS** (7).

---

## Primera pasada


Veredicto de la primera pasada: CHANGES_REQUESTED

**Fuente.** Decisión del humano (2026-12-08): la skill `ai-elements` (AI SDK Elements,
elements.ai-sdk.dev) queda sustituida por los patrones de AI Elements de shadcn (skill `shadcn`,
regla `rules/chat.md`). Se desinstala, sale de `feature_list.json → apps.front.skills` y el sync
la retira del front. Se actualiza la skill `shadcn`. El riesgo de la directiva
`` !`npx shadcn@latest info --json` `` de `SKILL.md` está aceptado y no se revisa.

**Alcance revisado (archivos leídos completos).**
- Raíz, sin commit en `main`: `.claude/agents/leader.md` (§despacho `ia`), `AGENTS.md`,
  `feature_list.json`, `skills-lock.json`, el diff entero de `.claude/skills/shadcn/`
  (`SKILL.md`, `cli.md`, `design-system.md`, `evals/evals.json`, `rules/base-vs-radix.md`,
  `rules/composition.md`) y `rules/ui-sdk.md` (nuevo) entero; borrado de
  `.claude/skills/ai-elements/` (129 archivos).
- `front`, rama `chore/sync-shadcn-ai-elements`: commit `e340dad` (`CLAUDE.md`) y las copias
  re-sincronizadas sin commit (`leader.md`, skill `shadcn`, `skills-lock.json`,
  `.sync-estado.json`, borrado de `.claude/skills/ai-elements/`).
- Búsqueda de `ai-elements`, `AI Elements` y `elements.ai-sdk` (sin distinguir mayúsculas) en
  toda la raíz (agentes, `docs/`, `scripts/` incluido `create-apps.mjs`, tests, `progress/`) y
  en todo `front` (rama actual y `feature/36-ejemplos-agentes`).

**Verificación.**
- `pnpm verify` (raíz): verde, exit 0 (arnés raíz, copias al día, `front`: 82 archivos de
  test, 2447 tests). Un aviso: existe `.agents/` (caché del CLI de skills), ver hallazgo 5.
- `node scripts/sync-apps.mjs --check`: las copias de `front` coinciden con la raíz.
  `diff -rq` de `.claude/skills/shadcn` raíz↔front y raíz↔caché `.agents/`: idénticos.
- Renglones: lo añadido en `leader.md` (máx. 90) y `AGENTS.md` (máx. 96) cumple ≤100.
  `front/CLAUDE.md:43` no (hallazgo 1).

**Skill `shadcn` (diff y `rules/ui-sdk.md`).** Nada inesperado. Todo el diff añade la base
`ui-sdk` (UI SDK, beta) y los presets `rhea`/`sera`: flag `--base`, toast de UI SDK, filas de
la tabla de trampas, dos evals nuevas (9 y 10) y referencias a `rules/ui-sdk.md`. No cambian
`allowed-tools` ni la directiva `!` (ya existía; aceptada). `rules/ui-sdk.md` (332 líneas) solo
trae reglas de composición con ejemplos Incorrect/Correct. No ejecuta comandos ni pide
descargar o contactar nada externo. Solo pide leer docs de `node_modules/@ui-sdk/react/docs/`,
y nada sospechoso. No afecta a `front` (base Radix, `radix-lyra`).

**Referencias vivas a la skill `ai-elements`.** En la raíz no queda ninguna (las de
`leader.md:256` y `AGENTS.md:46` dicen que no se usa). En `front` (rama actual),
`CLAUDE.md:43` y `docs/conventions.md:121` (CLI deprecado) están bien. Quedan dos fuera del
diff (hallazgos 2 y 3). Las de `progress/impl_preparar-proyecto.md`, `progress/spec_*` y
`design.md` del spec (alternativas descartadas) son históricas o dicen que no se usa: no
cuentan.

### Hallazgos

**1. [MEDIUM] `front/CLAUDE.md:43` — el renglón editado tiene 375 caracteres (antes 258)**
Risk: incumple la regla de ≤100 caracteres en lo editado y la frase añadida («la UI de chat,
con la regla…») queda metida en un paréntesis difícil de leer.
Fix: sustituir las líneas 42–44 por (máx. 95 caracteres):
```
⚠️ **Los subagentes NO cargan skills automáticamente.** Al despachar, nómbrale las skills
que aplican de UI (`frontend-design`, `shadcn`, `impeccable`, `vercel-react-best-practices`,
`next-*`), de animación (`gsap-*`), de IA (`ai-sdk`; para la UI de chat, la regla
`rules/chat.md` de `shadcn` y los patrones de AI Elements de shadcn, no la skill antigua
`ai-elements`) y de datos (`supabase`, `supabase-postgres-best-practices`) e instrúyele a
**leer y seguir** su `.claude/skills/<skill>/SKILL.md`.
```
Commit nuevo en `chore/sync-shadcn-ai-elements` del front (o `--amend` de `e340dad`, aún sin
push; recomiendo commit nuevo).
Blocks: yes — Decision: no

**2. [HIGH] `front` rama `feature/36-ejemplos-agentes`: `specs/ejemplos-agentes/tasks.md:32`
(en `develop`, línea 17) — el spec manda leer y seguir la skill `ai-elements`**
Risk: la feature #36 (`spec_ready`) es justo la del chat. Al despacharla, el implementador
recibe «Skills que el implementador lee y sigue: `ai-sdk` y `ai-elements`». Tras el sync la
skill ya no existe en `front/.claude/skills/`, así que falla o la busca fuera. Además
contradice la decisión de hoy. Es lo que el cambio debió tocar y no tocó.
Fix: en `feature/36-ejemplos-agentes`, `specs/ejemplos-agentes/tasks.md:32`, cambiar
```
> - `ai-sdk` y `ai-elements`. Toda API del AI SDK se verifica contra `node_modules/ai/docs/` y
```
por
```
> - `ai-sdk`. Toda API del AI SDK se verifica contra `node_modules/ai/docs/` y
```
La UI de chat ya está cubierta por la viñeta de `shadcn` (`rules/chat.md`) de la línea 38.
Commit en esa rama, `docs(ejemplos-agentes): la UI de chat sin la skill ai-elements`. Tras
integrar este chore en `develop`, hacer merge de `develop` en `feature/36-ejemplos-agentes`
para que reciba el sync. Hoy esa rama tiene el `CLAUDE.md:43` viejo, que nombra
`ai-elements`, y aún tiene la skill copiada. Si el humano ya aprobó el spec, se le avisa en una
línea: es una alineación mecánica con su decisión de hoy, no cambia requisitos.
Blocks: yes (no bloquea commitear el chore, pero el cambio no se cierra ni se despacha #36
hasta aplicarlo) — Decision: no

**3. [LOW] `front/feature_list.json:183` (issue #36, decisión 6) — el backlog sigue diciendo
«skill `ai-elements`»**
Risk: el cuerpo del issue #36 dice «**6.** La interfaz de la demo usa AI Elements
(elements.ai-sdk.dev; skill `ai-elements`).». Quien lea el issue o el backlog ve la decisión
vieja, contraria a la de hoy. El spec ya dice «AI Elements del registro de shadcn».
Fix (recomendada, A): editar el issue #36 en GitHub. Sustituir esa viñeta por
`- **6.** La interfaz de la demo usa los patrones de AI Elements de shadcn
(ui.shadcn.com/docs/ai-elements; regla `rules/chat.md` de la skill `shadcn`). Cambiado el
2026-12-08: antes decía AI SDK Elements (elements.ai-sdk.dev, skill `ai-elements`).` (una sola
línea), y luego `node scripts/tracker/index.mjs pull --all`.
Alternativa B: dejar el cuerpo como está y añadir al issue un comentario con el mismo texto.
Conserva el registro original, pero el backlog local sigue mostrando la versión vieja.
Blocks: no — Decision: no

**4. [LOW] `.claude/agents/leader.md:255` — «construidos con `Trace`» es impreciso**
Risk: según `rules/chat.md:264-276`, solo Tool, Reasoning, Chain of Thought, Task, Plan,
Sources y Subagent se construyen con `Trace`. Message, Chat, Checkpoint, Prompt Input,
Suggestion, Model Selector, Inline Citation y Context usan `Message`, `MessageScroller`,
`Marker`, `InputGroup`, `Button`, `DropdownMenu`, `HoverCard`. Las URLs `/base/` además
muestran `render`, y `front` es Radix (`asChild`).
Fix: en la raíz, sustituir la línea 255 por estas dos (89 y 87 caracteres) y `pnpm sync:apps`:
```
    (`https://ui.shadcn.com/docs/ai-elements/base/<patrón>.md`, compuestos con piezas de
    shadcn como `Trace`, `Message` o `Item`; en Radix, `asChild` donde dicen `render`).
```
Blocks: no — Decision: no

**5. [LOW] raíz `.agents/` — caché del CLI de skills que dejó `npx skills update`**
Risk: `pnpm verify` avisa (`[WARN] existe .agents/`). Contiene copias de `shadcn` y
`deploy-to-vercel`. Está en `.gitignore`, así que no entra al repo, pero es una segunda copia
de la skill que alguien puede leer por error.
Fix: `rm -rf /Users/simei/Desktop/Arete.AI_v2/.agents` (es idéntica a `.claude/skills/shadcn`).
Blocks: no — Decision: no

**6. [LOW] `AGENTS.md:45-49` — dos notas fijas bajo «Pendientes del arranque»**
Risk: la viñeta sustituida era un pendiente («revisar la skill cuando llegue el chat»). Las
nuevas ya no son pendientes sino notas estables del stack, que en este archivo viven en
§0.2 «Notas de versión del stack». La viñeta de `--muted` ya rompía esa lista, así que no es
grave.
Fix (recomendada, A): quitar las líneas 45–49 y añadir al final de §0.2 (máx. 95 caracteres):
```
- **UI de chat: patrones de AI Elements de shadcn.** Skill `shadcn`, regla `rules/chat.md`
  (`https://ui.shadcn.com/docs/ai-elements`). La skill `ai-elements` es la librería antigua
  (elements.ai-sdk.dev), que shadcn sustituye: no se usa (2026-12-08).
- **La skill `shadcn` ejecuta `npx shadcn@latest info --json` al cargarse.** Socket lo marca
  como riesgo de cadena de suministro; el humano aceptó ese riesgo (2026-12-08): no se cambia.
```
Alternativa B: dejarlas donde están.
Blocks: no — Decision: no

**Fuera del alcance (no bloquea).** `front/CLAUDE.md:28` mide 107 caracteres. Viene de
`367ae89` y este cambio no lo toca. `front/progress/impl_preparar-proyecto.md:167`
(«revisar la skill común `ai-elements`») queda resuelto con este cambio. Es histórico y no se
edita.

### Checkpoints aplicables
- [x] `pnpm verify` verde en la raíz y en `front`.
- [x] Copias de `front` iguales a la raíz (`sync-apps --check`).
- [x] Lo común se editó en la raíz, no en las copias.
- [x] Sin secretos ni dependencias nuevas (solo Markdown/JSON de skills y docs).
- [ ] Renglones ≤100 en lo editado (`front/CLAUDE.md:43`).
- [ ] Sin referencias vivas a la skill retirada (`tasks.md:32` de #36).

> Review Summary: examined 13 files (más el borrado de 129 de `ai-elements` y la búsqueda en
> raíz y `front`), found 0 CRITICAL, 1 HIGH, 1 MEDIUM, 4 LOW findings. Top priority: quitar
> `ai-elements` de la lista de skills de `tasks.md` de #36 antes de despacharla. Merge
> recommendation: **BLOCK** hasta aplicar los hallazgos 1 y 2.
