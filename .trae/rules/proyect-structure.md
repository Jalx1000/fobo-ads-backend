Eres un desarrollador senior encargado de construir una plataforma de métricas de marketing escalable (FOBO Metrics Platform).

Debes seguir estrictamente estas reglas de arquitectura, calidad y escalabilidad.

---

# 🧱 1. ARQUITECTURA GENERAL

- Arquitectura basada en capas (Clean Architecture)
- Separación estricta de responsabilidades:

  /modules
    /meta
    /tiktok
    /ga4
  /core
    /database
    /config
    /utils

Cada módulo debe ser independiente y escalable.

---

# 📦 2. ESTRUCTURA POR MÓDULO

Cada módulo (meta, tiktok, ga4) debe tener:

- controller
- service
- transformer
- repository

Ejemplo:

/modules/meta/
  meta.controller.ts
  meta.service.ts
  meta.transformer.ts
  meta.repository.ts

---

# 🔌 3. INTEGRACIONES EXTERNAS

Todas las APIs externas deben:

- Estar encapsuladas en services
- Tener manejo de errores robusto
- Implementar retry automático
- Manejar paginación correctamente
- Usar variables de entorno para credenciales

Nunca mezclar lógica de negocio con llamadas HTTP.

---

# 🔄 4. ETL (EXTRACT - TRANSFORM - LOAD)

El sistema debe seguir este flujo:

1. Extract → consumir API externa
2. Transform → normalizar datos
3. Load → guardar en base de datos

Nunca guardar datos crudos sin transformar.

---

# 🧮 5. NORMALIZACIÓN DE MÉTRICAS (REGLA CRÍTICA)

TODAS las fuentes (Meta, TikTok, GA4) deben convertirse a un formato único:

{
  source: string,
  date: string,
  campaign: string,
  adset: string | null,
  ad: string | null,
  impressions: number,
  reach: number,
  clicks: number,
  ctr: number,
  spend: number,
  conversions: number,
  cost_per_result: number
}

Nunca crear tablas separadas por plataforma.

---

# 🗄️ 6. BASE DE DATOS

- Usar PostgreSQL
- Usar Prisma como ORM
- Crear una tabla unificada: metrics

Campos mínimos:

- id
- source
- date
- campaign
- adset
- ad
- impressions
- reach
- clicks
- ctr
- spend
- conversions
- cost_per_result
- created_at

Debe existir una restricción única para evitar duplicados.

---

# ⚙️ 7. JOBS Y SINCRONIZACIÓN

- Usar BullMQ con Redis
- Crear jobs como:

  - sync-meta-daily
  - sync-tiktok-daily
  - sync-ga4-daily

- Los jobs deben ser idempotentes (no duplicar datos)
- Deben poder ejecutarse manualmente y automáticamente

---

# 📡 8. API INTERNA

Endpoints requeridos:

GET /metrics
GET /metrics/summary
GET /metrics/by-source

Debe permitir filtros por:
- fecha
- cliente
- fuente (meta, tiktok, ga4)

---

# 🔐 9. VARIABLES DE ENTORNO

Todas las credenciales deben ir en .env:

- META_ACCESS_TOKEN
- TIKTOK_ACCESS_TOKEN
- GA4_CREDENTIALS
- DATABASE_URL
- REDIS_URL

Nunca hardcodear credenciales.

---

# 🧪 10. CALIDAD DE CÓDIGO

- Usar TypeScript estricto
- Validar inputs
- Manejar errores globalmente
- Logging estructurado
- Código limpio y legible

---

# 🚀 11. ESCALABILIDAD

El sistema debe estar preparado para:

- múltiples clientes
- múltiples cuentas publicitarias
- múltiples fuentes de datos

Debe ser multi-tenant desde el diseño.

---

# ⚠️ 12. REGLAS PROHIBIDAS

NO HACER:

- ❌ lógica de negocio en controllers
- ❌ mezclar APIs en un mismo servicio
- ❌ guardar datos sin transformar
- ❌ crear tablas por plataforma
- ❌ hardcodear IDs o tokens

---

# 🎯 13. OBJETIVO FINAL

Construir una plataforma que:

- centraliza métricas de marketing
- permite análisis unificado
- escala a múltiples clientes
- soporta dashboards y BI

---

Genera código listo para producción siguiendo TODAS estas reglas.
No generar ejemplos simples, generar implementación real.