# 07 — UX: validación visual

**Owner:** uiux
**Depende de:** Fase 6 (frontend) desplegada

---

## Alcance

Este refactor es **internal-only**: cambia el contrato API y el shape de los datos, NO el diseño visual. La responsabilidad de UX aquí es **garantizar que el usuario final no perciba ningún cambio** salvo, en su caso, una corrección de números si había bugs de mapeo previos.

---

## Pantallas afectadas

Solo `/cuentas/google-analytics` o la ruta SPA donde se renderiza `AnalyticsView` (vista "Google Analytics 4" del dashboard).

### Elementos a validar

#### Cards primarias (4 KPIs)
| Label | Antes (campo `Metric`) | Después (campo `GoogleAnalyticsMetric`) |
|---|---|---|
| Usuarios Activos | `m.reach` | `m.active_users` |
| Eventos | `m.cpm` | `m.event_count` |
| Eventos Clave | `m.conversions` | `m.key_events` |
| Sesiones | `m.clicks` | `m.sessions` |

#### Cards secundarias (4 KPIs)
| Label | Antes | Después |
|---|---|---|
| Nuevos Usuarios | `m.engagements` | `m.new_users` |
| Vistas de Página | `m.impressions` | `m.screen_page_views` |
| Tasa de Rebote | `m.ctr` | `m.bounce_rate` |
| Duración Promedio | `m.cost_per_result` | `m.avg_session_duration` |

#### Tabla "Fuentes de Tráfico" (6 columnas)
| Columna | Antes | Después |
|---|---|---|
| Fuente / Medium | `m.campaign / m.adset` | `m.session_source / m.session_medium` |
| Sesiones | `m.clicks` | `m.sessions` |
| Usuarios | `m.reach` | `m.active_users` |
| Vistas | `m.impressions` | `m.screen_page_views` |
| Eventos Clave | `m.conversions` | `m.key_events` |
| Eventos | `m.cpm` | `m.event_count` |

---

## Procedimiento de validación

1. **Pre-deploy** — Tomar screenshot de la vista Analytics con un rango de 30 días y un property GA4 que tenga datos. Anotar los 8 valores de las cards y las primeras 5 filas de la tabla.
2. **Post-deploy** — Repetir con el mismo rango y propiedad.
3. **Comparar** — Los números deben ser idénticos.
4. **Fuente de verdad** — Si hay discrepancia, abrir GA4 directamente (analytics.google.com) y comparar contra los números nativos. El refactor es **legítimo** si los nuevos números coinciden con GA4 aunque difieran de los antiguos (significa que había un bug de mapeo previo).

---

## Casos especiales a observar

1. **Tasa de Rebote** — el código actual hace `(ctr * 100).toFixed(1)`. Si la API GA4 devuelve `bounceRate` ya en formato 0-100, el dashboard actual está mostrando un número 100× mayor (bug histórico oculto). Validar contra GA4 directo y, si el valor antiguo era erróneo, dejar constancia en el ticket.
2. **Duración Promedio** — `formatDuration()` espera segundos. `averageSessionDuration` GA4 viene en segundos como float. Sin cambio de comportamiento.
3. **Total Revenue** — Actualmente NO se muestra en la UI (`spend` no se renderiza en analytics-view). El campo existe en el modelo nuevo para futuro uso pero esta vista no lo expone. Sin acción.

---

## Checklist UX

- [ ] Cards primarias: 4 labels y valores idénticos a pre-refactor (o coincidentes con GA4 nativo)
- [ ] Cards secundarias: 4 labels y valores idénticos
- [ ] Tabla de fuentes: misma cantidad de filas, mismo orden, mismos valores
- [ ] Estados loading / empty / error / noproperty se siguen mostrando correctamente
- [ ] Botón "Sincronizar" funciona y muestra toast verde al éxito
- [ ] Manejo del error `SERVICE_DISABLED` sigue mostrando el link a GCP
- [ ] Selector de propiedades GA4 carga las cuentas conectadas
- [ ] Cambiar de propiedad recarga los datos automáticamente

---

## Sin diseño nuevo

NO se requieren wireframes, mockups ni decisiones de diseño. Esta entrega es 100% técnica.
