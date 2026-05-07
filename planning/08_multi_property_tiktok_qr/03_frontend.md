# 03 Frontend — GA4 Multi-Property + TikTok QR Fix

## Archivo principal
`public/dashboard/js/modules/accounts-view.js`

---

## Cambio 1 — Modal Google: de "seleccionar 1" a "activar/desactivar múltiples"

### Estado actual
- Modal lista propiedades y al hacer click en una → llama `_selectProperty(googleUserId, propertyId, displayName)`
- `_selectProperty` hace `PATCH /google/auth/property` con `{ google_user_id, property_id, property_name }`
- Solo 1 propiedad activa a la vez

### Estado nuevo
- Modal lista propiedades con **checkboxes** (toggle individual)
- Al hacer click en un checkbox → llama `PATCH /google/auth/property` con `{ google_user_id, property_id, is_active: true/false }`
- Badge visual: propiedad activa = verde, inactiva = gris
- Texto del botón que abre el modal:
  - Si hay propiedades activas: "X activas" (en verde)
  - Si no hay: "Configurar" (en naranja/amarillo)

### Nuevo método `_openGoogleModal(googleUserId)`
```javascript
static async _openGoogleModal(googleUserId) {
  // 1. Fetch /google/accounts/:google_user_id/properties
  // 2. Renderizar lista con checkboxes: checked si is_active === true
  // 3. Cada checkbox onChange → llamar _toggleProperty(googleUserId, propertyId, isActive)
}

static async _toggleProperty(googleUserId, propertyId, isActive) {
  await fetch('/google/auth/property', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ google_user_id: googleUserId, property_id: propertyId, is_active: isActive }),
  });
  // Re-render la fila para reflejar el nuevo estado
}
```

---

## Cambio 2 — Botón Sync de cuenta Google

### Estado actual
```javascript
// accounts-view.js línea ~340
if (network === 'google_analytics') {
    if (!propertyId) { alert('Sin propiedad'); return; }
    const params = new URLSearchParams({ property_id: propertyId, start, end });
    await fetch(`/google/metrics/sync?${params}`);
}
```

### Estado nuevo
```javascript
if (network === 'google_analytics') {
    // Sync ALL active properties for this account
    const params = new URLSearchParams({ google_user_id: googleUserId, start, end });
    const res = await fetch(`/google/metrics/sync?${params}`);
    const data = await res.json();
    // Mostrar toast: "X filas sincronizadas en Y propiedades"
}
```

El botón de sync debe recibir `googleUserId` en lugar de `propertyId`:
```html
<!-- línea ~263 en accounts-view.js -->
<button onclick="AccountsView.syncAccount('${acc.id}', '${acc.network}', '${acc.google_user_id}', this)">
```
(eliminar `propertyId` del argumento de sync para google_analytics)

---

## Cambio 3 — Toast al conectar cuenta Google

### Contexto
El callback de Google ahora redirige a `/cuentas?google_connected=true&properties=N`.

### Cambio
En la lógica de detección de query params al cargar la vista (donde ya se detecta `google_connected=true`):
```javascript
const urlParams = new URLSearchParams(window.location.search);
if (urlParams.get('google_connected') === 'true') {
    const count = urlParams.get('properties') || '0';
    Toast.show(`Cuenta Google conectada. ${count} propiedad(es) configuradas.`, 'success');
    // limpiar el query param del URL
    window.history.replaceState({}, '', window.location.pathname);
}
```

---

## Cambio 4 — Tarjeta de cuenta GA4 en la lista

### Estado actual
Muestra `property_name` o `property_id` de la única propiedad.

### Estado nuevo
```html
<!-- Mostrar resumen de propiedades activas -->
${acc.active_properties_count > 0
  ? `<span class="text-green-400">${acc.active_properties_count} propiedad(es) activa(s)</span>`
  : `<span class="text-gray-300 italic">Sin propiedades activas</span>`
}
```

Para esto, el endpoint `GET /google/auth/accounts` debe incluir `active_properties_count` en la respuesta.
(Agregar al backend: `_count: { where: { is_active: true } }` en el select de Prisma.)

---

## TikTok QR — No hay cambios en frontend

El bug es puramente de backend (unwrapping de respuesta). El frontend ya:
- Renderiza `data.scan_qrcode_url` como imagen
- Pollea `data.token` en `/tiktok/auth/qr/check`

Una vez que el backend retorne el payload correcto, el QR funcionará sin cambios en JS.

---

## Checklist frontend

- [ ] `_openGoogleModal` rediseñado con checkboxes multi-select
- [ ] `_toggleProperty` implementado (PATCH is_active toggle)
- [ ] Sync de GA4 usa `google_user_id` en lugar de `property_id`
- [ ] Toast con count de propiedades al conectar cuenta
- [ ] Tarjeta GA4 muestra "X activas" en lugar de 1 property_name
- [ ] Limpiar query param `google_connected` de la URL tras mostrar toast
