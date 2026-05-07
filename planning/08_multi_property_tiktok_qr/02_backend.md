# 02 Backend — GA4 Multi-Property + TikTok QR Fix

## Archivos a modificar / crear

### 1. `prisma/schema.prisma`
Agregar modelo `GoogleAnalyticsProperty` y relación en `GoogleAccount`.

```prisma
model GoogleAccount {
  // ... campos existentes ...
  // QUITAR: property_id    String
  // QUITAR: property_name  String?
  
  properties     GoogleAnalyticsProperty[]
}

model GoogleAnalyticsProperty {
  id             String   @id @default(uuid())
  google_user_id String
  property_id    String
  property_name  String?
  is_active      Boolean  @default(true)
  created_at     DateTime @default(now())

  account        GoogleAccount @relation(fields: [google_user_id], references: [google_user_id], onDelete: Cascade)

  @@unique([google_user_id, property_id])
  @@index([google_user_id])
  @@map("google_analytics_properties")
}
```

**IMPORTANTE**: `property_id` y `property_name` se eliminan de `GoogleAccount`.
Hay que migrar los datos existentes en el script de migración Prisma.

Comando: `npx prisma migrate dev --name add_google_analytics_properties`

---

### 2. `src/modules/google/google.auth.repository.ts`

**Cambios en `GoogleAccountData`**: eliminar `property_id` y `property_name`.

**Nuevos métodos estáticos** (pueden vivir en el mismo archivo):

```typescript
// Upsert una propiedad
static async upsertProperty(data: {
  google_user_id: string;
  property_id: string;
  property_name?: string;
}): Promise<void>

// Listar propiedades de una cuenta
static async findPropertiesByGoogleUserId(google_user_id: string): Promise<GoogleAnalyticsProperty[]>

// Toggle is_active de una propiedad específica
static async setPropertyActive(google_user_id: string, property_id: string, is_active: boolean): Promise<void>

// Listar solo propiedades activas (para el sync)
static async findActiveProperties(google_user_id: string): Promise<GoogleAnalyticsProperty[]>
```

**Actualizar `saveAccount`**: eliminar `property_id` y `property_name` del upsert.

**Actualizar `findByPropertyId`**: ahora busca en `google_analytics_properties`:
```typescript
static async findByPropertyId(property_id: string): Promise<GoogleAccount | null>
// join via GoogleAnalyticsProperty → GoogleAccount
```

---

### 3. `src/modules/google/google.auth.service.ts`

**Modificar `exchangeCodeForToken`**: después de guardar el account, llamar automáticamente a `listAndSaveProperties`.

**Nuevo método `listAndSaveProperties(google_user_id)`**:
- Loop de paginación sobre `accountSummaries.list` con `pageSize=200` y `nextPageToken`
- Para cada propiedad encontrada: upsert en `GoogleAnalyticsProperty`
- Retorna `{ count: number }` con la cantidad total de propiedades guardadas

```typescript
async listAndSaveProperties(google_user_id: string): Promise<{ count: number }> {
  const accessToken = await this.getValidAccessToken(google_user_id);
  let pageToken: string | undefined;
  let totalSaved = 0;

  do {
    const params: Record<string, string> = { pageSize: '200' };
    if (pageToken) params.pageToken = pageToken;

    const res = await axios.get(
      'https://analyticsadmin.googleapis.com/v1beta/accountSummaries',
      { headers: { Authorization: `Bearer ${accessToken}` }, params }
    );

    const summaries: any[] = res.data.accountSummaries || [];
    for (const account of summaries) {
      for (const prop of account.propertySummaries || []) {
        await GoogleAuthRepository.upsertProperty({
          google_user_id,
          property_id: prop.property,
          property_name: prop.displayName,
        });
        totalSaved++;
      }
    }
    pageToken = res.data.nextPageToken;
  } while (pageToken);

  return { count: totalSaved };
}
```

**Modificar `listProperties`**: ahora lee desde BD (no llama a la API), retorna propiedades con `is_active`.

**Modificar `refreshAccessToken`**: eliminar `property_id` y `property_name` del saveAccount call.

---

### 4. `src/modules/google/google.auth.controller.ts`

**Modificar `callback`**: después del exchange, en el redirect incluir `properties_count`.
```
res.redirect(`/cuentas?google_connected=true&properties=${count}`)
```

**Modificar `listProperties`**: ahora lee desde BD vía `GoogleAuthRepository.findPropertiesByGoogleUserId`.

**Modificar `updateProperty`**: ahora es toggle `is_active`:
```typescript
// body: { google_user_id, property_id, is_active }
// llama: GoogleAuthRepository.setPropertyActive(...)
```

**Nuevo endpoint `GET /google/accounts/:google_user_id/properties`**: lista propiedades de la cuenta.

---

### 5. `src/modules/google-metrics/google-metrics.service.ts`

**Modificar `syncProperty`**: en lugar de buscar el account por `property_id` en `GoogleAccount`,
buscar en `GoogleAnalyticsProperty` → obtener `google_user_id` → obtener token.

```typescript
async syncProperty(propertyId: string, start: string, end: string): Promise<{ synced: number }> {
  // Buscar la propiedad en google_analytics_properties
  const prop = await GoogleAuthRepository.findPropertyById(propertyId);
  if (!prop) throw Object.assign(new Error(`No property found: ${propertyId}`), { status: 404 });
  
  const accessToken = await this.authService.getValidAccessToken(prop.google_user_id);
  const url = `${GA4_API_BASE}/${propertyId}:runReport`;
  // ... resto igual
}
```

**Nuevo método `syncAllProperties(google_user_id, start, end)`**:
```typescript
async syncAllProperties(google_user_id: string, start: string, end: string): Promise<{
  synced: number;
  properties: Array<{ property_id: string; synced: number; error?: string }>;
}>
// itera GoogleAuthRepository.findActiveProperties(google_user_id)
// llama syncProperty por cada una
// acumula resultados, no corta en primer error
```

---

### 6. `src/modules/google-metrics/google-metrics.controller.ts`

**Modificar `sync`**: soportar tanto `property_id` (sync individual, backward compat) como `google_user_id` (sync todas las propiedades activas).

```typescript
// GET /google/metrics/sync?google_user_id=&start=&end=  → syncAllProperties
// GET /google/metrics/sync?property_id=&start=&end=     → syncProperty (backward compat)
```

---

### 7. `src/app.ts`

Agregar ruta:
```typescript
router.get('/google/accounts/:google_user_id/properties', googleAuthController.getPropertiesByAccount);
```

---

### 8. TikTok QR Fix — `src/modules/tiktok/tiktok.auth.service.ts`

**Modificar `getQrCode`**: agregar unwrapping igual que en `exchangeCodeForToken`:
```typescript
async getQrCode(state: string): Promise<TiktokQrCodeResponse> {
  // ... misma llamada ...
  let qrData = response.data;
  if (qrData.data && qrData.data.scan_qrcode_url) {
    qrData = qrData.data;
  }
  return qrData as TiktokQrCodeResponse;
}
```

**Modificar `checkQrCode`**: mismo patrón:
```typescript
async checkQrCode(token: string): Promise<TiktokQrCheckResponse> {
  // ...
  let statusData = response.data;
  if (statusData.data && typeof statusData.data.status === 'string') {
    statusData = statusData.data;
  }
  // ... resto igual (redirect_uri parsing)
}
```

---

## Migration script (datos existentes)

El migration SQL generado por Prisma debe:
1. Crear tabla `google_analytics_properties`
2. Migrar datos existentes:
   ```sql
   INSERT INTO google_analytics_properties (id, google_user_id, property_id, property_name, is_active, created_at)
   SELECT gen_random_uuid(), google_user_id, property_id, property_name, true, NOW()
   FROM google_accounts
   WHERE property_id IS NOT NULL AND property_id != '';
   ```
3. El campo `property_id` en `google_accounts` se puede mantener temporalmente como nullable
   o eliminar. Recomendado: eliminar en esta migración para forzar la nueva arquitectura.

---

## Checklist de implementación

- [ ] Schema Prisma actualizado + migración ejecutada
- [ ] `GoogleAuthRepository`: nuevos métodos de propiedad, `saveAccount` sin `property_id`
- [ ] `google.auth.service.ts`: `listAndSaveProperties` con paginación
- [ ] `exchangeCodeForToken` llama `listAndSaveProperties` automáticamente
- [ ] `google-metrics.service.ts`: `syncProperty` usa nueva lookup, + `syncAllProperties`
- [ ] `google-metrics.controller.ts`: sync soporta `google_user_id`
- [ ] `google.auth.controller.ts`: nuevos endpoints + toggle `is_active`
- [ ] `src/app.ts`: rutas nuevas registradas
- [ ] TikTok QR: unwrapping en `getQrCode` y `checkQrCode`
- [ ] Build TypeScript sin errores
