# Spec Driven Development (SDD)

> Flujo Kiro-style: **requirements → design → tasks → code**. El código no se escribe
> hasta que el spec está aprobado por un humano.

## Estructura

Cada feature con `"sdd": true` tiene una carpeta en cuanto deja `pending`, commiteada en
su rama `feature/<id>-<slug>` (llega a `develop` con el PR de la feature):

```
<app>/specs/<feature-name>/       # los specs viven DENTRO de cada app, no en la raíz
├── requirements.md   # QUÉ se necesita (EARS notation)
├── design.md         # CÓMO se construye (solo media/compleja)
└── tasks.md          # PASOS concretos a implementar
```

`<feature-name>` coincide con el campo `name` de la feature. En features **multi-app** hay
una **parte de spec por app**, con el contrato compartido congelado en el `design.md`. La
raíz **no** guarda specs: cada app valida los suyos con su check-harness (que también los
busca en su rama `feature/*` y en `origin/develop`) y la raíz delega.

## Estados de una feature

| Estado        | Significado                                                   |
|---------------|--------------------------------------------------------------|
| `pending`     | Sin spec. El `spec_author` es el primero en actuar.          |
| `spec_ready`  | Spec drafted. Esperando aprobación humana. NO se toca código. |
| `in_progress` | Spec aprobado. Un implementador de dominio trabajando.        |
| `in_review`   | Implementado. El `code-reviewer` valida trazabilidad y verify. |
| `done`        | PR mergeado a `develop`; card a Done e Issue cerrado.        |
| `blocked`     | Atascado. Razón en `progress/current.md`.                    |

## La puerta de aprobación humana

El flujo automático se detiene **una vez**: cuando el `spec_author` termina el spec,
marca `spec_ready` y para. El humano lee `specs/<feature>/` en la rama
`feature/<id>-<slug>` de la feature (ahí se commitea el spec; ver `docs/git-flow.md`) y
dice "aprobado" (o pide cambios, que se corrigen en esa misma rama). Solo entonces el
`leader` transiciona `spec_ready → in_progress`.

```
pending → [spec_author] → spec_ready → ⏸ HUMANO → in_progress → [implementer] → in_review → [reviewer]
        → PR a develop → merge → [leader] → done
```

## Complejidad adaptativa

El campo `complexity` de la feature rige cuánta ceremonia de spec se produce. **EARS y
la trazabilidad `R<n>`↔test son siempre obligatorios**; lo que escala es el diseño:

| complexity | Archivos de spec                                   | Diseño |
|------------|----------------------------------------------------|--------|
| `trivial`  | `requirements.md` + `tasks.md`                     | Sección `## Diseño` breve dentro de `requirements.md` |
| `baja`     | `requirements.md` + `tasks.md`                     | Sección `## Diseño` breve dentro de `requirements.md` |
| `media`    | `requirements.md` + `design.md` + `tasks.md`       | `design.md` completo |
| `compleja` | Los 3 + exploración previa (2-3 exploradores)      | `design.md` completo + alternativas |

Es la lectura literal de "suficientemente diseñado": ni sub- ni sobre-diseño.

## requirements.md — EARS estricto

EARS (Easy Approach to Requirements Syntax). Cada requirement es un párrafo numerado
con uno de estos cinco patrones:

| Patrón         | Plantilla                                                   |
|----------------|-------------------------------------------------------------|
| **Ubicuo**     | `El sistema DEBE <acción>.`                                 |
| **Evento**     | `CUANDO <disparador>, el sistema DEBE <acción>.`            |
| **Estado**     | `MIENTRAS <estado>, el sistema DEBE <acción>.`              |
| **Opcional**   | `DONDE <feature opcional>, el sistema DEBE <acción>.`       |
| **No deseado** | `SI <evento no deseado> ENTONCES el sistema DEBE <acción>.` |

Reglas duras:

- Cada requirement tiene id estable: `R1`, `R2`, …
- Cada requirement DEBE ser verificable por al menos un test concreto.
- No mezcles varios `DEBE` en un requirement. Si hay más de uno, pártelo.
- Solo `DEBE` / `NO DEBE`. Nada de "podría", "puede", "soporta".

Ejemplo:

```markdown
## R1
CUANDO el usuario envía el formulario de alta con un email válido, el sistema DEBE
crear el registro y responder `201` con el id creado.

## R2
SI el email ya existe ENTONCES el sistema DEBE responder `409` sin crear el registro.
```

## design.md — decisiones técnicas

Captura **antes** de tocar código (solo `media`/`compleja`):

- Qué archivos se crean / modifican (por app, si la feature toca varias).
- Qué firmas nuevas aparecen (funciones, componentes, route handlers, tipos).
- **El contrato entre apps** (features multi-app): endpoints, tipos de
  request/response y errores. Es la fuente de verdad de ambos lados; ninguna app lo
  cambia unilateralmente.
- Qué errores/excepciones se reutilizan o se añaden.
- Qué alternativa se descartó y por qué (mínimo una).

NO es ingeniería desde primeros principios — apóyate en `docs/architecture.md` y
`docs/conventions.md`. Documenta solo donde tu feature roza la frontera de esas reglas.

## tasks.md — checklist ejecutable

Pasos discretos en orden, cada uno con checkbox y los `R<n>` que cubre. Si la feature
toca varias apps, **etiqueta cada task con su app** y agrupa primero las de la app que
expone el contrato:

```markdown
- [ ] T1 [back] — Endpoint `POST /api/users` según contrato del design. Cubre: R1, R2.
- [ ] T2 [back] — Validar email con Zod y devolver 409 en duplicado. Cubre: R2.
- [ ] T3 [back] — Test `rechaza email duplicado con 409`. Cubre: R2.
- [ ] T4 [front] — Formulario de alta que consume `POST /api/users`. Cubre: R3.
- [ ] T5 [front] — Test `muestra error si el email ya existe`. Cubre: R3.
```

El implementador marca `[x]` cada task. El `code-reviewer` rechaza si queda alguna
`[ ]` sin justificación documentada en `progress/impl_<name>.md`.

## Trazabilidad (regla dura)

- Cada test debe poder mapearse a un `R<n>` de su spec.
- Cada `R<n>` debe tener al menos un test concreto.
- El `code-reviewer` comprueba esta correspondencia explícitamente y rechaza si falta.

El implementador documenta el mapa en `progress/impl_<name>.md`:

```markdown
## Trazabilidad
- R1 → `crea usuario con email válido`
- R2 → `rechaza email duplicado con 409`
```

## §Implementador — contrato que sigue el worker de dominio

Cuando el `leader` despacha a un agente de dominio (`frontend-developer`,
`backend-developer`, `prompt-engineer`) para implementar, ese worker sigue este
contrato:

1. Lee `docs/architecture.md`, `docs/conventions.md` y el spec completo.
2. Anota feature en curso + plan (T1..Tn) en `progress/current.md`.
3. Por cada `T<n>` en orden: implementa + escribe su test, marca `[x] T<n>`.
4. Asegura que cada `R<n>` queda cubierto por ≥1 test concreto.
5. Corre `pnpm verify` hasta que pase.
6. Registra en `progress/impl_<name>.md`: archivos tocados, mapa `R<n> → test`, salida
   de tests. **No marca `done`** (lo marca el leader tras el merge del PR).

## Cuándo NO aplica SDD

Las features con `"sdd": false` o sin el campo `sdd` no tienen spec. SDD solo se
aplica hacia adelante.
