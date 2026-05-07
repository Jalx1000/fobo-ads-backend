# Backend Agent — Google Analytics 4

## Contexto

Implementar el módulo `src/modules/google/` completo: OAuth 2.0 para conectar cuentas GA4 y ETL para sincronizar métricas hacia la tabla `Metric` existente. Seguir exactamente el patrón de `src/modules/tiktok/tiktok.auth.*`.

**Referencia principal:** `src/modules/tiktok/tiktok.auth.controller.ts`, `tiktok.auth.service.ts`, `tiktok.auth.repository.ts`

---

## Fase 1 — Prisma Schema

**Dependencias:** ninguna  
**Archivos:** `prisma/schema.prisma`

### Tarea 1.1 — Agregar modelo `GoogleAccount`

Añadir al final de `prisma/schema.prisma`, antes del cierre del archivo:

```prisma
model GoogleAccount {
  id             String   @id @default(uuid())
  client         String
  email          String?
  google_user_id String   @unique
  access_token   String   @db.Text
  refresh_token  String   @db.Text
  token_expiry   DateTime
  property_id    String
  property_name  String?
  scope          String
  created_at     DateTime @default(now())
  updated_at     DateTime @updatedAt

  @@index([client])
  @@map("google_accounts")
}
```

**Notas:**
- `google_user_id` es el `sub` del token de userinfo de Google (string único por usuario).
- `token_expiry` es la fecha absoluta de expiración del `access_token`.
- `property_id` es obligatorio — se obtiene del userinfo o se pide al usuario post-conexión. Inicialmente puede guardarse como string vacío y actualizarse después.
- `client` es obligatorio desde el inicio (a diferencia de TikTok donde era nullable por retrocompatibilidad).

### Tarea 1.2 — Ejecutar migración

```bash
npx prisma migrate dev --name add_google_account
npx prisma generate
```

---

## Fase 2 — Backend: OAuth Flow

**Dependencias:** Fase 1  
**Archivos nuevos:**
- `src/modules/google/google.auth.repository.ts`
- `src/modules/google/google.auth.service.ts`
- `src/modules/google/google.auth.controller.ts`

**Archivos modificados:**
- `src/core/config/env.config.ts`
- `src/app.ts`

---

### Tarea 2.1 — Variables de entorno

En `src/core/config/env.config.ts`, agregar al `envSchema`:

```typescript
GOOGLE_CLIENT_ID: z.string().optional(),
GOOGLE_CLIENT_SECRET: z.string().optional(),
GOOGLE_REDIRECT_URI: z.string().optional(),
```

---

### Tarea 2.2 — `google.auth.repository.ts`

Crear `src/modules/google/google.auth.repository.ts`:

```typescript
import { prisma } from '../../core/database/prisma.service';

export interface GoogleAccountData {
  google_user_id: string;
  client: string;
  email?: string;
  access_token: string;
  refresh_token: string;
  token_expiry: Date;
  property_id: string;
  property_name?: string;
  scope: string;
}

export class GoogleAuthRepository {
  static async saveAccount(data: GoogleAccountData) {
    return prisma.googleAccount.upsert({
      where: { google_user_id: data.google_user_id },
      create: data,
      update: {
        access_token: data.access_token,
        refresh_token: data.refresh_token,
        token_expiry: data.token_expiry,
        scope: data.scope,
        email: data.email,
        property_id: data.property_id,
        property_name: data.property_name,
        ...(data.client && { client: data.client }),
      },
    });
  }

  static async findByGoogleUserId(google_user_id: string) {
    return prisma.googleAccount.findUnique({ where: { google_user_id } });
  }

  static async findByClient(client: string) {
    return prisma.googleAccount.findMany({ where: { client } });
  }

  static async findAll() {
    return prisma.googleAccount.findMany({
      orderBy: { created_at: 'desc' },
    });
  }

  static async deleteByGoogleUserId(google_user_id: string) {
    return prisma.googleAccount.delete({ where: { google_user_id } });
  }
}
```

---

### Tarea 2.3 — `google.auth.service.ts`

Crear `src/modules/google/google.auth.service.ts`:

```typescript
import axios from 'axios';
import { config } from '../../core/config/env.config';
import { logger } from '../../core/utils/logger';
import { GoogleAuthRepository } from './google.auth.repository';

const AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL     = 'https://oauth2.googleapis.com/token';
const REVOKE_URL    = 'https://oauth2.googleapis.com/revoke';
const USERINFO_URL  = 'https://www.googleapis.com/oauth2/v2/userinfo';

// Scopes requeridos para GA4 Data API
const SCOPES = [
  'https://www.googleapis.com/auth/analytics.readonly',
  'openid',
  'email',
  'profile',
].join(' ');

// Refresh proactivo si quedan menos de 5 minutos
const REFRESH_SKEW_MS = 5 * 60 * 1000;

export interface GoogleTokenResponse {
  access_token: string;
  expires_in: number;        // segundos
  refresh_token?: string;    // solo presente en el primer intercambio (prompt=consent)
  scope: string;
  token_type: string;
}

export interface GoogleUserInfo {
  sub: string;               // google_user_id
  email?: string;
  name?: string;
  picture?: string;
}

export class GoogleAuthService {
  private assertCredentials(): void {
    if (!config.GOOGLE_CLIENT_ID || !config.GOOGLE_CLIENT_SECRET || !config.GOOGLE_REDIRECT_URI) {
      throw new Error('Missing GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET or GOOGLE_REDIRECT_URI in environment');
    }
  }

  buildAuthorizeUrl(state: string, client?: string): string {
    this.assertCredentials();
    const params = new URLSearchParams({
      client_id: config.GOOGLE_CLIENT_ID as string,
      redirect_uri: config.GOOGLE_REDIRECT_URI as string,
      response_type: 'code',
      scope: SCOPES,
      access_type: 'offline',
      prompt: 'consent',          // Forzar para obtener refresh_token siempre
      state,
      ...(client && { login_hint: client }),
    });
    return `${AUTHORIZE_URL}?${params.toString()}`;
  }

  async exchangeCodeForToken(code: string, client?: string): Promise<GoogleUserInfo & { property_id: string }> {
    this.assertCredentials();

    const body = new URLSearchParams({
      code,
      client_id: config.GOOGLE_CLIENT_ID as string,
      client_secret: config.GOOGLE_CLIENT_SECRET as string,
      redirect_uri: config.GOOGLE_REDIRECT_URI as string,
      grant_type: 'authorization_code',
    });

    const tokenRes = await axios.post<GoogleTokenResponse>(TOKEN_URL, body.toString(), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });

    const tokens = tokenRes.data;
    if (!tokens.access_token) {
      throw new Error('Google token exchange: no access_token in response');
    }
    if (!tokens.refresh_token) {
      throw new Error('Google token exchange: no refresh_token — ensure prompt=consent was set');
    }

    const userInfo = await this.fetchUserInfo(tokens.access_token);
    const token_expiry = new Date(Date.now() + tokens.expires_in * 1000);

    await GoogleAuthRepository.saveAccount({
      google_user_id: userInfo.sub,
      client: client ?? '',
      email: userInfo.email,
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      token_expiry,
      property_id: '',          // Se actualiza después cuando el usuario elige la propiedad
      scope: tokens.scope,
    });

    logger.info(`Google account stored for google_user_id=${userInfo.sub}${client ? ` (client=${client})` : ''}`);
    return { ...userInfo, property_id: '' };
  }

  async refreshAccessToken(google_user_id: string): Promise<string> {
    this.assertCredentials();
    const account = await GoogleAuthRepository.findByGoogleUserId(google_user_id);
    if (!account) throw new Error(`No Google account stored for google_user_id=${google_user_id}`);

    const body = new URLSearchParams({
      client_id: config.GOOGLE_CLIENT_ID as string,
      client_secret: config.GOOGLE_CLIENT_SECRET as string,
      refresh_token: account.refresh_token,
      grant_type: 'refresh_token',
    });

    const res = await axios.post<GoogleTokenResponse>(TOKEN_URL, body.toString(), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });

    const tokens = res.data;
    const token_expiry = new Date(Date.now() + tokens.expires_in * 1000);

    await GoogleAuthRepository.saveAccount({
      ...account,
      access_token: tokens.access_token,
      token_expiry,
    });

    logger.info(`Google token refreshed for google_user_id=${google_user_id}`);
    return tokens.access_token;
  }

  /**
   * Retorna un access_token válido. Refresca proactivamente si quedan <5 min.
   * Es el único punto de acceso al token para el ETL.
   */
  async getValidAccessToken(google_user_id: string): Promise<string> {
    const account = await GoogleAuthRepository.findByGoogleUserId(google_user_id);
    if (!account) throw new Error(`No Google account stored for google_user_id=${google_user_id}`);

    const timeLeft = account.token_expiry.getTime() - Date.now();
    if (timeLeft > REFRESH_SKEW_MS) {
      return account.access_token;
    }

    return this.refreshAccessToken(google_user_id);
  }

  async fetchUserInfo(accessToken: string): Promise<GoogleUserInfo> {
    const res = await axios.get<GoogleUserInfo>(USERINFO_URL, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.data?.sub) {
      throw new Error('Google userinfo: invalid response (no sub field)');
    }
    return res.data;
  }

  async revokeToken(access_token: string): Promise<void> {
    await axios.post(REVOKE_URL, null, {
      params: { token: access_token },
    });
  }
}
```

---

### Tarea 2.4 — `google.auth.controller.ts`

Crear `src/modules/google/google.auth.controller.ts`:

```typescript
import { Request, Response } from 'express';
import crypto from 'crypto';
import { GoogleAuthService } from './google.auth.service';
import { GoogleAuthRepository } from './google.auth.repository';
import { logger } from '../../core/utils/logger';

const STATE_COOKIE  = 'google_oauth_state';
const CLIENT_COOKIE = 'google_oauth_client';
const COOKIE_MAX_AGE_S = 10 * 60;  // 600 segundos

export class GoogleAuthController {
  private authService: GoogleAuthService;

  constructor() {
    this.authService = new GoogleAuthService();
  }

  public login = async (req: Request, res: Response): Promise<void> => {
    try {
      const state = crypto.randomBytes(16).toString('hex');
      const client = typeof req.query.client === 'string' ? req.query.client : '';
      const url = this.authService.buildAuthorizeUrl(state, client || undefined);

      const cookies = [
        `${STATE_COOKIE}=${state}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${COOKIE_MAX_AGE_S}`,
      ];
      if (client) {
        cookies.push(
          `${CLIENT_COOKIE}=${encodeURIComponent(client)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${COOKIE_MAX_AGE_S}`,
        );
      }
      res.setHeader('Set-Cookie', cookies);
      res.redirect(url);
    } catch (error: any) {
      logger.error(`Google login start failed: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };

  public callback = async (req: Request, res: Response): Promise<void> => {
    try {
      const { code, state, error, error_description } = req.query;

      if (error) {
        const msg = encodeURIComponent(String(error));
        res.redirect(`/ad-accounts?google_error=${msg}`);
        return;
      }

      if (!code || typeof code !== 'string') {
        res.redirect('/ad-accounts?google_error=missing_code');
        return;
      }

      const savedState = this.readCookie(req, STATE_COOKIE);
      if (!savedState || savedState !== state) {
        res.redirect('/ad-accounts?google_error=invalid_state');
        return;
      }

      const rawClient = this.readCookie(req, CLIENT_COOKIE);
      const client = rawClient ? decodeURIComponent(rawClient) : undefined;

      await this.authService.exchangeCodeForToken(code, client);

      // Limpiar cookies de estado
      res.setHeader('Set-Cookie', [
        `${STATE_COOKIE}=; Path=/; HttpOnly; Max-Age=0`,
        `${CLIENT_COOKIE}=; Path=/; HttpOnly; Max-Age=0`,
      ]);
      res.redirect('/ad-accounts?google_connected=true');
    } catch (error: any) {
      logger.error(`Google callback failed: ${error.message}`);
      res.redirect('/ad-accounts?google_error=exchange_failed');
    }
  };

  public refresh = async (req: Request, res: Response): Promise<void> => {
    try {
      const google_user_id = req.body?.google_user_id as string | undefined;
      if (!google_user_id) {
        res.status(400).json({ error: 'Missing google_user_id' });
        return;
      }
      const access_token = await this.authService.refreshAccessToken(google_user_id);
      res.status(200).json({ success: true, access_token });
    } catch (error: any) {
      logger.error(`Google token refresh failed: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };

  public revoke = async (req: Request, res: Response): Promise<void> => {
    try {
      const google_user_id = req.body?.google_user_id as string | undefined;
      if (!google_user_id) {
        res.status(400).json({ error: 'Missing google_user_id' });
        return;
      }
      const account = await GoogleAuthRepository.findByGoogleUserId(google_user_id);
      if (!account) {
        res.status(404).json({ error: `No account for google_user_id=${google_user_id}` });
        return;
      }
      await this.authService.revokeToken(account.access_token);
      await GoogleAuthRepository.deleteByGoogleUserId(google_user_id);
      res.status(200).json({ success: true });
    } catch (error: any) {
      logger.error(`Google token revoke failed: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };

  public getAccounts = async (req: Request, res: Response): Promise<void> => {
    try {
      const client = typeof req.query.client === 'string' ? req.query.client : undefined;
      const accounts = client
        ? await GoogleAuthRepository.findByClient(client)
        : await GoogleAuthRepository.findAll();

      // No exponer tokens al frontend
      const safe = accounts.map(({ access_token, refresh_token, ...rest }) => rest);
      res.status(200).json(safe);
    } catch (error: any) {
      logger.error(`Google getAccounts failed: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };

  private readCookie(req: Request, name: string): string | undefined {
    return (req.headers.cookie || '')
      .split(';')
      .map((c) => c.trim())
      .find((c) => c.startsWith(`${name}=`))
      ?.split('=')[1];
  }
}
```

---

### Tarea 2.5 — Registro en `app.ts`

Agregar en `src/app.ts` después de los imports de TikTok y antes de los registros de rutas:

```typescript
import { GoogleAuthController } from './modules/google/google.auth.controller';
import { GoogleController } from './modules/google/google.controller';
```

Y en el bloque de rutas, antes del handler SPA catch-all:

```typescript
// Google Analytics OAuth
const googleAuthController = new GoogleAuthController();
app.get('/google/auth', googleAuthController.login);
app.get('/auth/google/analytics/callback', googleAuthController.callback);
app.post('/google/auth/refresh', googleAuthController.refresh);
app.delete('/google/auth/revoke', googleAuthController.revoke);
app.get('/google/accounts', googleAuthController.getAccounts);

// Google Analytics Sync (ETL)
const googleController = new GoogleController();
app.get('/google/sync', googleController.sync);
```

**Importante:** registrar ANTES del bloque SPA catch-all que existe al final de `createApp()`.

---

## Fase 3 — Backend: ETL de Métricas GA4

**Dependencias:** Fase 1 (puede desarrollarse en paralelo con Fase 2)  
**Archivos nuevos:**
- `src/modules/google/google.transformer.ts`
- `src/modules/google/google.repository.ts`
- `src/modules/google/google.service.ts`
- `src/modules/google/google.controller.ts`

---

### Tarea 3.1 — `google.transformer.ts`

La GA4 Data API v1 devuelve un formato tabular. El transformer lo convierte al modelo `Metric`.

```typescript
import { Prisma } from '@prisma/client';

// Formato de respuesta GA4 Data API v1
interface GA4Row {
  dimensionValues: { value: string }[];
  metricValues: { value: string }[];
}

interface GA4Response {
  dimensionHeaders: { name: string }[];
  metricHeaders: { name: string; type: string }[];
  rows?: GA4Row[];
}

// Orden de dimensiones en la request (debe coincidir con google.service.ts)
// [0] date, [1] sessionSource, [2] sessionMedium
// Orden de métricas en la request:
// [0] sessions, [1] activeUsers, [2] newUsers, [3] screenPageViews,
// [4] bounceRate, [5] averageSessionDuration, [6] conversions, [7] totalRevenue

export class GoogleTransformer {
  static transform(
    response: GA4Response,
    propertyId: string,
    client: string,
  ): Prisma.MetricCreateInput[] {
    const rows = response.rows ?? [];

    return rows.map((row) => {
      const dimVals = row.dimensionValues.map((d) => d.value);
      const metVals = row.metricValues.map((m) => m.value);

      // Dimensiones
      const rawDate      = dimVals[0] ?? '';  // YYYYMMDD
      const sessionSource = dimVals[1] ?? '';
      const sessionMedium = dimVals[2] ?? '';

      // Convertir fecha YYYYMMDD → YYYY-MM-DD
      const date = rawDate.length === 8
        ? `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`
        : rawDate;

      // Métricas
      const sessions              = parseInt(metVals[0] ?? '0', 10);
      const activeUsers           = parseInt(metVals[1] ?? '0', 10);
      const newUsers              = parseInt(metVals[2] ?? '0', 10);
      const screenPageViews       = parseInt(metVals[3] ?? '0', 10);
      const bounceRate            = parseFloat(metVals[4] ?? '0');
      const averageSessionDuration = parseFloat(metVals[5] ?? '0');
      const conversions           = parseInt(metVals[6] ?? '0', 10);
      const totalRevenue          = parseFloat(metVals[7] ?? '0');

      return {
        source:          propertyId,
        platform:        'google_analytics',
        client,
        type:            'web',
        date,
        campaign:        sessionSource,   // sessionSource → campaign
        adset:           sessionMedium,   // sessionMedium → adset
        ad:              '',              // GA4 no tiene nivel de anuncio
        ad_id:           '',
        impressions:     screenPageViews,
        clicks:          sessions,
        reach:           activeUsers,
        conversions,
        spend:           totalRevenue,
        engagements:     newUsers,
        ctr:             bounceRate,
        cost_per_result: averageSessionDuration,
        cpm:             0,
      };
    });
  }
}
```

---

### Tarea 3.2 — `google.repository.ts`

```typescript
import { prisma } from '../../core/database/prisma.service';
import { Prisma } from '@prisma/client';
import { logger } from '../../core/utils/logger';

const BATCH_SIZE = 50;

export class GoogleRepository {
  static async upsertMetrics(metrics: Prisma.MetricCreateInput[]): Promise<number> {
    let upserted = 0;

    for (let i = 0; i < metrics.length; i += BATCH_SIZE) {
      const batch = metrics.slice(i, i + BATCH_SIZE);

      await Promise.all(
        batch.map((metric) =>
          prisma.metric.upsert({
            where: {
              metric_unique_constraint: {
                source:   metric.source as string,
                platform: metric.platform as string,
                client:   metric.client as string,
                date:     metric.date as string,
                campaign: metric.campaign as string ?? '',
                adset:    metric.adset as string ?? '',
                ad:       metric.ad as string ?? '',
                ad_id:    metric.ad_id as string ?? '',
              },
            },
            create: metric,
            update: {
              impressions:     metric.impressions,
              clicks:          metric.clicks,
              reach:           metric.reach,
              conversions:     metric.conversions,
              spend:           metric.spend,
              engagements:     metric.engagements,
              ctr:             metric.ctr,
              cost_per_result: metric.cost_per_result,
            },
          }),
        ),
      );

      upserted += batch.length;
      logger.debug(`Google Analytics: upserted batch ${Math.ceil((i + 1) / BATCH_SIZE)} (${upserted}/${metrics.length})`);
    }

    return upserted;
  }
}
```

---

### Tarea 3.3 — `google.service.ts`

```typescript
import axios from 'axios';
import { logger } from '../../core/utils/logger';
import { GoogleAuthService } from './google.auth.service';
import { GoogleAuthRepository } from './google.auth.repository';
import { GoogleTransformer } from './google.transformer';
import { GoogleRepository } from './google.repository';

// GA4 Data API v1
// Endpoint: POST https://analyticsdata.googleapis.com/v1beta/{propertyId}:runReport
const GA4_API_BASE = 'https://analyticsdata.googleapis.com/v1beta';

const DIMENSIONS = [
  { name: 'date' },
  { name: 'sessionSource' },
  { name: 'sessionMedium' },
];

const METRICS = [
  { name: 'sessions' },
  { name: 'activeUsers' },
  { name: 'newUsers' },
  { name: 'screenPageViews' },
  { name: 'bounceRate' },
  { name: 'averageSessionDuration' },
  { name: 'conversions' },
  { name: 'totalRevenue' },
];

export class GoogleService {
  private authService = new GoogleAuthService();

  async syncClient(client: string, start: string, end: string): Promise<{ synced: number }> {
    const accounts = await GoogleAuthRepository.findByClient(client);

    if (accounts.length === 0) {
      logger.warn(`Google Analytics sync: no accounts found for client=${client}`);
      return { synced: 0 };
    }

    let totalSynced = 0;

    for (const account of accounts) {
      if (!account.property_id) {
        logger.warn(`Google Analytics sync: skipping google_user_id=${account.google_user_id} — no property_id configured`);
        continue;
      }

      try {
        const accessToken = await this.authService.getValidAccessToken(account.google_user_id);

        const url = `${GA4_API_BASE}/${account.property_id}:runReport`;
        const response = await axios.post(
          url,
          {
            dateRanges: [{ startDate: start, endDate: end }],
            dimensions: DIMENSIONS,
            metrics: METRICS,
          },
          {
            headers: { Authorization: `Bearer ${accessToken}` },
          },
        );

        const metrics = GoogleTransformer.transform(response.data, account.property_id, account.client);
        const upserted = await GoogleRepository.upsertMetrics(metrics);
        totalSynced += upserted;

        logger.info(`Google Analytics sync: ${upserted} metrics upserted for client=${client}, property=${account.property_id}`);
      } catch (err: any) {
        logger.error(`Google Analytics sync failed for google_user_id=${account.google_user_id}: ${err.message}`);
      }
    }

    return { synced: totalSynced };
  }
}
```

---

### Tarea 3.4 — `google.controller.ts`

```typescript
import { Request, Response } from 'express';
import { GoogleService } from './google.service';
import { logger } from '../../core/utils/logger';

export class GoogleController {
  private service = new GoogleService();

  public sync = async (req: Request, res: Response): Promise<void> => {
    try {
      const client = typeof req.query.client === 'string' ? req.query.client : undefined;
      const start  = typeof req.query.start  === 'string' ? req.query.start  : undefined;
      const end    = typeof req.query.end    === 'string' ? req.query.end    : undefined;

      if (!client || !start || !end) {
        res.status(400).json({ error: 'Missing required query params: client, start, end' });
        return;
      }

      const result = await this.service.syncClient(client, start, end);
      res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      logger.error(`Google sync endpoint failed: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  };
}
```

---

## Fase 5 — Documentación

**Dependencias:** Fases 2 y 3 completadas

### Actualizar `CLAUDE.md`

**Sección "Módulos"** — agregar fila:

```
| google | `src/modules/google/` | OAuth 2.0 GA4 + ETL métricas de tráfico web |
```

**Sección "API Routes"** — agregar bloque:

```
# Google Analytics OAuth
GET    /google/auth
GET    /auth/google/analytics/callback
POST   /google/auth/refresh
DELETE /google/auth/revoke
GET    /google/accounts

# Google Analytics Sync
GET    /google/sync?client=&start=YYYY-MM-DD&end=YYYY-MM-DD
```

**Sección "Environment Variables"** — agregar:

```
GOOGLE_CLIENT_ID        # xxx.apps.googleusercontent.com (OAuth 2.0)
GOOGLE_CLIENT_SECRET    # xxx
GOOGLE_REDIRECT_URI     # https://DOMINIO/auth/google/analytics/callback
```

---

## Resumen de archivos

| Archivo | Acción |
|---|---|
| `prisma/schema.prisma` | Agregar modelo `GoogleAccount` |
| `src/core/config/env.config.ts` | Agregar 3 vars opcionales GOOGLE_* |
| `src/app.ts` | Registrar 6 rutas Google |
| `src/modules/google/google.auth.repository.ts` | Crear |
| `src/modules/google/google.auth.service.ts` | Crear |
| `src/modules/google/google.auth.controller.ts` | Crear |
| `src/modules/google/google.transformer.ts` | Crear |
| `src/modules/google/google.repository.ts` | Crear |
| `src/modules/google/google.service.ts` | Crear |
| `src/modules/google/google.controller.ts` | Crear |
| `CLAUDE.md` | Actualizar módulos, rutas, env vars |
