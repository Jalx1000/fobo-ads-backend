# 04 UX/UI — GA4 Multi-Property + TikTok QR Fix

## Paleta y patrones existentes
- Fondo oscuro (#111827 / gray-900), tarjetas gray-800, texto gray-300/white
- Accent verde: green-400/500; accent naranja: orange-500 (GA4 color)
- Checkboxes: usar `accent-orange-500` para coincidir con el color de GA4
- Botones primarios: `bg-blue-600 hover:bg-blue-700`
- Toasts: ya existen en el sistema, usar `Toast.show(msg, 'success'|'error'|'info')`

---

## GA4 — Modal de propiedades rediseñado

### Layout

```
┌─────────────────────────────────────────────────┐
│  Propiedades de Google Analytics                 X │
│  usuario@example.com                             │
├─────────────────────────────────────────────────┤
│  [✓] Mi Sitio Web                                │
│       properties/123456789                       │
│                                                  │
│  [ ] E-commerce Tienda                           │
│       properties/987654321                       │
│                                                  │
│  [✓] Blog Corporativo                            │
│       properties/456789123                       │
│                                                  │
│  ─────────────────────────────────               │
│  3 propiedades · 2 activas                       │
└─────────────────────────────────────────────────┘
```

### Especificaciones de componentes

**Fila de propiedad (activa)**:
- Background: `bg-gray-700/50`
- Borde izquierdo: `border-l-2 border-orange-500`
- Checkbox: `accent-orange-500`, checked
- Nombre: `text-white font-medium text-sm`
- ID: `text-gray-400 text-xs font-mono`

**Fila de propiedad (inactiva)**:
- Background: `bg-gray-800/50`
- Sin borde izquierdo
- Checkbox: unchecked
- Nombre: `text-gray-400 text-sm`
- ID: `text-gray-500 text-xs font-mono`

**Footer del modal**:
- `text-gray-400 text-xs` → "N propiedades · M activas"

**Estado de carga**:
- Spinner en lugar de lista mientras se hace fetch
- `<div class="animate-spin ...">` centrado

**Estado vacío** (ninguna propiedad encontrada):
- Ícono de advertencia + texto "No se encontraron propiedades en esta cuenta"
- Botón "Reintentar"

---

## Tarjeta de cuenta GA4 en la lista

### Estado actual → nuevo

**Antes**:
```
[Google] Mi Sitio Web
         properties/123456789   [Cambiar] [Sync]
```

**Después**:
```
[Google] usuario@example.com
         2 activas              [Gestionar] [Sync todas]
```

- El botón "Cambiar" se renombra a "Gestionar" (texto más claro para multi-select)
- El botón "Sync" → "Sync todas" con tooltip "Sincroniza todas las propiedades activas"
- Badge de propiedades activas: `bg-orange-500/20 text-orange-400 text-xs px-2 py-0.5 rounded-full`

---

## Toast de conexión exitosa

**Mensaje**: "Cuenta Google conectada. X propiedad(es) encontradas y configuradas."
**Tipo**: success (verde)
**Duración**: 5 segundos (más tiempo que el default para que el usuario lo lea)

---

## TikTok QR — Sin cambios visuales

La UI del QR ya está diseñada correctamente. Una vez que el backend retorne `scan_qrcode_url` correcto:
- El `<img src="${data.scan_qrcode_url}">` cargará el QR real de TikTok
- El polling ya funciona (intervalo cada 2s revisando el status)
- Los estados `new`, `scanned`, `confirmed`, `expired` ya tienen mensajes en español

---

## Estados del sync multi-propiedad

Durante el sync, mostrar progreso en el botón:

**Sincronizando**: `⟳ Sincronizando... (2/3)`
**Completado**: `✓ 1,234 filas · 3 propiedades`
**Con errores**: `⚠ 2 ok · 1 error` (en amarillo)

Implementar via clase temporal en el botón que se remueve al completar.

---

## Accesibilidad

- Cada checkbox debe tener `id` único y `<label for="...">` asociado
- El modal debe tener `role="dialog"` y `aria-label="Propiedades de Google Analytics"`
- Las filas deben ser clicables en toda su área (no solo el checkbox)
