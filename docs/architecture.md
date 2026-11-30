# Arquitectura del SISTEMA — Qué significa "hacer un buen trabajo"

> Visión de conjunto: las apps, el contrato entre ellas y el flujo de datos extremo a
> extremo. La arquitectura INTERNA de cada app vive en `<app>/docs/architecture.md`.
> El `code-reviewer` evalúa contra ambos niveles. **Si no está aquí, no es un requisito.**
>
> 🧩 PLANTILLA: rellena los `{{huecos}}` al preparar el proyecto (AGENTS.md §0) y borra
> este aviso.

**Proyecto:** {{PROJECT_NAME}}
**Descripción:** {{PROJECT_DESCRIPTION}}

## Apps del sistema

| App | Carpeta | Stack | Responsabilidad |
|-----|---------|-------|-----------------|
| front | `front/` | Next.js + TS | {{UI: presenta, captura, valida en el borde}} |
| back  | `back/`  | {{NestJS}} + TS + Prisma | {{API: dueña de los datos y la lógica de dominio}} |

Regla de desacoplamiento: cada app es autocontenida (deps, verify, docs propios) y vive
en **su propio repo**. **Las apps solo se hablan por el contrato de la API**, nunca por
imports cruzados ni acceso directo a la base de datos de la otra.

## Contrato entre apps

- **Transporte:** {{REST JSON sobre HTTPS}}. Base URL por entorno: {{...}}.
- **Fuente de verdad del contrato:** el `design.md` del spec de cada feature define
  los endpoints/tipos que introduce; ninguna app lo cambia unilateralmente.
- **Contrato publicado (opcional):** {{si el back genera `back/openapi.json`, la raíz lo
  copia a `front/contract/openapi.json` con `pnpm sync:apps` (ya previsto en
  `feature_list.json → sync.contracts`) y el front genera sus tipos desde esa copia. Si el
  proyecto no usa OpenAPI, borra esta línea y la entrada de `sync.contracts`.}}
- **Validación en ambos lados:** el back valida requests (Zod en el borde); el front
  valida las respuestas con Zod antes de usarlas.
- **Errores:** {{formato de error común: status HTTP + cuerpo `{ code, message }`}}.

## Auth y acceso a datos — Patrón A

- **Front:** `@supabase/ssr` **solo** para login/sesión (cookies del App Router,
  `lib/supabase/` + `middleware.ts`). Envía el **JWT** a la API en cada llamada.
- **Back:** valida ese JWT con sus guards de rol y es el **único** que toca los datos
  de dominio.
- **Regla dura:** el front **nunca** consulta tablas de dominio en Supabase directo.
  Los datos de dominio **siempre** pasan por la API.

## Flujo de datos extremo a extremo

```
Usuario
  │
  ▼
front (Next.js) ── fetch/Server Action + JWT ──► back (API)
  │                                               │  guards (JWT/roles)
  │                                               ▼
  │                                        dominio + Prisma
  │                                               │
  ◄──────────── respuesta validada (Zod) ─────────┘
{{ajusta este diagrama al proyecto real}}
```

## Qué NO hacer (nivel sistema)

- No saltarse el contrato: nada de que el front lea la BD, ni de que el back devuelva
  formas no pactadas en el spec.
- No duplicar lógica de dominio en el front ({{la cascada, reglas de negocio}} viven
  en el back).
- No acoplar apps por imports o paquetes compartidos improvisados: son repos distintos.
  Si surge la necesidad real de compartir tipos, se decide explícitamente con el humano.
