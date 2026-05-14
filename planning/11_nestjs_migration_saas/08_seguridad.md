# 08 — Seguridad

## Modelo de amenazas para FOBO Ads

| Amenaza | Riesgo | Mitigación |
|---|---|---|
| Acceso no autorizado a métricas de clientes | Alto | JWT + BrandAccessInterceptor |
| Fuerza bruta en /auth/login | Alto | Rate limit 10 req/15min por IP |
| Alguien dispara sync de otra marca | Alto | RolesGuard + verificación de brandAccess |
| Token OAuth de cliente expuesto en logs | Alto | Logger sanitization |
| CSRF en callbacks OAuth | Medio | state param con CSRF token |
| Enumeración de usuarios por email | Medio | Respuesta genérica en login fallido |
| Jobs de sync duplicados | Bajo | BullMQ jobId determinístico |
| Redis comprometido → caché envenenada | Bajo | Redis en red interna, no expuesto |

---

## Guards aplicados

### Jerarquía de guards

```
Request
  ↓
JwtAuthGuard          ← ¿Tiene JWT válido? (global, excepto @Public)
  ↓
RolesGuard            ← ¿Tiene el rol necesario?
  ↓
BrandAccessInterceptor ← ¿Tiene acceso a esta marca?
  ↓
Handler (controller)
```

### ApiKeyGuard (para endpoints internos)

Para crons disparados por Easypanel o webhooks externos que no tienen JWT de usuario:

```typescript
// Endpoints protegidos por API Key, no JWT:
POST /meta/cron/daily          → X-API-Key: <BULL_BOARD_API_KEY>
POST /tiktok-business/cron/daily
POST /tiktok/cron/daily
POST /cron/tokens/refresh
GET  /admin/queues             → X-API-Key: <BULL_BOARD_API_KEY>
```

---

## Rate Limiting

```typescript
// ThrottlerModule en AppModule
ThrottlerModule.forRoot([
  {
    name: 'global',
    ttl: 60_000,    // 1 minuto
    limit: 100,
  },
  {
    name: 'auth',
    ttl: 900_000,   // 15 minutos
    limit: 10,
  },
  {
    name: 'sync',
    ttl: 60_000,
    limit: 10,
  },
])

// En AuthController:
@UseGuards(ThrottlerGuard)
@Throttle({ auth: { limit: 10, ttl: 900_000 } })
@Post('login')
async login() { ... }

// En controllers de sync:
@Throttle({ sync: { limit: 10, ttl: 60_000 } })
@Post('sync')
async sync() { ... }
```

---

## Seguridad de Auth

### Passwords
- `bcrypt` con 12 rounds (≈300ms por hash — aceptable para login, disuasivo para brute force)
- Nunca loggear passwords ni tokens

### JWT
- `accessToken`: signed HS256, TTL 15 minutos, payload: `{ sub, email, role }`
- `refreshToken`: UUID v4 random, se guarda solo el **hash SHA-256** en DB
- Rotación de refresh token en cada uso (refresh token rotation)
- Revocación: eliminar `UserSession` del refresh token usado

### Respuestas de error en auth
```typescript
// Siempre devolver el mismo mensaje, sin revelar si email existe:
throw new UnauthorizedException('Credenciales inválidas');
// NO: 'El email no existe' o 'La contraseña es incorrecta'
```

---

## Seguridad de OAuth callbacks

Los callbacks de OAuth son `@Public()` (no requieren JWT) porque vienen de servidores externos.
Mitigación de abuso:

1. **State param validation**: el `state` contiene un CSRF token + timestamp con TTL de 10 min
2. **Code one-time use**: los codes OAuth de Meta/TikTok/Google expiran en 10 min y son de un solo uso
3. **Rate limit en callbacks**: máximo 5 req/min por IP en endpoints `/auth/*/callback`

```typescript
// Validación de state en callbacks
private validateState(state: string): { brandId: string; userId: string } {
  const decoded = JSON.parse(Buffer.from(state, 'base64url').toString());
  const age = Date.now() - decoded.timestamp;
  if (age > 10 * 60 * 1000) {
    throw new BadRequestException('State expirado — inicia el flujo de nuevo');
  }
  return decoded;
}
```

---

## Protección de datos sensibles

### Tokens en DB
- Tokens OAuth guardados como texto plano en PostgreSQL (cifrado en tránsito via SSL)
- Si se requiere mayor seguridad: cifrado simétrico AES-256 con clave en env var

### Tokens en logs
```typescript
// Logger sanitizer — no loggear campos sensibles
const SENSITIVE_FIELDS = ['access_token', 'refresh_token', 'password', 'page_token'];

function sanitize(obj: object): object {
  return Object.fromEntries(
    Object.entries(obj).map(([k, v]) => [
      k,
      SENSITIVE_FIELDS.includes(k) ? '[REDACTED]' : v,
    ])
  );
}
```

---

## Headers de seguridad (Helmet)

```typescript
// main.ts
app.use(helmet({
  contentSecurityPolicy: false,  // El SPA maneja su propio CSP
  crossOriginEmbedderPolicy: false,
}));
```

Headers aplicados automáticamente:
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: SAMEORIGIN`
- `X-XSS-Protection: 1; mode=block`
- `Strict-Transport-Security` (HSTS)
- `Referrer-Policy: no-referrer`

---

## CORS

```typescript
app.enableCors({
  origin: [
    process.env.FRONTEND_URL,        // Next.js dashboard
    'http://localhost:3001',          // Dev local
  ],
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,                 // Para httpOnly cookies (refresh token)
});
```

---

## Audit Log

Tabla `AuditLog` para registrar acciones relevantes:

```prisma
model AuditLog {
  id         String   @id @default(uuid())
  userId     String?
  action     String   // 'sync.meta', 'sync.tiktok', 'account.link', etc.
  resource   String?  // brandId, accountId, etc.
  ip         String?
  userAgent  String?
  metadata   Json     @default("{}")
  createdAt  DateTime @default(now()) @map("created_at")

  @@index([userId])
  @@index([action, createdAt])
  @@map("audit_logs")
}
```

Eventos a auditar:
- `auth.login` / `auth.logout`
- `sync.meta` / `sync.tiktok` / `sync.google` (quién disparó, cuándo, qué brand)
- `account.link` / `account.unlink`
- `user.create` / `user.role_change`
- `report.analyze` (uso de AI)

---

## Checklist OWASP Top 10

| # | Vulnerabilidad | Estado |
|---|---|---|
| A01 | Broken Access Control | ✅ RolesGuard + BrandAccessInterceptor |
| A02 | Cryptographic Failures | ✅ bcrypt passwords, HTTPS, tokens hasheados |
| A03 | Injection | ✅ Prisma ORM parametrizado, class-validator en DTOs |
| A04 | Insecure Design | ✅ Principio de mínimo privilegio en roles |
| A05 | Security Misconfiguration | ✅ Helmet, CORS whitelist, Swagger solo en dev |
| A06 | Vulnerable Components | ⚠️ npm audit en CI/CD |
| A07 | Auth Failures | ✅ Rate limit, refresh rotation, error genérico |
| A08 | Software/Data Integrity | ✅ State param en OAuth, jobId determinístico |
| A09 | Logging Failures | ✅ Audit log, sanitización de tokens |
| A10 | SSRF | ✅ Solo URLs hardcodeadas de APIs externas |
