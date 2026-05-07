# Frontend Agent — Google Analytics 4

## CORRECCIÓN ARQUITECTÓNICA CRITICA

El frontend NO es un proyecto Next.js separado.

El dashboard es una SPA estática servida por Express, dentro del mismo proyecto backend:
```
/etc/easypanel/projects/crm/fobo-ads-bakend/code/public/dashboard/
├── index.html
└── js/
    ├── app.js           ← entry point, importa vistas y registra rutas
    └── modules/
        ├── router.js        ← SPA router (history API)
        ├── api.js           ← cliente API (fetch directo)
        ├── accounts-view.js ← referencia para patrón de clase estática
        ├── ads-view.js
        ├── posts-view.js
        ├── tiktok-view.js   ← referencia para patrón de objeto literal
        ├── tiktok-ads-view.js
        └── brands-view.js
```

Todo el trabajo ocurre ÚNICAMENTE dentro de:
`/etc/easypanel/projects/crm/fobo-ads-bakend/code`

No tocar ningún otro proyecto ni directorio.

---

## Patrón de vistas existente

Hay dos estilos en uso:

**Estilo 1 — Objeto literal** (tiktok-view.js, ads-view.js):
```js
export const MyView = {
    render: async () => `<div>...html...</div>`,
    afterRender: async () => {
        // lógica JS post-render: event listeners, fetch, DOM manipulation
    }
};
```

**Estilo 2 — Clase estática** (accounts-view.js):
```js
export class MyView {
    static async render() { return `<div>...html...</div>`; }
    static async afterRender() { /* lógica */ }
    // métodos de acciones expuestos en window.MyView para handlers inline
}
window.MyView = MyView;
```

Para `analytics-view.js` usar **Estilo 1** (objeto literal), que es el más limpio para vistas de solo lectura.

**Cómo funciona el router:**
1. `router.js` llama `route.render()` → inyecta HTML en `#viewContainer`
2. Luego llama `route.afterRender()` → aquí va todo el JS (fetches, charts, etc.)
3. El router maneja transiciones de opacidad automáticamente

**Cómo se registra una ruta en app.js:**
```js
import { AnalyticsView } from './modules/analytics-view.js';

// en el constructor de App, en el objeto routes:
'/analytics': AnalyticsView,
```

**Cómo se agrega al menú en index.html:**
```html
<a href="/analytics" data-link class="text-sm font-bold pb-1 transition-all">ANALYTICS</a>
```
El atributo `data-link` es obligatorio — el router intercepta los clicks en estos elementos.

**Cómo se consume la API (api.js):**
```js
// Patrón: fetch directo con URLSearchParams
static async fetchGoogleMetrics(params) {
    const query = new URLSearchParams(params).toString();
    const res = await fetch(`/metrics?${query}`);
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Error ${res.status}`);
    }
    return res.json();
}

static async fetchGoogleAccounts(client) {
    const query = client ? `?client=${encodeURIComponent(client)}` : '';
    const res = await fetch(`/google/accounts${query}`);
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Error ${res.status}`);
    }
    return res.json();
}
```

---

## Endpoints de backend disponibles

```
GET    /google/auth                                 → redirige al OAuth de Google
GET    /auth/google/analytics/callback              → callback interno (no se llama desde JS)
POST   /google/auth/refresh                         → { google_user_id }
DELETE /google/auth/revoke                          → { google_user_id }
PATCH  /google/auth/property                        → { google_user_id, property_id }
GET    /google/accounts?client=                     → lista cuentas GA4 conectadas
GET    /google/sync?client=&start=YYYY-MM-DD&end=   → dispara sync manualmente
GET    /metrics?platform=google_analytics&client=&start=&end= → métricas GA4
```

El Property ID de GA4 tiene formato `properties/XXXXXXXXX`. Sin ese campo configurado, el sync no produce datos. La vista de accounts debe permitir ingresar/actualizar este campo.

---

## Tarea 1 — `api.js` — Agregar métodos de Google Analytics

**Archivo:** `/etc/easypanel/projects/crm/fobo-ads-bakend/code/public/dashboard/js/modules/api.js`

Agregar al final de la clase `ApiService`, antes del cierre `}`:

```js
static async fetchGoogleAccounts(client) {
    const query = client ? `?client=${encodeURIComponent(client)}` : '';
    const res = await fetch(`/google/accounts${query}`);
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Error ${res.status}`);
    }
    return res.json();
}

static async fetchGoogleMetrics(params) {
    const query = new URLSearchParams(params).toString();
    const res = await fetch(`/metrics?${query}`);
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Error ${res.status}`);
    }
    return res.json();
}

static async revokeGoogleAccount(googleUserId) {
    const res = await fetch('/google/auth/revoke', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ google_user_id: googleUserId }),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Error ${res.status}`);
    }
    return res.json();
}

static async updateGoogleProperty(googleUserId, propertyId) {
    const res = await fetch('/google/auth/property', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ google_user_id: googleUserId, property_id: propertyId }),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Error ${res.status}`);
    }
    return res.json();
}
```

---

## Tarea 2 — `analytics-view.js` — Vista de métricas GA4

**Archivo nuevo:** `/etc/easypanel/projects/crm/fobo-ads-bakend/code/public/dashboard/js/modules/analytics-view.js`

Usar estilo objeto literal (como `tiktok-view.js`).

### Estructura HTML (render)

```
[Filtros — fila horizontal]
  client (select, carga de /metrics/clients)
  start date (input date, default 30 días atrás)
  end date (input date, default hoy)
  Botón "Aplicar"

[Banner de estado — hidden por defecto]

[Cards de métricas — grid 4 columnas]
  Sesiones | Usuarios | Vistas de Página | Conversiones

[Cards secundarias — grid 4 columnas]
  Nuevos Usuarios | Tasa de Rebote | Duración Promedio | Ingresos

[Tabla de fuentes de tráfico]
  Columnas: Fuente/Medium | Sesiones | Usuarios | Vistas | Conversiones | Ingresos

[Estado vacío — hidden por defecto]
[Estado de carga — hidden por defecto]
```

### Mapeo de campos desde `/metrics`

Los campos del modelo `Metric` se reusan para GA4:

| Card | Campo Metric | Formato |
|---|---|---|
| Sesiones | `clicks` | número entero, toLocaleString() |
| Usuarios | `reach` | número entero |
| Vistas de Página | `impressions` | número entero |
| Conversiones | `conversions` | número entero |
| Nuevos Usuarios | `engagements` | número entero |
| Tasa de Rebote | `ctr` | `XX.X%` |
| Duración Promedio | `cost_per_result` | convertir seg a `Xm XXs` |
| Ingresos | `spend` | `$X,XXX.XX` |

### Tabla de fuentes

Agrupar por `campaign` (fuente) + `adset` (medium). Sumar el resto de campos numéricos por grupo.

### Colores de la vista

Usar naranja GA4: `#E37400` para acentos, bordes de cards activos, etc.
Icono: `fas fa-chart-line` o similar de FontAwesome.

### Estados

1. **Loading:** spinner central mientras carga
2. **Sin datos / sin cuenta:** mensaje "Conecta una cuenta de Google Analytics en Cuentas para ver tus métricas." con link a `/cuentas`
3. **Con datos:** grid de cards + tabla
4. **Error:** mensaje de error con botón "Reintentar"

### Después del render (afterRender)

- Cargar clientes desde `/metrics/clients` para el selector
- Al cambiar filtros o hacer click en "Aplicar": llamar `ApiService.fetchGoogleMetrics(params)` con `platform: 'google_analytics'`
- Renderizar cards con los valores sumados del array de métricas
- Renderizar tabla agrupada por fuente+medium

---

## Tarea 3 — `accounts-view.js` — Tarjeta Google Analytics

**Archivo a modificar:** `/etc/easypanel/projects/crm/fobo-ads-bakend/code/public/dashboard/js/modules/accounts-view.js`

### 3.1 — Agregar Google Analytics a NETWORKS

Agregar en el objeto `NETWORKS`:
```js
google_analytics: {
    label: 'Google Analytics 4',
    color: '#E37400',
    icon: 'fab fa-google',
    bg: 'bg-orange-500'
},
```

### 3.2 — Reemplazar `_comingSoon` por sección real

Actualmente la sección de Google llama a `_comingSoon()`. Reemplazar en `_render()`:

```js
// Antes:
sections.appendChild(AccountsView._comingSoon('google_ads', 'Google Ads, Analytics 4 y YouTube'));

// Después:
const googleAccounts = accounts.filter(a => a.network === 'google_analytics');
sections.appendChild(AccountsView._section('google_analytics', googleAccounts, brands, {}));
```

Asegurarse de que `/accounts` devuelva cuentas con `network: 'google_analytics'`. Si el backend todavía no normaliza esto, la sección mostrará "Sin cuentas conectadas" y el botón Agregar lanzará el modal de conexión.

### 3.3 — Modal de conexión Google Analytics

Agregar en `openAddModal`:
```js
else if (network === 'google_analytics') AccountsView._openGoogleModal();
```

Implementar `_openGoogleModal()`:
```js
static _openGoogleModal() {
    AccountsView._modal('googleModal', `
        <div class="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden">
            <div class="px-6 py-5 border-b border-gray-100">
                <h2 class="text-base font-bold text-gray-900">Conectar Google Analytics 4</h2>
                <p class="text-xs text-gray-400 mt-1">Autoriza el acceso a tus propiedades de GA4.</p>
            </div>
            <div class="p-6 space-y-3">
                <button onclick="AccountsView._startGoogleOAuth()"
                        class="w-full flex items-center gap-4 p-4 rounded-2xl border-2 border-gray-100 hover:border-orange-300 hover:bg-orange-50 transition-all text-left group">
                    <div class="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style="background:#E37400">
                        <i class="fab fa-google text-white text-sm"></i>
                    </div>
                    <div>
                        <div class="font-bold text-gray-800 text-sm">Iniciar sesión con Google</div>
                        <div class="text-xs text-gray-400">Se abrirá una ventana de autorización de Google.</div>
                    </div>
                    <i class="fas fa-arrow-right text-gray-300 group-hover:text-orange-500 ml-auto transition-colors"></i>
                </button>
            </div>
            <div class="px-6 pb-5">
                <button onclick="AccountsView.closeModal('googleModal')" class="w-full text-sm text-gray-400 hover:text-gray-600 font-semibold py-2">Cancelar</button>
            </div>
        </div>`);
}

static _startGoogleOAuth() {
    AccountsView.closeModal('googleModal');
    window.location.href = '/google/auth';
}
```

### 3.4 — Campo Property ID en la card de GA

La tarjeta de una cuenta `google_analytics` debe mostrar un campo editable para el Property ID.
Usar el método `_card()` que ya existe — agregar condicionalmente dentro del HTML de la card:

```js
${acc.network === 'google_analytics' ? `
<div class="flex items-center gap-2 pt-1">
    <label class="text-[10px] font-bold text-gray-400 uppercase flex-shrink-0">Property ID</label>
    <input type="text"
           id="propId-${acc.id}"
           value="${acc.property_id || ''}"
           placeholder="properties/XXXXXXXXX"
           class="text-xs font-mono text-gray-700 border border-gray-200 rounded-lg px-2 py-1 flex-1 focus:outline-none focus:border-orange-400">
    <button onclick="AccountsView.savePropertyId('${acc.id}', '${acc.google_user_id}')"
            class="text-[10px] font-bold px-2 py-1 rounded-lg bg-orange-50 text-orange-600 hover:bg-orange-100 transition-all flex-shrink-0">
        Guardar
    </button>
</div>` : ''}
```

Implementar `savePropertyId`:
```js
static async savePropertyId(accountId, googleUserId) {
    const input = document.getElementById(`propId-${accountId}`);
    if (!input) return;
    const propertyId = input.value.trim();
    if (!propertyId.startsWith('properties/')) {
        AccountsView.toast('El Property ID debe tener formato properties/XXXXXXXXX', 'red');
        return;
    }
    try {
        await ApiService.updateGoogleProperty(googleUserId, propertyId);
        AccountsView.toast('✅ Property ID guardado', 'green');
    } catch(e) {
        AccountsView.toast(`❌ ${e.message}`, 'red');
    }
}
```

---

## Tarea 4 — `router.js` — Registrar ruta `/analytics`

`router.js` en sí no necesita modificación — el routing funciona por configuración en `app.js`.

---

## Tarea 5 — `app.js` — Registrar vista y ruta

**Archivo:** `/etc/easypanel/projects/crm/fobo-ads-bakend/code/public/dashboard/js/app.js`

Agregar el import:
```js
import { AnalyticsView } from './modules/analytics-view.js';
```

Agregar la ruta en el objeto del constructor de `Router`:
```js
'/analytics': AnalyticsView,
```

---

## Tarea 6 — `index.html` — Agregar al menú de navegación

**Archivo:** `/etc/easypanel/projects/crm/fobo-ads-bakend/code/public/dashboard/index.html`

Agregar el link en el `<nav>`, entre TIKTOK y MARCAS (o al final según criterio visual):
```html
<a href="/analytics" data-link class="text-sm font-bold pb-1 transition-all">ANALYTICS</a>
```

El atributo `data-link` es obligatorio para que el router intercepte el click.

---

## Resumen de archivos

| Archivo | Acción |
|---|---|
| `public/dashboard/js/modules/api.js` | Modificar — agregar 4 métodos Google |
| `public/dashboard/js/modules/analytics-view.js` | Crear — vista completa de métricas GA4 |
| `public/dashboard/js/modules/accounts-view.js` | Modificar — sección GA4 + modal + campo Property ID |
| `public/dashboard/js/app.js` | Modificar — import + registro de ruta `/analytics` |
| `public/dashboard/index.html` | Modificar — link al menú de navegación |

---

## Checklist antes de marcar como listo

- [ ] La ruta `/analytics` carga sin error de consola
- [ ] El link ANALYTICS aparece en la barra de navegación y queda activo (azul) al navegar a esa ruta
- [ ] Los filtros (client, start, end) disparan un nuevo fetch al hacer click en Aplicar
- [ ] Las 8 cards muestran valores correctamente formateados
- [ ] La tabla agrupa por fuente+medium y muestra totales por grupo
- [ ] El estado vacío/sin-cuenta aparece cuando no hay datos
- [ ] La sección Google Analytics aparece en `/cuentas` (no como "Próximamente")
- [ ] El modal de conexión redirige correctamente a `/google/auth`
- [ ] El campo Property ID permite guardar y llama al endpoint PATCH
- [ ] No hay referencias a archivos en `/etc/easypanel/projects/crm/fobo-ads-nextjs/`
