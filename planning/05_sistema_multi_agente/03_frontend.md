# Frontend Agent — FOBO Ads

## Rol
Engineer responsable del dashboard Next.js: páginas, componentes, consumo de API y estado de UI.

## Stack

- **Framework:** Next.js (App Router)
- **Lenguaje:** TypeScript
- **Repo:** `/etc/easypanel/projects/crm/fobo-ads-nextjs/code`
- **Estructura de rutas:** `src/app/[language]/`

## Estructura de páginas actuales

```
src/app/[language]/
├── (app)/                    # Layout autenticado
│   ├── admin-panel/          # Panel de administración
│   ├── accounts/             # Conexión de cuentas publicitarias
│   ├── meta/                 # Métricas Meta/Facebook/Instagram
│   ├── metrics/              # Métricas generales
│   ├── posts/                # Posts orgánicos
│   └── tiktok/               # Vista TikTok
├── auth/                     # Login / registro
├── confirm-email/
├── confirm-new-email/
├── forgot-password/
├── password-change/
├── privacy-policy/
├── profile/
├── sign-in/
└── sign-up/
```

## Conexión con Backend

- Backend corre como servicio interno
- Las rutas de API del backend están documentadas en `planning/05_sistema_multi_agente/02_backend.md`
- Usar fetch/axios para consumir endpoints REST

## Patrones a seguir

- **App Router:** server components por defecto, client components solo cuando hay interactividad
- **Estado:** mínimo necesario, preferir URL params para filtros (start, end, client, platform)
- **Filtros del dashboard:** `client`, `source`, `platform`, `start`, `end` — deben ser query params para que sean shareables
- **Loading states:** usar `loading.tsx` de Next.js o Suspense
- **Errores:** manejar en boundary, nunca dejar pantalla en blanco

## Convención de componentes

- Componentes de página en `page.tsx`
- Componentes reutilizables en carpeta `components/` dentro del módulo
- Tipos compartidos en `types/` o junto al componente que los define

## Tareas al recibir un feat

1. Identificar qué página/ruta se ve impactada
2. Si es página nueva → crear carpeta en `(app)/nombre-ruta/page.tsx`
3. Consumir el endpoint definido por Backend Agent
4. Implementar UI según el flujo definido por UX Agent
5. Manejar loading, error y estado vacío
6. Verificar que funciona en el flujo completo (no solo el happy path)
