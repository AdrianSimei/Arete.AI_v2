# Arquitectura del SISTEMA — Qué significa "hacer un buen trabajo"

> Visión de conjunto: las apps, el contrato entre ellas y el flujo de datos extremo a
> extremo. La arquitectura INTERNA de cada app vive en `<app>/docs/architecture.md`.
> El `code-reviewer` evalúa contra ambos niveles. **Si no está aquí, no es un requisito.**

**Proyecto:** Arete.AI_v2
**Descripción:** Sitio del estudio Arete.AI (marca padre): agentes de IA para empresas.
Los productos (Arete Palestra y los que vengan) viven en repos aparte.

## Qué es Arete.AI

Arete.AI es **la marca padre: un estudio** que construye sistemas multiagente para
empresas (legal y fiscal, salud, deporte…) y los lleva a producción. Cada producto
propio se llama «Arete + una palabra» (el primero es **Arete Palestra**) y **no** se
construye en este proyecto: aquí solo vive el sitio público del estudio.

## Apps del sistema

| App | Carpeta | Repo | Stack | Responsabilidad |
|-----|---------|------|-------|-----------------|
| front | `front/` | `AdrianSimei/Arete.AI_v2_landing` | Next.js + TS + Tailwind v4 + shadcn/ui + GSAP + next-intl + AI SDK | Sitio del estudio: contenido de marketing (ES/EN), formulario de waitlist/contacto y demo de agente con IA |

Hoy el sistema tiene **una sola app**. No hay backend propio: lo que necesita servidor
(enviar el formulario, llamar al modelo de IA) corre en el servidor de Next.js
(Route Handlers / Server Actions). Si un día hace falta una API propia, se registra como
app nueva (`feature_list.json → apps`) y esta sección define el contrato.

## Fuente de diseño

- El sistema de diseño de Arete.AI vive en `front/design-system/` (copia íntegra del
  export original, solo referencia) y se resume en **`front/PRODUCT.md`** y
  **`front/DESIGN.md`**. Toda UI se valida contra ellos.
- Los tokens (`tokens.css`) son la **única** fuente de color, tipografía, espaciado,
  radio, sombra y movimiento: se traducen al tema de Tailwind v4, no se duplican a mano.
- Los componentes del export (`bundle.js`, React 18 global) **no** se usan en runtime:
  se reimplementan con shadcn/ui + Radix siguiendo cada `components/<X>/README.md`.

## Integraciones de servidor (dentro de front)

- **Formulario (waitlist/contacto):** Server Action o Route Handler; valida con Zod en
  el servidor. Destino de los datos: **pendiente** (se decide en la feature del formulario:
  servicio de email, base de datos…). Nunca se expone una credencial al cliente.
- **Demo de IA:** Route Handler con Vercel AI SDK; la clave del proveedor solo en el
  servidor (`.env`, nunca `NEXT_PUBLIC_*`). Límite de uso y de longitud de entrada para
  no exponer costo abierto.
- **Errores:** las rutas de servidor responden status HTTP + cuerpo `{ code, message }`;
  el cliente muestra un mensaje que dice qué hacer (regla de contenido de la marca).

## Flujo de datos extremo a extremo

```
Visitante
  │
  ▼
front (Next.js, /es · /en)
  ├─ páginas de contenido ── render en servidor (RSC), sin datos de dominio
  ├─ formulario ─────────── Server Action → Zod → destino pendiente
  └─ demo de IA ─────────── Route Handler → AI SDK → proveedor del modelo (stream)
```

## Qué NO hacer (nivel sistema)

- No construir aquí productos (Palestra u otros): este repo es solo el sitio del estudio.
- No usar `bundle.js` del sistema de diseño en runtime ni colores/tamaños fuera de los
  tokens.
- No llamar al proveedor de IA ni a servicios con credenciales desde el cliente.
- No acoplar con otros repos por imports o paquetes compartidos improvisados. Si surge la
  necesidad real de compartir tipos o diseño, se decide explícitamente con el humano.
