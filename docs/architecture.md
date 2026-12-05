# Arquitectura del SISTEMA — Qué significa "hacer un buen trabajo"

> Visión de conjunto: las apps, el contrato entre ellas y el flujo de datos extremo a
> extremo. La arquitectura INTERNA de cada app vive en `<app>/docs/architecture.md`.
> El `code-reviewer` evalúa contra ambos niveles. **Si no está aquí, no es un requisito.**

**Proyecto:** Arete.AI_v2
**Descripción:** Sitio del estudio Areté.AI (marca padre): agentes de IA para empresas.
Los productos (Areté Palestra y los que vengan) viven en repos aparte.

## Qué es Areté.AI

Areté.AI es **la marca padre: un estudio** que construye sistemas multiagente para
empresas (legal y fiscal, salud, deporte…) y los lleva a producción. Cada producto
propio se llama «Areté + una palabra» (por ejemplo, **Areté Palestra**) y **no** se
construye en este proyecto: aquí solo vive el sitio público del estudio.

## Apps del sistema

| App | Carpeta | Repo | Stack | Responsabilidad |
|-----|---------|------|-------|-----------------|
| front | `front/` | `AdrianSimei/Arete.AI_v2_landing` | Next.js + TS + Tailwind v4 + shadcn/ui + GSAP + next-intl + Vercel AI SDK + Supabase (solo servidor) | Sitio del estudio: landing (ES/EN) que cuenta qué hace el estudio y qué lo distingue, sección de productos, formulario de contacto y chat de IA emergente |

Hoy el sistema tiene **una sola app**. No hay backend propio: lo que necesita servidor
(guardar el formulario, llamar al modelo de IA) corre en el servidor de Next.js
(Route Handlers / Server Actions). Los datos que envía el visitante se guardan en una base
de datos de **Supabase**, a la que solo accede ese servidor. El sitio no tiene login. Si un día hace falta una API propia, se registra como
app nueva (`feature_list.json → apps`) y esta sección define el contrato.

## Fuente de diseño

- El sistema de diseño de Areté.AI vive en `front/design-system/` (copia íntegra del
  export original, solo referencia) y se resume en **`front/PRODUCT.md`** y
  **`front/DESIGN.md`**. Toda UI se valida contra ellos.
- Los tokens (`tokens.css`) son la **única** fuente de color, tipografía, espaciado,
  radio, sombra y movimiento: se traducen al tema de Tailwind v4, no se duplican a mano.
- Los componentes del export (`bundle.js`, React 18 global) **no** se usan en runtime:
  se reimplementan con shadcn/ui + Radix siguiendo cada `components/<X>/README.md`.

## Contenido del sitio

- La landing **cuenta qué hace el estudio y qué lo distingue** (agentes de IA, la ventaja
  de contexto, trabajo en producción). No es una vitrina de proyectos.
- **Sección de productos:** Areté Palestra es el producto real de la sección (los demás son
  de relleno). Se presenta sin etapa y sin decir que es el primero ni el único (decisiones
  165A y 171A de front), con el contenido
  de su primera versión (descripción y lema en `front/design-system/README.md`, logos y
  banners `arete-palestra-*` en `front/design-system/assets/`). Mientras se construye, la
  sección puede llevar productos de ejemplo, **marcados como ejemplo en el código**, que se
  sustituyen por los reales antes de publicar.
- La acción principal es el **formulario de contacto**; «Escríbenos» lleva a él
  (decisión 136 de asistente-sitio).

## Integraciones de servidor (dentro de front)

- **Formulario de contacto → Supabase:** Server Action que valida con Zod en el servidor
  e inserta con `@supabase/supabase-js` usando la **clave secreta de Supabase, solo de
  servidor** (`.env`, nunca `NEXT_PUBLIC_*`). La tabla tiene **RLS activado y ninguna
  política para `anon` ni `authenticated`**: desde el navegador nadie la lee ni escribe.
  Protección contra spam y límite de envíos en el servidor. Esquema y migraciones
  versionadas en el repo del front (`supabase/migrations/`).
- **Chat de IA (ventana emergente a un costado):** Route Handler con Vercel AI SDK
  (proveedor configurado: `@ai-sdk/anthropic`); la clave del proveedor solo en el
  servidor. Responde sobre el estudio, ayuda a ver si el caso encaja y a **agendar una
  llamada** (cómo agenda: **pendiente**; si guarda datos, usa el mismo camino de servidor
  hacia Supabase). Límite de uso y de longitud de entrada para no exponer costo abierto.
- **Errores:** las rutas de servidor responden status HTTP + cuerpo `{ code, message }`;
  el cliente muestra un mensaje que dice qué hacer (regla de contenido de la marca).

## Flujo de datos extremo a extremo

```
Visitante
  │
  ▼
front (Next.js, /es · /en)
  ├─ páginas de contenido ── render en servidor (RSC), sin datos de dominio
  ├─ formulario ─────────── Server Action → Zod → Supabase (clave de servidor, RLS)
  └─ chat emergente ─────── Route Handler → AI SDK → proveedor del modelo (stream)
```

## Qué NO hacer (nivel sistema)

- No construir aquí productos (Palestra u otros): este repo es solo el sitio del estudio.
- No usar `bundle.js` del sistema de diseño en runtime ni colores/tamaños fuera de los
  tokens.
- No llamar al proveedor de IA ni a servicios con credenciales desde el cliente.
- No leer ni escribir Supabase desde el navegador, ni crear tablas sin RLS.
- No presentar productos de ejemplo como reales ni inventar clientes, casos o cifras.
- No acoplar con otros repos por imports o paquetes compartidos improvisados. Si surge la
  necesidad real de compartir tipos o diseño, se decide explícitamente con el humano.
