# Verificación — Cómo demostrar que el trabajo funciona

> Regla de oro: **el agente no dice "funciona", lo demuestra.** Toda feature termina
> con evidencia ejecutable, no con afirmaciones.

El comando único de verificación (raíz) es:

```bash
pnpm verify
```

que encadena tres cosas y debe terminar **verde** antes de marcar cualquier feature como
`done`:

1. `pnpm test:harness` — las pruebas de los scripts de la raíz (`scripts/**/*.test.mjs`).
2. `pnpm check:harness` — los invariantes del arnés (Nivel 0).
3. `node scripts/verify-apps.mjs` — el `verify` de cada app registrada.

Se corre **desde la raíz del proyecto**. Dentro del repo de una app, `pnpm verify` es el
de esa app: su `check:harness` + su código.

- `pnpm verify:all` — fuerza el verify de TODAS las apps instaladas (útil antes de una
  release o tras cambios transversales).
- `pnpm verify:<app>` (p. ej. `verify:front`) — itera rápido sobre una sola app.
- Las apps **sin instalar** se saltan con `[WARN]`, así el template funciona desde el
  minuto cero. **Lo decide cada app, no la raíz:** la raíz solo ejecuta el `verify`
  registrado y no asume el stack de nadie. En las apps Node lo hace
  `<app>/scripts/verify-code.mjs`, con esta regla: **instalada = su `package.json`
  declara dependencias _y_ existe `node_modules/`.** Ninguna señal basta sola: la
  plantilla ya trae un `package.json` por app, y pnpm crea un `node_modules/` vacío al
  correr cualquier script. Una app que no sea Node debe saltarse igual con su propio
  `verify`.
- **pnpm instala antes de correr scripts.** Dentro de una app, `pnpm verify` (y por tanto
  el hook `Stop`) dispara la instalación implícita de pnpm *antes* del script: si la app
  tiene dependencias declaradas sin instalar, pnpm **las instala por red** y después se
  verifica de verdad; el aviso de "sin instalar" no llega. Es el comportamiento por
  defecto de pnpm y solo ocurre en el primer `verify` de una app recién clonada. Si
  prefieres controlarlo, corre `pnpm install` al empezar. Desde la raíz no pasa: ahí el
  `verify` de cada app se lanza con `node`.

## Niveles de verificación

### Nivel 0 — Invariantes del arnés (siempre)

El `check-harness.mjs` de **cada app** valida su proceso: ≤1 feature activa (`in_progress`
o `in_review`), estados y `complexity` válidos, specs presentes para features `sdd` (en el
árbol o en su rama `feature/*` mientras no se mergea), y skills como archivos reales
(falla ante symlinks en `.claude/skills/`; solo avisa si queda la caché `.agents/` del
CLI, que se puede borrar).

El `check-harness.mjs` de **la raíz** valida lo que es de todas y delega en el de cada
app:

- **Registro de apps sano:** cada app declara `path`, `domains` y `verify`, y su carpeta
  existe. Si falta, dice cómo traerla (`pnpm apps:crear` o `pnpm apps:clone`).
- **El repo de la raíz no guarda ninguna app.** Su `.gitignore` excluye `front/`,
  `back/`… Si aun así su git registra (o registró alguna vez) una de esas carpetas, un
  cambio de rama en la raíz borraría archivos del repo de la app. Es un FALLO (ver
  `docs/git-flow.md`). En uso normal nunca salta: es la alarma por si esa protección se
  rompe.
- **Copias al día:** lo común que cada app lleva copiado (agentes, skills,
  `docs/sistema/`, scripts del arnés…) coincide con la raíz. Si no, FALLO: corre
  `pnpm sync:apps` (ver `docs/git-flow.md` §"Cambiar algo común").

### Nivel 1 — Tipos y lint (obligatorio, por app)

Cada app expone `typecheck` (`tsc --noEmit`, TS `strict`), `lint` (`eslint .`, flat
config; en Next.js 16 ya no existe `next lint`) y `test`. Los corre
`<app>/scripts/verify-code.mjs`, única definición por app: la usan su `verify` y el
registro de la raíz. Si la app no está instalada avisa y no falla, así funciona también el hook
`Stop` de una sesión abierta dentro de una app aún sin instalar.

### Nivel 2 — Tests unitarios / integración (obligatorio, por app)

Toda unidad pública tiene al menos un test (front: Vitest + Testing Library;
back: Jest o Vitest según framework) que cubre camino feliz + un camino de error.

### Nivel 3 — E2E (obligatorio para flujos de UI)

Flujos de usuario completos con **Playwright** contra la app levantada.

### Nivel 4 — Verificación en runtime (recomendado para UI)

Confirma que el cambio funciona en la app corriendo, no solo que compila: skill
`next-dev-loop` sobre un `next dev` vivo.

### Nivel 5 — Contrato entre apps (obligatorio en features multi-app)

El contrato del `design.md` del spec se congela antes de implementar, y los tipos de
request/response que define son la referencia de ambos lados. Con él congelado, la parte
que lo EXPONE (back) y la que lo CONSUME (front) avanzan en paralelo, cada una en su
repo; antes de cerrar, el consumidor se prueba contra el contrato real. Si el back
publica `openapi.json`, `pnpm sync:apps` lleva su copia al front y el verify de la raíz
falla mientras esa copia esté desfasada.

### Nivel 6 — Trazabilidad de requirements (obligatorio para `sdd: true`)

Cada `R<n>` de `specs/<name>/requirements.md` se mapea a ≥1 test concreto (en la app
que corresponda). El `code-reviewer` rechaza si falta cobertura. El implementador
documenta el mapa en `progress/impl_<name>.md` (sección por app).

## Anti-patrones (no hacer)

- ❌ "Añadí el endpoint, debería funcionar." → falta test ejecutable.
- ❌ Test que solo verifica que la función no lanza excepción. → comprueba el resultado.
- ❌ Mockear todo hasta que el test no pruebe nada real.
- ❌ Marcar `done` sin `pnpm verify` verde.
- ❌ Verificar solo una app cuando la feature tocaba dos.

## Verificación final antes de cerrar

```bash
pnpm verify   # debe terminar en verde
```

Si está rojo, **no** marques nada como `done`. Anota el bloqueo en
`progress/current.md` y pon la feature en `blocked`.
