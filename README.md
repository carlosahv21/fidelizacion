# Rebono

SaaS multi-tenant de tarjetas de fidelización (sellos) en Google Wallet y Apple Wallet.
Backlog en Jira: proyecto FID.

## Estructura

```
apps/backend     API Node + Express + Knex (PostgreSQL)
apps/web         Next.js (esqueleto)
packages/shared  Constantes compartidas (@rebono/shared)
```

## Puesta en marcha local

1. `npm install` en la raíz.
2. Crear la base local: `createdb rebono`
3. Copiar `apps/backend/.env.example` a `apps/backend/.env` y completar los datos de la base.
4. Copiar `apps/web/.env.example` a `apps/web/.env.local`.
5. `npm run migrate`
6. `npm run seed:dev` (opcional: dos comercios de prueba con usuarios para iniciar sesión)
7. `npm run dev` → API en http://localhost:4000, web en http://localhost:3000

## Aislamiento por comercio (multi-tenant)

- Toda tabla del comercio tiene `merchant_id` obligatorio.
- `authenticate` (authMiddleware) lee la cookie de sesión y fija `req.user` y `req.merchantId`.
  Las rutas del comercio además exigen `requireMerchant` (el superadmin no entra) y `requireRole`.
- Toda consulta a datos del comercio usa `scoped(tabla, merchantId)` desde un repository.
  Las rutas nunca consultan la base directamente.
- Las FKs compuestas `(merchant_id, x_id)` impiden en la base mezclar datos de comercios
  (p. ej. una tarjeta con un cliente de otro comercio).
- `card_transactions` es solo de inserción: un trigger bloquea UPDATE y DELETE.

## Sesión (FID-11)

- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`.
- JWT HS256 de 7 días en la cookie httpOnly `rebono_session` (SameSite=Lax, Secure en producción).
  Requiere `JWT_SECRET` (mínimo 32 caracteres: `openssl rand -base64 48`).
- Login y registro: máximo 10 intentos cada 15 minutos por IP.
- En producción la web y el API deben estar bajo el mismo dominio (p. ej. `app.` y `api.`)
  para que la cookie viaje.
- `npm run seed:dev` deja usuarios demo con la contraseña `Rebono2026!` (solo local).

## Web

- Next.js + Tailwind + shadcn/ui (componentes en `apps/web/components/ui`, tema en `app/globals.css`).
- Páginas: `/registro`, `/ingresar`, `/panel`.

## Modelo de datos

| Tabla | Qué guarda |
|---|---|
| merchants | Comercios (raíz del multi-tenant) |
| users | superadmin (sin comercio), owner (dueño) y staff (empleado) |
| customers | Clientes finales, separados por comercio (teléfono único por comercio) |
| loyalty_programs | Plantilla de la tarjeta: sellos requeridos, premio, colores, logo |
| cards | Tarjeta del cliente: sellos actuales, premios canjeados, ids de Wallet |
| card_transactions | Historial: sello, redención, ajuste |

## Google Wallet (FID-9)

- Variables en `apps/backend/.env`: `GOOGLE_WALLET_ISSUER_ID`, `GOOGLE_WALLET_CREDENTIALS_PATH`
  (llave JSON de la cuenta de servicio, fuera del repo) y `WALLET_DEFAULT_LOGO_URL`.
- `POST /api/cards/:id/google-wallet` → `{ saveUrl }` para agregar la tarjeta a Google Wallet.
- `POST /api/cards/:id/stamps` con `{ "quantity": 1 }` → suma sellos y actualiza la tarjeta en el teléfono.
- La cuenta de emisor está en modo demo: solo los usuarios de la consola de Google Pay & Wallet pueden guardar tarjetas.
