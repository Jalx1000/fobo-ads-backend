# UI/UX — Google Analytics 4

## Contexto

Dos superficies impactadas: (1) la tarjeta GA en `/ad-accounts` y (2) la nueva página `/analytics`. Ambas deben ser consistentes con los patrones exactos que ya existen en el código — no inventar nada nuevo.

Referencia de código real confirmada:
- Tarjeta: `src/app/[language]/(app)/ad-accounts/page-content.tsx`
- Sidebar: `src/components/sidebar/sidebar-nav-items.ts` (array `NavItem[]` con `labelKey`, `href`, `icon`)
- Layout autenticado: `src/app/[language]/(app)/layout.tsx` (usa `withPageRequiredAuth`)

---

## 1. Flujo de usuario — Conectar Google Analytics

### Camino feliz

```
1. Usuario llega a /ad-accounts
2. Ve la tarjeta "Google Analytics" con chip "Desconectado" y botón "Conectar"
3. Hace click en "Conectar"
   → El botón muestra spinner + "Conectando..." de forma inmediata (antes del redirect)
   → window.location.href = `${NEXT_PUBLIC_BACKEND_URL}/google/auth`
   → El browser navega a Google (pantalla de permisos OAuth)
4. Usuario acepta los permisos
   → Backend intercambia el code por tokens
   → Backend redirige al frontend: /ad-accounts?google_connected=true
5. La página carga con ?google_connected=true
   → La tarjeta GA muestra chip verde "Conectado" y botón "Desconectar"
   → No hay toast ni modal — el chip es suficiente feedback
```

### Casos de error

| Situación | Query param devuelto | Lo que ve el usuario |
|---|---|---|
| Usuario cancela en pantalla de Google | `?google_error=access_denied` | Chip gris "Desconectado" + texto de error debajo de la descripción |
| Fallo al intercambiar code por token | `?google_error=exchange_failed` | Igual que arriba |
| State CSRF inválido | `?google_error=invalid_state` | Igual que arriba |
| Feature flag desactivado (`NEXT_PUBLIC_IS_GOOGLE_ANALYTICS_AUTH_ENABLED=false`) | — | El botón "Conectar" no se muestra o está deshabilitado |

### Flujo de desconexión

```
1. Usuario hace click en "Desconectar"
   → Confirmación: window.confirm("¿Desconectar Google Analytics?") — igual que el patrón toggle existente
   → Si confirma: toggleConnection("googleAnalytics") (mismo patrón que el resto de plataformas)
   → El chip vuelve a gris "Desconectado", el botón vuelve a "Conectar"
```

Nota: La desconexión real (llamada DELETE /google/auth/revoke) se implementa si el backend la expone. Hasta entonces, `toggleConnection` es suficiente para el estado visual.

---

## 2. Estados de la tarjeta en `/ad-accounts`

La tarjeta sigue exactamente el mismo JSX que las otras plataformas en `page-content.tsx`. Los estados son:

| Estado | Chip header | Texto del botón | Variante/color del botón | Deshabilitado |
|---|---|---|---|---|
| Desconectado | "Desconectado" (gris, `color="default"`) | "Conectar" | `contained` / `primary` | No |
| Conectando (loading) | "Desconectado" (gris) | "Conectando..." + spinner | `contained` / `primary` | Sí |
| Conectado | "Conectado" (verde, `color="success"`) | "Desconectar" | `outlined` / `error` | No |
| Error | "Desconectado" (gris) | "Conectar" | `contained` / `primary` | No |

El mensaje de error se muestra como `Typography variant="caption" color="error"` debajo de la descripción, solo cuando `googleError` tiene valor.

### Wireframe de tarjeta — estado desconectado con error

```
┌─────────────────────────────────────────────────┐
│  [GA] Google Analytics          [Desconectado]  │
│                                                  │
│  Métricas de tráfico web y conversiones GA4     │
│  Error al conectar Google Analytics.             │  ← caption, color="error"
│  Intenta de nuevo.                               │
│                                                  │
│  [           Conectar            ]               │  ← contained primary, fullWidth
└─────────────────────────────────────────────────┘
```

### Wireframe de tarjeta — estado conectado

```
┌─────────────────────────────────────────────────┐
│  [GA] Google Analytics            [Conectado ✓] │  ← chip color="success"
│                                                  │
│  Métricas de tráfico web y conversiones GA4     │
│                                                  │
│  [          Desconectar           ]              │  ← outlined error, fullWidth
└─────────────────────────────────────────────────┘
```

**Avatar:** `bgcolor: "#E37400"` (naranja GA4), letras "GA" en blanco, `fontWeight: 700`, tamaño `40x40`.

---

## 3. Sidebar — entrada de navegación para `/analytics`

El archivo `sidebar-nav-items.ts` define un array `NavItem[]` con `labelKey`, `href` e `icon` (como `ElementType`, no JSX). La nueva entrada debe seguir exactamente este patrón:

```typescript
// Agregar en sidebar-nav-items.ts
import ShowChartIcon from "@mui/icons-material/ShowChart";

{
  labelKey: "sidebar:navigation.analytics",
  href: "/analytics",
  icon: ShowChartIcon,
}
```

La clave de traducción `sidebar:navigation.analytics` debe agregarse en los archivos de i18n correspondientes con el valor `"Google Analytics"`.

Posición sugerida: después de `/dashboard` y antes de `/posts`, ya que es una vista de métricas.

---

## 4. Diseño de la página `/analytics`

### Jerarquía visual completa

```
/analytics
├── Encabezado
│   ├── h4: "Google Analytics"
│   └── body1 secondary: "Métricas de tráfico web"
│
├── Barra de filtros (mismo patrón visual que /dashboard si existe, o inputs simples)
│   ├── Select: Cliente         → query param `client`
│   ├── Date picker: Inicio     → query param `start`  (default: hoy - 30 días)
│   ├── Date picker: Fin        → query param `end`    (default: hoy)
│   └── Button "Aplicar"        → dispara el fetch con los params actuales
│
├── Fila 1 — Cards primarias (Grid xs=12 sm=6 md=3)
│   Sessions | Active Users | Page Views | Conversions
│
├── Fila 2 — Cards secundarias (Grid xs=12 sm=6 md=3)
│   New Users | Bounce Rate | Avg Session Duration | Revenue
│
└── Tabla: Fuentes de tráfico
    Fuente | Medio | Sesiones | Usuarios | Vistas | Conversiones | Ingresos
```

### Filtros y URL

Los filtros se escriben en la URL antes de hacer el fetch. Si el usuario comparte la URL, los mismos filtros se cargan al abrir.

```
/analytics?client=acme&start=2025-04-01&end=2025-04-30
```

El botón "Aplicar" actualiza la URL con `router.push` (shallow) y luego dispara el fetch. No usar `useEffect` con dependencia en los valores del formulario — solo disparar al hacer Aplicar.

### Cards de métricas — patrón de componente

Cada card sigue este patrón (igual que en Meta/TikTok si ya existe un componente `MetricCard`, reutilizarlo):

```
┌───────────────────────────────┐
│  Sessions                     │  ← Typography variant="body2" color="text.secondary"
│                               │
│  12,340                       │  ← Typography variant="h4" fontWeight={700}
│                               │
│  ↑ 8.2% vs período ant.       │  ← opcional, Typography variant="caption"
│                               │     color="success.main" si positivo
│                               │     color="error.main" si negativo
└───────────────────────────────┘
```

Card: `variant="outlined"`, fondo blanco. Igual para primarias y secundarias — no diferenciar con color de fondo.

### Especificación exacta de las 8 cards

| Posición | Label visible | Campo API (`Metric`) | Formato de valor | Ejemplo |
|---|---|---|---|---|
| Primaria 1 | Sessions | `clicks` | `toLocaleString()` | `12,340` |
| Primaria 2 | Active Users | `reach` | `toLocaleString()` | `8,210` |
| Primaria 3 | Page Views | `impressions` | `toLocaleString()` | `45,123` |
| Primaria 4 | Conversions | `conversions` | `toLocaleString()` | `234` |
| Secundaria 1 | New Users | `engagements` | `toLocaleString()` | `3,560` |
| Secundaria 2 | Bounce Rate | `ctr` | `parseFloat(v).toFixed(1) + '%'` | `42.3%` |
| Secundaria 3 | Avg. Session Duration | `cost_per_result` | `Math.floor(s/60) + 'm ' + (s%60) + 's'` | `2m 34s` |
| Secundaria 4 | Revenue | `spend` | `'$' + Number(v).toLocaleString('en-US', {minimumFractionDigits:2})` | `$1,245.00` |

Bounce Rate y Avg. Session Duration deben tener la unidad visible en el label de la card (no solo en el valor). Sugerencia: agregar la unidad entre paréntesis en el label, ej. `"Bounce Rate (%)"` y `"Avg. Session Duration (m)"`.

### Tabla de fuentes de tráfico

```
┌──────────────┬──────────┬──────────┬──────────┬────────┬──────────┬──────────┐
│ Fuente       │ Medio    │ Sesiones │ Usuarios │ Vistas │ Conv.    │ Ingresos │
├──────────────┼──────────┼──────────┼──────────┼────────┼──────────┼──────────┤
│ google       │ organic  │    4,230 │    3,120 │ 12,450 │       87 │  $345.00 │
│ (direct)     │ (none)   │    2,100 │    1,890 │  7,234 │       45 │  $123.00 │
│ facebook     │ social   │    1,456 │    1,200 │  3,890 │       23 │   $56.00 │
└──────────────┴──────────┴──────────┴──────────┴────────┴──────────┴──────────┘
```

Reglas de la tabla:
- Columna "Fuente" → campo `campaign` del modelo `Metric`
- Columna "Medio" → campo `adset` del modelo `Metric`
- Ordenada por Sesiones (`clicks`) descendente por defecto
- Columnas numéricas alineadas a la derecha (`align="right"` en `TableCell`)
- `(direct)` y `(none)` se muestran tal cual los devuelve la API, con paréntesis
- Paginación si hay más de 20 filas — usar `TablePagination` de MUI con `rowsPerPage={20}`
- Si la tabla está vacía, mostrar una fila con mensaje centrado: "No hay datos de fuentes para el período seleccionado."

Mapeo de columnas a campos:

| Columna | Campo Metric | Formato |
|---|---|---|
| Fuente | `campaign` | texto |
| Medio | `adset` | texto |
| Sesiones | `clicks` | `toLocaleString()` |
| Usuarios | `reach` | `toLocaleString()` |
| Vistas | `impressions` | `toLocaleString()` |
| Conversiones | `conversions` | `toLocaleString()` |
| Ingresos | `spend` | `$X,XXX.XX` |

---

## 5. Estados de la página `/analytics`

Todos los estados deben tener representación visual. No mostrar pantalla en blanco en ningún caso.

### Estado 1: Loading

Mostrar skeleton cards con la misma forma que las cards reales, para evitar layout shift. El `CircularProgress` central se usa solo si el skeleton no está disponible o el tiempo estimado es menor a 300ms.

```
┌──────────────────────────────────────────────────────┐
│                                                      │
│  [Skeleton card] [Skeleton card] [Skeleton card] [Skeleton card]  │  ← fila 1
│  [Skeleton card] [Skeleton card] [Skeleton card] [Skeleton card]  │  ← fila 2
│                                                      │
│  [Skeleton tabla — 5 filas]                          │
│                                                      │
└──────────────────────────────────────────────────────┘
```

Usar `<Skeleton variant="rectangular" height={120} />` dentro de cada `Card variant="outlined"` para mantener el mismo tamaño visual.

### Estado 2: Sin cuenta GA conectada

Condición: el backend devuelve array vacío o error 401/403 específico de GA.

```
┌────────────────────────────────────────────────┐
│                                                │
│              [ShowChartIcon grande]            │
│   Conecta tu cuenta de Google Analytics       │  ← Typography variant="h6"
│   para visualizar métricas de tráfico web.    │  ← Typography variant="body2" secondary
│                                                │
│   [  Ir a Cuentas Publicitarias  ]             │  ← Button variant="contained"
│                                                │      href="/ad-accounts"
└────────────────────────────────────────────────┘
```

El ícono sugerido es `ShowChartIcon` de `@mui/icons-material` en tamaño `sx={{ fontSize: 64, color: "#E37400" }}`.

### Estado 3: Conectado sin datos en el rango

Condición: la API devuelve un array vacío o todos los valores en 0 para el rango seleccionado.

```
┌────────────────────────────────────────────────────────┐
│  [Cards con valor "0" o "0%" o "$0.00" o "0m 0s"]     │  ← NO ocultar la estructura
│                                                        │
│  ┌──────────────────────────────────────────────────┐  │
│  │  No hay datos para el período seleccionado.      │  │  ← debajo de la tabla vacía
│  │  Prueba con un rango de fechas diferente.        │  │  ← body2, color="text.secondary"
│  └──────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────┘
```

Las cards deben seguir mostrándose con valor 0 formateado. El mensaje va debajo de la tabla.

### Estado 4: Error de API

Condición: la llamada al backend falla (error de red, 5xx).

```
┌────────────────────────────────────────────────┐
│                                                │
│   ⚠  No se pudieron cargar las métricas       │  ← Typography color="error"
│   Verifica tu conexión o revisa el token.      │  ← body2, color="text.secondary"
│                                                │
│   [  Reintentar  ]                             │  ← Button variant="outlined"
│                                                │      onClick vuelve a disparar el fetch
└────────────────────────────────────────────────┘
```

El botón "Reintentar" llama a la misma función de fetch que se usa en el montaje inicial.

---

## 6. Comportamiento de los filtros

| Filtro | Componente MUI | Default | URL param | Comportamiento |
|---|---|---|---|---|
| Cliente | `Select` o `TextField` con opciones | Primer cliente disponible | `client` | Actualiza URL al cambiar + no dispara fetch automático |
| Fecha inicio | `TextField type="date"` | Hoy - 30 días | `start` | Actualiza URL al cambiar |
| Fecha fin | `TextField type="date"` | Hoy | `end` | Actualiza URL al cambiar |
| Botón Aplicar | `Button variant="contained"` | — | — | Dispara el fetch con los params actuales de la URL |

La URL se actualiza con `router.push(pathname + '?' + newParams.toString())` antes del fetch. Si el usuario navega hacia atrás, los filtros anteriores se restauran.

El patrón de filtros debe ser idéntico al que ya usan las otras vistas. Si en `/dashboard` u otra vista existe un componente de barra de filtros, reutilizarlo.

---

## 7. Checklist de revisión UI — Frontend debe verificar antes de marcar como listo

### Tarjeta GA en `/ad-accounts`

- [ ] El avatar tiene `bgcolor: "#E37400"` con letras "GA" en blanco y `fontWeight: 700`
- [ ] El chip cambia a `color="success"` cuando `?google_connected=true` está en la URL
- [ ] El chip permanece `color="default"` cuando hay error o está desconectado
- [ ] El mensaje de error (caption, color="error") aparece debajo de la descripción cuando `?google_error=` tiene valor
- [ ] El texto del error es "Error al conectar Google Analytics. Intenta de nuevo." — no exponer el código técnico del error
- [ ] El botón muestra `CircularProgress size={16}` + "Conectando..." inmediatamente al hacer click
- [ ] El botón de conectar no aparece (o está `disabled`) si `NEXT_PUBLIC_IS_GOOGLE_ANALYTICS_AUTH_ENABLED !== "true"`
- [ ] El botón "Desconectar" usa `variant="outlined"` y `color="error"`, igual que las otras plataformas

### Sidebar

- [ ] La entrada `/analytics` aparece en el sidebar con `icon: ShowChartIcon`
- [ ] La clave de traducción `sidebar:navigation.analytics` está en los archivos i18n
- [ ] El link activo se resalta igual que el resto de los ítems del sidebar

### Página `/analytics`

- [ ] La página requiere auth (`withPageRequiredAuth`)
- [ ] Los filtros (client, start, end) se reflejan en la URL como query params
- [ ] El botón "Aplicar" es el único trigger del fetch — no hay fetch automático al cambiar un input
- [ ] Las 8 cards de métricas muestran los valores con el formato correcto:
  - [ ] Números enteros con separador de miles (`,`)
  - [ ] Bounce Rate: `XX.X%`
  - [ ] Avg. Session Duration: `Xm XXs`
  - [ ] Revenue: `$X,XXX.XX`
- [ ] El label de Bounce Rate incluye la unidad visible (ej. "Bounce Rate (%)")
- [ ] El label de Avg. Session Duration incluye la unidad visible (ej. "Avg. Session Duration (m)")
- [ ] Estado loading: skeleton cards con la misma forma que las cards reales
- [ ] Estado sin cuenta: ícono + texto + botón que lleva a `/ad-accounts`
- [ ] Estado sin datos: cards con valor 0 visibles + mensaje debajo de la tabla
- [ ] Estado error: mensaje + botón "Reintentar" funcional
- [ ] La tabla de fuentes está ordenada por Sesiones descendente por defecto
- [ ] Las columnas numéricas de la tabla están alineadas a la derecha
- [ ] La tabla usa `TablePagination` si hay más de 20 filas
- [ ] La tabla muestra un mensaje útil si está vacía (no una tabla en blanco)
- [ ] El diseño es visualmente consistente con `/dashboard` y `/ad-accounts` (mismo `Container maxWidth`, mismo espaciado, mismas variantes de typography)
