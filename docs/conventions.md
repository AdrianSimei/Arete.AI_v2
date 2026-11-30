# Convenciones compartidas del sistema

> Núcleo común a TODAS las apps. Cada app detalla las suyas en
> `<app>/docs/conventions.md` (front: Next.js; back: API Node). Si hay conflicto,
> **este archivo manda**.

## TypeScript (todas las apps)

- **`strict: true`** en `tsconfig.json`, sin excepciones.
- **Prohibido `any`.** Usa `unknown` + narrowing, genéricos o un tipo explícito. Si es
  inevitable, requiere un comentario justificándolo.
- Valida datos externos con **Zod** en el borde (requests en el back, respuestas de la
  API en el front); el resto del código asume datos ya tipados.
- Nada de Promises flotantes: toda promesa se `await`ea o se maneja explícitamente.

## Contrato entre apps

- Los tipos del contrato (request/response/errores) se definen en el spec de la
  feature (`design.md`) y se implementan idénticos en ambos lados.
- Cambiar el contrato = cambiar el spec primero (y avisar al humano), nunca un lado
  por su cuenta.

## Errores

- Errores **explícitos y nombrados**; nunca `null` ambiguo ni strings sueltos.
- Nunca stack traces al usuario final (ni por HTTP ni en UI).

## Tests

- Los tests **asertan comportamiento**, no implementación. Camino feliz + al menos un
  camino de error / edge case por unidad.
- Nada de mocks del sistema de archivos ni de la red cuando puedas usar el recurso
  real. Aísla estado entre tests.
- Nombres descriptivos: `rechaza email duplicado con 409`.
- Trazabilidad SDD: cada `R<n>` del spec ↔ al menos un test concreto.

## Comentarios

Por defecto **no** se escriben. Solo cuando explican un *por qué* no obvio (workaround
documentado, invariante sutil). Los nombres hacen el resto.
