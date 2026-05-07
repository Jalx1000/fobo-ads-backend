# Planning 10 — Debug Meta Sync + Paginación Posts

## Fecha
2026-05-07

## Tareas implementadas

### Tarea 1 — Ocultar vista Marcas (Frontend)
**Resultado:** Sin acción necesaria. La vista de "Marcas" ya no existe en la navegación.
`sidebar-nav-items.ts` contiene solo: Tablero, Google Analytics, Publicaciones, Cuentas publicitarias.
No hay ruta `/marcas` ni `/brands` en el filesystem del frontend.

---

### Tarea 2 — Debug integración Meta (Backend)
**Archivos modificados:**
- `src/modules/meta/meta.service.ts` — método `syncBusinessData`

**Causas identificadas:**
1. `META_ACCESS_TOKEN` no se validaba como requerido antes de la llamada al BM (solo `META_BUSINESS_MANAGER_ID`). Agregado guard.
2. Errores de red en `getAdAccountsFromBM` / `getPagesFromBM` se tragaban silenciosamente via catch en el loop. Ahora se loggea `e.response?.data` (la respuesta de error de Meta Graph API) que contiene el código de error OAuth.
3. Arrays vacíos devueltos por el BM no tenían warning — ahora se loggea explícitamente indicando que hay que revisar permisos del token (`business_management`) y que el BM ID tenga cuentas/páginas owned o client.
4. `fetchAdInsights` con rango de fechas sin campañas activas devolvía 0 sin aviso. Ahora se loggea `warn` con el rango consultado.
5. Se expone `e.response?.data` en todos los catch de bucles para ver el mensaje real de Meta.

**Cómo diagnosticar:**
```
GET /meta/sync/business?start=2026-01-01&end=2026-01-31
```
Revisar logs del servidor — ahora incluyen:
- Token presente (longitud)
- Número de ad accounts y páginas encontrados en el BM
- Por cada ad account: número de insights devueltos y warning si es 0
- Response body de Meta en cada error

---

### Tarea 3 — Paginación en vista de Publicaciones

**Backend:**
- `src/modules/metrics/metrics.repository.ts` — `getPosts` ahora retorna `{ data, total, page, limit, hasMore }`
  - Parámetros: `page` (default 1), `limit` (default 20, max 100)
  - `client` es obligatorio — el controller retorna 400 si no se provee
- `src/modules/metrics/metrics.service.ts` — propaga `page` y `limit`
- `src/modules/metrics/metrics.controller.ts` — lee `page` y `limit` del query string, valida `client`

**Contrato de API:**
```
GET /metrics/posts?client=NombreMarca&page=1&limit=20
Response: { data: Post[], total: number, page: number, limit: number, hasMore: boolean }
```

**Frontend:**
- `src/services/api/services/posts.ts` — nuevo servicio con hooks `useGetPostsService` y `useGetClientsService`
- `src/app/[language]/(app)/posts/page-content.tsx` — reescrito completamente:
  - Carga lista de clientes desde `/metrics/clients` al montar
  - Selector de marca (requerido) visible en la parte superior
  - 20 posts por defecto, paginados
  - Botón "Cargar más" agrega al listado existente (no reemplaza)
  - Estado de carga con `CircularProgress` durante fetch inicial y carga adicional
  - Manejo de error con `Alert`

## Notas arquitectónicas
- El endpoint `/metrics/posts` ahora requiere `client` obligatoriamente (400 si falta).
  Esto es un breaking change menor vs. la versión anterior que aceptaba queries sin cliente.
  Justificado: sin filtro de cliente la query podía retornar miles de posts sin paginación útil.
