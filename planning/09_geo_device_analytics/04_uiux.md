# UX/UI — Feature 09: Geo Heatmap + Device Filter

## Contexto

- UI Kit: Material UI v6 (MUI)
- Paleta actual del proyecto: naranja (#E37400 usado en iconos), fondo blanco, texto gris.
- Estilo general: cards con `variant="outlined"`, tipografía limpia, sin sombras fuertes.

## Especificaciones visuales

### Mapa de calor mundial

**Layout:**
- Card de ancho completo (12/12 columnas) ubicada debajo de las cards de KPI.
- Altura del mapa: 280-320px.
- Header de la card: título "Distribución geográfica" (h6, fontWeight 600) a la izquierda + Select de métrica a la derecha.

**Colores del heatmap:**
- Sin datos: `#f0f0f0` (gris muy claro)
- Mínimo: `#FFE0B2` (naranja muy claro, MUI orange[100])
- Máximo: `#E65100` (naranja oscuro, MUI deepOrange[900])
- Usar interpolación lineal entre estos dos extremos según el valor normalizado.
- Bordes entre países: blanco `#FFFFFF`, stroke 0.5px.

**Tooltip al hover:**
- Usar el Tooltip de MUI, aparece arriba del país.
- Contenido: `[Nombre del país]: [valor formateado]`
- Ejemplo: "México: 120,000 impresiones"

**Selector de métrica:**
- Select pequeño (`size="small"`) con opciones: Impresiones / Alcance / Clics / Inversión ($).
- Posicionado a la derecha del título de la card.

**Tabla de top países:**
- Debajo del mapa, listar los top 5 países.
- Dos columnas: nombre del país (izquierda) y valor (derecha, negrita).
- Separador: solo padding vertical (py: 0.5), sin líneas divisoras.
- Caption "Top países" encima.

**Estado vacío:**
- Centro de la card: ícono `PublicIcon` de MUI en gris + texto "No hay datos geográficos para el período seleccionado."
- Misma altura que el mapa (280px) para no colapsar el layout.

**Estado loading:**
- Skeleton rectangular de la altura del mapa.
- Skeleton de texto para el título y el selector.

---

### Filtro por dispositivo

**Posición:** En la barra de filtros existente, después del selector de plataforma (si existe) y antes del botón "Aplicar".

**Componente:** `Select` MUI, `size="small"`, `minWidth: 200`.

**Opciones:**
- "Todos los dispositivos" (valor: `all`)
- "Mobile" (valor: `mobile`)
- "Desktop" (valor: `desktop`)
- "Connected TV" (valor: `connected_tv`)
- "Desconocido" (valor: `unknown`)

**Label:** "Dispositivo"

**Comportamiento:** Al cambiar el valor, NO dispara fetch automáticamente. El usuario debe presionar "Aplicar" igual que con los otros filtros. Esto mantiene consistencia con el patrón actual.

---

### Card de distribución por dispositivo

**Layout:** Card de ancho medio (6/12 columnas en md), al lado de otra card si hay espacio.

**Contenido:**
- Título: "Por dispositivo" (h6)
- Lista vertical de dispositivos con barra de progreso horizontal (MUI LinearProgress o Box con width calculado).
- Cada fila: [Ícono dispositivo] [Nombre] [Barra] [% del total]

**Íconos sugeridos:**
- Mobile: `SmartphoneIcon`
- Desktop: `ComputerIcon`
- Connected TV: `TvIcon`
- Unknown: `DeviceUnknownIcon`

**Colores de barras:** Naranja primario del proyecto (`#E37400`).

---

### Layout general de la página de métricas Ads

```
[FilterBar: cliente | fecha inicio | fecha fin | dispositivo | [Aplicar]]

[KPI Card] [KPI Card] [KPI Card] [KPI Card]   ← fila 1 (4 cols)

[Mapa mundial — 12 cols]                        ← fila 2

[Card por dispositivo — 6 cols] [Card vacía o futura — 6 cols]  ← fila 3
```

---

## Checklist visual

- [ ] Mapa renderiza con datos reales (no placeholder).
- [ ] Países sin datos aparecen en gris claro, no en blanco puro.
- [ ] Tooltip aparece correctamente al hover sobre un país con datos.
- [ ] El selector de métrica cambia los colores del mapa sin hacer un nuevo fetch (es client-side).
- [ ] La tabla de top países se actualiza al cambiar la métrica.
- [ ] El filtro de dispositivo aparece en la barra de filtros.
- [ ] Estado loading muestra skeletons en lugar del mapa.
- [ ] Estado vacío muestra mensaje centrado con ícono.
- [ ] La página es responsive: en mobile el mapa ocupa 12 cols y hace scroll horizontal si es necesario, o se muestra solo la tabla de top países.
- [ ] Los colores del heatmap son consistentes con la paleta naranja del dashboard.
