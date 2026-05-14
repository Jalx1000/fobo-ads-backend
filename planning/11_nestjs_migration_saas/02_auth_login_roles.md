# 02 — Sistema de Login y Roles

## Objetivo

Agregar un sistema de autenticación propio de la plataforma FOBO Ads:
- Login con **email + password** (por ahora, sin OAuth social para el login de la plataforma)
- **JWT** con access token (15min) + refresh token (30 días)
- **Roles** con control de acceso granular
- Completamente separado del OAuth de plataformas externas

---

## Roles del sistema

| Rol | Descripción | Permisos |
|---|---|---|
| `super_admin` | Dueño del sistema | Todo — crear usuarios, ver todas las marcas, disparar syncs, vincular cuentas |
| `admin` | Administrador de agencia | Gestionar marcas asignadas, vincular cuentas, ver métricas, disparar syncs |
| `manager` | Manager de cliente | Ver métricas de sus marcas asignadas, ver reportes, NO puede vincular cuentas |
| `viewer` | Solo lectura | Ver dashboard de sus marcas asignadas, sin acciones de escritura |

---

## Schema Prisma nuevo — Usuarios

```prisma
model User {
  id           String   @id @default(uuid())
  email        String   @unique
  name         String?
  password     String   @db.Text  // bcrypt hash
  role         UserRole @default(viewer)
  active       Boolean  @default(true)
  createdAt    DateTime @default(now()) @map("created_at")
  updatedAt    DateTime @updatedAt      @map("updated_at")

  sessions     UserSession[]
  brandAccess  UserBrandAccess[]

  @@map("users")
}

enum UserRole {
  super_admin
  admin
  manager
  viewer
}

model UserSession {
  id           String   @id @default(uuid())
  userId       String
  refreshToken String   @unique @db.Text  // hash del refresh token
  expiresAt    DateTime
  userAgent    String?
  ipAddress    String?
  createdAt    DateTime @default(now()) @map("created_at")

  user         User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
  @@map("user_sessions")
}

// Qué marcas puede ver cada usuario (para manager y viewer)
model UserBrandAccess {
  id       String @id @default(uuid())
  userId   String
  brandId  String

  user     User   @relation(fields: [userId], references: [id], onDelete: Cascade)
  brand    Brand  @relation(fields: [brandId], references: [id], onDelete: Cascade)

  @@unique([userId, brandId])
  @@index([userId])
  @@map("user_brand_access")
}
```

---

## Endpoints de Auth

```
POST /auth/login           → { accessToken, refreshToken, user }
POST /auth/register        → (solo super_admin puede crear usuarios en MVP)
POST /auth/refresh         → { accessToken, refreshToken }
POST /auth/logout          → invalida el refresh token en DB
GET  /auth/me              → datos del usuario autenticado
```

### Flujo de login

```
1. POST /auth/login { email, password }
2. AuthService.login()
   ├── Buscar user por email en DB
   ├── bcrypt.compare(password, user.password)
   ├── Si falla → 401 Unauthorized
   └── Si ok:
       ├── Generar accessToken JWT (15 min, payload: { sub: userId, role, email })
       ├── Generar refreshToken (UUID random, guardar HASH en UserSession)
       └── Devolver { accessToken, refreshToken, expiresIn: 900, user: { id, email, name, role } }

3. Cliente guarda accessToken en memoria y refreshToken en httpOnly cookie
```

### Flujo de refresh

```
1. POST /auth/refresh { refreshToken }
2. AuthService.refresh()
   ├── Buscar UserSession por hash(refreshToken)
   ├── Verificar expiresAt > now()
   ├── Si inválido → 401 + delete session
   └── Si ok:
       ├── Rotar: delete sesión vieja, crear sesión nueva
       ├── Generar nuevo accessToken
       └── Devolver { accessToken, refreshToken, expiresIn: 900 }
```

---

## Guards y Decoradores

### JwtAuthGuard (global por defecto)

```typescript
// Aplicado globalmente en AppModule
// Las rutas públicas usan @Public()
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.get(IS_PUBLIC_KEY, context.getHandler());
    if (isPublic) return true;
    return super.canActivate(context);
  }
}
```

Rutas públicas (sin auth):
```
GET  /health
GET  /docs             (solo dev)
GET  /admin/queues     (protegido por ApiKey, no por JWT)
GET  /auth/meta/callback   (callback OAuth de Meta)
GET  /auth/tiktok*/callback
GET  /auth/google/*/callback
```

### RolesGuard

```typescript
@Roles('admin', 'super_admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Post('/meta-metrics/sync')
async sync() { ... }
```

### Matriz de permisos por endpoint

| Endpoint | viewer | manager | admin | super_admin |
|---|---|---|---|---|
| `GET /metrics` | ✅ (sus marcas) | ✅ (sus marcas) | ✅ (todas) | ✅ |
| `GET /reports/:id` | ✅ (sus marcas) | ✅ (sus marcas) | ✅ | ✅ |
| `POST /*/sync` | ❌ | ❌ | ✅ | ✅ |
| `GET /meta/auth` | ❌ | ❌ | ✅ | ✅ |
| `GET /tiktok/auth` | ❌ | ❌ | ✅ | ✅ |
| `POST /users` | ❌ | ❌ | ❌ | ✅ |
| `DELETE /accounts/:id` | ❌ | ❌ | ✅ | ✅ |
| `GET /brands` | ✅ (sus marcas) | ✅ (sus marcas) | ✅ | ✅ |
| `POST /brands` | ❌ | ❌ | ✅ | ✅ |

---

## Filtrado por marca (multi-tenant light)

Para `manager` y `viewer`, todas las queries aplican un filtro automático:

```typescript
// En el guard o interceptor de brand-access:
// Si el usuario es super_admin o admin → no filtrar
// Si es manager o viewer → filtrar por sus brandIds asignados

@Injectable()
export class BrandAccessInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    const user = context.switchToHttp().getRequest().user;
    if (user.role === 'viewer' || user.role === 'manager') {
      // Inyectar brandIds permitidos en el request
      request.allowedBrandIds = user.brandAccess.map(b => b.brandId);
    }
    return next.handle();
  }
}
```

---

## Módulo Users (CRUD básico)

Endpoints solo para `super_admin`:

```
GET    /users                → listar usuarios
POST   /users                → crear usuario
GET    /users/:id            → detalle
PATCH  /users/:id            → editar (nombre, rol, activo)
DELETE /users/:id            → desactivar (soft delete)
POST   /users/:id/brands     → asignar marcas al usuario
DELETE /users/:id/brands/:brandId → remover acceso a marca
```

### Seed inicial

Al hacer el primer deploy se crea automáticamente:

```typescript
// En OnApplicationBootstrap del AuthModule
if (await prisma.user.count() === 0) {
  await prisma.user.create({
    data: {
      email: process.env.INITIAL_ADMIN_EMAIL,
      password: await bcrypt.hash(process.env.INITIAL_ADMIN_PASSWORD, 12),
      role: 'super_admin',
      name: 'Admin FOBO Ads',
    }
  });
}
```

Variables de entorno:
```env
INITIAL_ADMIN_EMAIL=admin@foboads.com
INITIAL_ADMIN_PASSWORD=<generado en deploy>
```

---

## Seguridad del módulo de auth

- Passwords: `bcrypt` con 12 rounds
- Refresh tokens: se guarda el **hash SHA-256** en DB, nunca el token en claro
- Access token JWT: firmado con `RS256` o `HS256` (configurable), TTL 15 min
- Refresh token: UUID v4 random, TTL 30 días, rotación en cada uso
- Rate limiting en `/auth/login`: máximo 10 intentos / 15 min por IP
- httpOnly cookie para el refresh token (frontend Next.js)
- CSRF protection en rutas de auth
