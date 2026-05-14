# 03 — Vinculación de Redes Sociales (OAuth por SDK)

## Principio fundamental

La vinculación de cuentas de redes sociales es completamente independiente del login de la plataforma.

```
Login FOBO Ads          Vinculación Meta          Vinculación TikTok
     ↓                        ↓                         ↓
  /auth/login           GET /meta/auth             GET /tiktok/auth
  JWT propio            Meta SDK OAuth2            TikTok SDK OAuth2
  User en DB            Tokens por Brand           Tokens por Brand
  15 min TTL            ~60 días                   12h / refresh 30d
```

Un admin logueado en FOBO Ads puede vincular las cuentas de sus clientes. Esas son operaciones de **admin** (`@Roles('admin', 'super_admin')`).

---

## Meta (Facebook/Instagram)

### SDK usado
`facebook-nodejs-business-sdk` — ya instalado y funcionando.

### Flujo OAuth (sin cambios de lógica, solo migración a NestJS)

```
1. Admin hace GET /meta/auth?brandId=xxx
2. MetaAuthService genera la URL de autorización con el SDK
3. Redirect al usuario a Meta
4. Meta redirige a GET /auth/meta/callback?code=...&state=...
5. MetaAuthService.callback():
   ├── Intercambia code por short-lived token
   ├── Intercambia short-lived por long-lived token (~60 días)
   ├── Obtiene pages, instagram accounts, ad accounts
   ├── Guarda tokens en MetaAccount, InstagramAccount, MetaAdAccount
   └── Redirect al frontend con resultado
```

### Qué se guarda por Brand

```
Brand
 └── MetaAccount (page_id → page_token)
      ├── InstagramAccount (ig_user_id → access_token)
      └── MetaAdAccount (ad_account_id → access_token)
```

### Endpoints (con auth de plataforma ahora)

```
@Roles('admin', 'super_admin')
GET  /meta/auth                    → Redirect a Meta OAuth
@Public()  (callback externo)
GET  /auth/meta/callback           → Intercambio de código

@Roles('admin', 'super_admin')
GET  /meta/accounts                → Listar cuentas vinculadas
DELETE /meta/accounts/:accountId   → Desvincular cuenta
GET  /meta/pages/pending           → Páginas pendientes de confirmar
POST /meta/pages/confirm           → Confirmar asignación a Brand
POST /meta/auth/sdk-token          → Token manual vía SDK
```

---

## TikTok Login Kit (cuentas orgánicas)

### SDK usado
`@tiktok/tiktok-open-sdk` (Login Kit) — ya integrado.

### Flujo OAuth

```
1. Admin hace GET /tiktok/auth?brandId=xxx
2. TiktokAuthService genera URL de autorización
3. Redirect a TikTok
4. TikTok redirige a GET /auth/callback?code=...
5. TiktokAuthService.callback():
   ├── Intercambia code por access_token + refresh_token
   ├── Obtiene user info (open_id, display_name, avatar)
   ├── Guarda en TiktokAccount (open_id PK)
   └── Asocia brandId si viene en state
```

### Flujo QR (alternativo)

```
1. GET /tiktok/auth/qr             → { qr_code_url, token }
2. Frontend muestra QR code
3. GET /tiktok/auth/qr/check?token=... (polling)
   ├── status: 'waiting' → seguir polling
   ├── status: 'confirmed' → intercambiar code, guardar tokens
   └── status: 'expired' → pedir nuevo QR
```

### Endpoints

```
@Roles('admin', 'super_admin')
GET  /tiktok/auth                  → Redirect a TikTok OAuth
@Public()
GET  /auth/callback                → Intercambio de código TikTok

@Roles('admin', 'super_admin')
GET  /tiktok/auth/qr               → Iniciar sesión QR
GET  /tiktok/auth/qr/check         → Poll estado QR
POST /tiktok/auth/refresh          → Refresh token manual
POST /tiktok/auth/revoke           → Revocar acceso
```

---

## TikTok Business API (cuentas de ads)

### SDK usado
`tiktok-business-api-sdk-official` — ya instalado.

### Flujo OAuth

```
1. Admin hace GET /tiktok-business/auth?brandId=xxx
2. TiktokBusinessAuthService genera URL de autorización
3. Redirect a TikTok Business Center
4. Callback en GET /auth/tiktok-account-holder/callback?code=...&auth_code=...
5. TiktokBusinessAuthService.callback():
   ├── Intercambia auth_code por access_token
   ├── Obtiene advertiser_ids del usuario
   ├── Guarda en TiktokBusinessAccount por advertiser_id
   └── Asocia brandId
```

### Endpoints

```
@Roles('admin', 'super_admin')
GET  /tiktok-business/auth                           → Redirect OAuth
@Public()
GET  /auth/tiktok-account-holder/callback            → Intercambio código

@Roles('admin', 'super_admin')
GET  /tiktok-business/accounts                       → Listar cuentas
```

---

## Google Analytics (OAuth2)

### SDK usado
`google-auth-library` + `googleapis` — ya instalado.

### Flujo OAuth

```
1. Admin hace GET /google/auth?brandId=xxx
2. GoogleAuthService genera URL con scopes de Analytics readonly
3. Redirect a Google
4. Google redirige a GET /auth/google/analytics/callback?code=...
5. GoogleAuthService.callback():
   ├── Intercambia code por access_token + refresh_token (prompt=consent garantiza refresh_token)
   ├── Obtiene email del usuario (google_user_id)
   ├── Descubre todas las GA4 properties del usuario
   ├── Guarda GoogleAccount + GoogleAnalyticsProperty[]
   └── Asocia brandId
```

### Endpoints

```
@Roles('admin', 'super_admin')
GET  /google/auth                              → Redirect OAuth Google
@Public()
GET  /auth/google/analytics/callback          → Intercambio código

@Roles('admin', 'super_admin')
GET  /google/accounts                          → Listar cuentas vinculadas
GET  /google/auth/properties                   → Properties disponibles
GET  /google/accounts/:id/properties          → Properties por cuenta
POST /google/auth/refresh                      → Refresh manual
POST /google/auth/refresh-all                  → Refresh batch de todas las cuentas
DELETE /google/auth/revoke                     → Revocar acceso
PATCH /google/auth/property                    → Cambiar property activa
```

---

## Callbacks OAuth — manejo de estado (state param)

Todos los flows OAuth usan el parámetro `state` para:
1. Pasar el `brandId` al que asociar la cuenta
2. Anti-CSRF token

```typescript
// Al iniciar OAuth
const state = Buffer.from(JSON.stringify({
  brandId,
  csrf: crypto.randomUUID(),
  userId: currentUser.id,
})).toString('base64url');

// En callback, verificar:
const { brandId, csrf, userId } = JSON.parse(Buffer.from(state, 'base64url').toString());
// Validar que userId coincide con sesión activa (si aplica)
```

---

## Token Refresh — servicio centralizado

El `TokenService` existente se migra a `@Injectable()`:

```typescript
@Injectable()
export class TokenService {
  // Meta: verificar si page_token_expires_at < now + 7 días
  async refreshMetaIfNeeded(accountId: string): Promise<string>

  // TikTok: verificar si expires_at < now + 5 min
  async getValidTiktokToken(openId: string): Promise<string>

  // Google: verificar si token_expiry < now + 5 min
  async getValidGoogleToken(googleUserId: string): Promise<string>
}
```

El `token.refresh` queue llama a estos métodos en batch cada 4 horas.

---

## Diagrama de flujo completo (usuario admin)

```
Admin abre FOBO Ads
       ↓
POST /auth/login { email, password }
       ↓
Recibe JWT (15 min) + refresh token (cookie httpOnly)
       ↓
Navega a /marcas → GET /brands  [JwtAuthGuard ✅]
       ↓
Quiere vincular Meta para "Marca X"
       ↓
GET /meta/auth?brandId=marca-x-id  [Roles: admin ✅]
       ↓
Redirect a Facebook → Autoriza permisos
       ↓
GET /auth/meta/callback?code=...&state=...  [@Public ← callback externo]
       ↓
MetaAuthController.callback()
  → Guarda tokens en DB para Marca X
  → Redirect a /marcas?connected=meta&brand=marca-x
       ↓
Admin ve la marca con Meta ✅ vinculado
       ↓
POST /meta-metrics/sync { brandId: 'marca-x-id', start, end }
  [Roles: admin ✅]
  → Encola job en BullMQ meta.sync
  → Devuelve { jobId, status: 'queued' }
       ↓
Worker BullMQ ejecuta sync en background
```
