# 07 — Frontend: refactor `analytics-view.js`

**Owner:** frontend (SPA `public/dashboard/`)
**Depende de:** Fases 1-5 del backend desplegadas

---

## Archivo afectado

```
public/dashboard/js/modules/analytics-view.js
```

NO tocar Next.js. NO tocar otros módulos del dashboard.

---

## Cambios concretos

### 1. `sumMetrics(metrics)` — leer campos nativos

Antes:
```js
function sumMetrics(metrics) {
    return metrics.reduce((acc, m) => {
        acc.clicks       += m.clicks       || 0;   // sessions
        acc.reach        += m.reach        || 0;   // activeUsers
        acc.impressions  += m.impressions  || 0;   // screenPageViews
        acc.conversions  += m.conversions  || 0;   // keyEvents
        acc.events       += m.cpm          || 0;   // eventCount
        acc.engagements  += m.engagements  || 0;   // newUsers
        acc.spend        += m.spend        || 0;   // totalRevenue
        acc._ctr_sum     += (m.ctr        || 0) * (m.impressions || 1);
        acc._cpr_sum     += (m.cost_per_result || 0) * (m.clicks || 1);
        acc._imp_total   += m.impressions  || 1;
        acc._clk_total   += m.clicks       || 1;
        return acc;
    }, { ... });
}
```

Después:
```js
function sumMetrics(metrics) {
    return metrics.reduce((acc, m) => {
        acc.sessions          += m.sessions           || 0;
        acc.active_users      += m.active_users       || 0;
        acc.screen_page_views += m.screen_page_views  || 0;
        acc.key_events        += m.key_events         || 0;
        acc.event_count       += m.event_count        || 0;
        acc.new_users         += m.new_users          || 0;
        acc.total_revenue     += m.total_revenue      || 0;
        // Promedios ponderados
        acc._bounce_sum   += (m.bounce_rate          || 0) * (m.screen_page_views || 1);
        acc._dur_sum      += (m.avg_session_duration || 0) * (m.sessions          || 1);
        acc._views_total  += m.screen_page_views || 1;
        acc._sess_total   += m.sessions          || 1;
        return acc;
    }, {
        sessions: 0, active_users: 0, screen_page_views: 0,
        key_events: 0, event_count: 0, new_users: 0, total_revenue: 0,
        _bounce_sum: 0, _dur_sum: 0, _views_total: 0, _sess_total: 0,
    });
}
```

### 2. `groupBySource(metrics)` — leer `session_source` / `session_medium`

```js
function groupBySource(metrics) {
    const map = {};
    for (const m of metrics) {
        const src = m.session_source || 'Directo';
        const med = m.session_medium || '(none)';
        const key = `${src}|||${med}`;
        if (!map[key]) {
            map[key] = {
                source: src, medium: med,
                sessions: 0, active_users: 0, screen_page_views: 0,
                key_events: 0, event_count: 0,
            };
        }
        map[key].sessions          += m.sessions           || 0;
        map[key].active_users      += m.active_users       || 0;
        map[key].screen_page_views += m.screen_page_views  || 0;
        map[key].key_events        += m.key_events         || 0;
        map[key].event_count       += m.event_count        || 0;
    }
    return Object.values(map).sort((a, b) => b.sessions - a.sessions);
}
```

### 3. `syncData()` — usar `/google-metrics/sync?property_id=...`

Reemplazar:
```js
const url = `/google/sync?client=${encodeURIComponent(client)}&start=${start}&end=${end}`;
```

Por:
```js
const propertyId = elProperty.options[elProperty.selectedIndex]?.dataset.property;
const url = `/google-metrics/sync?property_id=${encodeURIComponent(propertyId)}&start=${start}&end=${end}`;
```

(El `data-property` ya está poblado en el `<option>`, ver línea 285 de `analytics-view.js`.)

### 4. `loadMetrics()` — usar `/google-metrics?property_id=...`

Reemplazar:
```js
const params = new URLSearchParams({
    platform: 'google_analytics',
    client,
    start: elStart.value,
    end:   elEnd.value,
});
const res = await fetch(`/metrics?${params}`);
```

Por:
```js
const propertyId = elProperty.options[elProperty.selectedIndex]?.dataset.property;
const params = new URLSearchParams({
    property_id: propertyId,
    start: elStart.value,
    end:   elEnd.value,
});
const res = await fetch(`/google-metrics?${params}`);
```

### 5. Render de cards — usar nuevos nombres de totals

```js
const totals = sumMetrics(metrics);
const bounce = totals._views_total > 0 ? totals._bounce_sum / totals._views_total : 0;
const dur    = totals._sess_total  > 0 ? totals._dur_sum    / totals._sess_total  : 0;

document.getElementById('gaSessions').textContent    = totals.sessions.toLocaleString();
document.getElementById('gaUsers').textContent       = totals.active_users.toLocaleString();
document.getElementById('gaPageviews').textContent   = totals.screen_page_views.toLocaleString();
document.getElementById('gaConversions').textContent = totals.key_events.toLocaleString();
document.getElementById('gaEvents').textContent      = totals.event_count.toLocaleString();
document.getElementById('gaNewUsers').textContent    = totals.new_users.toLocaleString();
document.getElementById('gaBounce').textContent      = `${bounce.toFixed(1)}%`;
document.getElementById('gaDuration').textContent    = formatDuration(dur);
```

**Nota sobre bounce_rate:** GA4 ya devuelve la tasa de rebote como porcentaje 0-100 (no fracción 0-1). Antes el código hacía `(ctr * 100).toFixed(1)` lo cual era doble multiplicación si bounceRate llegaba como 0-1. Confirmar el rango en una respuesta real GA4 — si llega como 0-1, mantener `*100`; si llega como 0-100, no multiplicar. **Validar contra los números actuales del dashboard.**

### 6. Render tabla de fuentes

```js
tbody.innerHTML = groups.length === 0
    ? '<tr><td colspan="6" class="text-center py-8 text-gray-400">Sin datos de fuentes</td></tr>'
    : groups.map(g => `
    <tr class="border-b border-gray-50 hover:bg-gray-50 transition-colors">
        <td class="py-3 px-6">
            <div class="font-semibold text-gray-800">${g.source}</div>
            <div class="text-[10px] text-gray-400">${g.medium}</div>
        </td>
        <td class="text-right py-3 px-4 font-mono text-gray-700">${g.sessions.toLocaleString()}</td>
        <td class="text-right py-3 px-4 font-mono text-gray-700">${g.active_users.toLocaleString()}</td>
        <td class="text-right py-3 px-4 font-mono text-gray-700">${g.screen_page_views.toLocaleString()}</td>
        <td class="text-right py-3 px-4 font-bold" style="color:#8b5cf6">${g.key_events.toLocaleString()}</td>
        <td class="text-right py-3 px-6 font-mono text-gray-700">${g.event_count.toLocaleString()}</td>
    </tr>`).join('');
```

---

## Lo que NO cambia

- HTML/markup de la vista (cards, tabla, filtros, estados loading/empty/error)
- Carga de cuentas desde `/google/accounts` (sigue siendo del módulo OAuth)
- Manejo de `SERVICE_DISABLED` y otros errores Google API
- IDs de DOM (`gaSessions`, `gaUsers`, etc.)
- Comportamiento del selector de propiedad y los handlers de botones

---

## Checklist frontend

- [ ] `sumMetrics` lee campos nativos
- [ ] `groupBySource` lee `session_source` / `session_medium`
- [ ] `syncData` apunta a `/google-metrics/sync?property_id=...`
- [ ] `loadMetrics` apunta a `/google-metrics?property_id=...`
- [ ] Cards muestran los mismos números que antes del refactor (validación visual)
- [ ] Tabla muestra las mismas filas y orden que antes
- [ ] Tasa de rebote y duración promedio coinciden con GA4 (UI o GA4 directo)
