# Manga Barcelona 2026 · ¿qué vemos?

Horario del 32 Manga Barcelona (5–8 dic 2026) organizado por franjas horarias.
Cada persona escribe su nombre, elige **una actividad por fila** y pulsa *Enviar*;
en la pestaña **Respuestas** se ve qué ha elegido cada uno a cada hora, y en **Juntar**
cuándo estáis todos libres a la vez y en qué actividades coincidís.

Al enviar por primera vez, la página da un **código de edición** de 6 caracteres: con él
se puede editar ese plan desde otro móvil u ordenador (Respuestas → ✏️ Editar).

**Web:** https://manga-barcelona-horario.vercel.app

## Cómo está hecho

- `index.html` + `app.js`: la página, en React (cargado desde CDN, sin paso de build).
- `programa.js`: todas las actividades, extraídas de la *Guía Completa de Programación* (PDF).
- `api/votes.js`: función serverless de Vercel que guarda las respuestas en Redis (Upstash).
  - Un plan solo lo cambia o borra el navegador que lo creó (guarda un identificador secreto) o quien tenga su código de edición.
- `dev-server.mjs`: servidor para probar en local con una base de datos en memoria.

## Probar en local

```
node dev-server.mjs
```

Abre http://localhost:3000. Las respuestas se pierden al cerrar el servidor.

## Publicar en Vercel

1. En vercel.com → **Add New… → Project** → importa este repositorio de GitHub → **Deploy** (no hace falta configurar nada).
2. En el proyecto → **Storage** → **Upstash for Redis** (plan gratuito) → conéctalo al proyecto.
   Esto crea solas las variables `KV_REST_API_URL` y `KV_REST_API_TOKEN`.
3. **Deployments** → los tres puntos del último → **Redeploy**, para que coja las variables.

Opcional: crea la variable `ADMIN_KEY` con una clave tuya para poder borrar cualquier respuesta:

```
curl -X DELETE https://TU-WEB.vercel.app/api/votes -H "Content-Type: application/json" -H "x-admin-key: TU_CLAVE" -d "{\"name\":\"Nombre\"}"
```

(También puedes borrar respuestas desde la consola de Upstash: la clave es `mbcn26:votes`.)
