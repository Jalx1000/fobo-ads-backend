---
name: Frontend patterns — FOBO Ads Next.js
description: Concrete UI patterns confirmed from reading actual code in the Next.js frontend repo
type: project
---

Confirmed patterns from `/etc/easypanel/projects/crm/fobo-ads-nextjs/code`:

**Auth:** All page-content components export with `withPageRequiredAuth` HOC. Pages are split into `page.tsx` (server, resolves params/searchParams) and `page-content.tsx` (client, has the logic).

**Sidebar nav:** Defined in `src/components/sidebar/sidebar-nav-items.ts` as a typed array `NavItem[]` with `{ labelKey, href, icon }`. Icons are `ElementType` references (not JSX). Translation keys use the `sidebar:navigation.*` namespace.

**Ad-accounts card pattern:** `Card variant="outlined"` with `CardHeader` (Avatar + Chip action), `CardContent` (Typography body2 + optional error caption), `CardActions` (Button fullWidth). Connected state uses `color="success"` chip; error state appends `Typography variant="caption" color="error"` below the description.

**Loading state in ad-accounts:** Uses `CircularProgress size={16}` as `startIcon` in Button, button is `disabled`, text changes to "Conectando...".

**Feature flags:** Read via `process.env.NEXT_PUBLIC_IS_*_AUTH_ENABLED === "true"`. TikTok pattern is the reference.

**Filters:** Applied via "Aplicar" button that pushes URL params, not reactive. URL params are the source of truth for shareability.

**Dashboard cards:** `Card variant="outlined"` with `CardContent`, label as `Typography variant="body2" color="text.secondary"`, value as `Typography variant="h4" fontWeight={700}`.

**Currently existing routes:** `/dashboard`, `/posts`, `/ad-accounts`. No `/analytics`, `/tiktok`, or `/meta` routes exist yet in `(app)/`.

**How to apply:** Match these exact component choices, prop variants, and typography scales when specifying UI for new pages. Do not propose patterns that differ from these (e.g., do not use `variant="elevation"` cards when `variant="outlined"` is the standard).
