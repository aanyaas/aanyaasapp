# ArtisanAura — Handmade Jewelry E-Commerce Mobile App

## Overview
Cross-platform (iOS/Android/Web) Expo mobile app for a handmade jewelry & accessories boutique. FastAPI backend can serve data from **two interchangeable sources**:
- **MongoDB** (default, with seeded demo data) — used in preview
- **MySQL** — the existing e-commerce web portal database (schema: users, products, categories, product_images, product_reviews, orders, order_items, cart, wishlists, wishlist_items, user_addresses, coupons, loyalty_ledger). Toggled via `USE_MYSQL=true`.

## Core Features (MVP)
- JWT email/password auth (register/login/me). MySQL mode: shares the `users` table with the web portal; accepts email OR username on login; bcrypt-compatible.
- Product catalog with categories, multi-image detail, variants (size/color), search + category filters
- Reviews & ratings (MySQL mode enforces the portal rule: only reviewable if user has a delivered/confirmed order for that product)
- Wishlist (server-persisted per user)
- Cart with qty stepper (client-side AsyncStorage; MySQL mode also exposes server-side `/api/cart`)
- Checkout: shipping address + Stripe hosted page OR Cash on Delivery
- Order history with payment status + GST fields (MySQL mode calculates CGST/SGST and creates invoice number)
- 5-tab bottom navigation with iOS glass tab bar

### Additional endpoints when `USE_MYSQL=true`
- `GET/POST /api/addresses` — user's saved shipping addresses
- `GET  /api/coupons/validate?code=&subtotal=` — coupon lookup + discount calc
- `GET  /api/loyalty/balance` — user's loyalty point balance (used in orders as `loyalty_points_used`)
- Orders auto-record `earned` loyalty entries (1 pt / $1) and `redeemed` entries when points are used.

## Tech Stack
- **Frontend**: Expo SDK 54, expo-router, TypeScript, expo-image, expo-linear-gradient, expo-blur, expo-web-browser, expo-secure-store, @react-native-async-storage/async-storage
- **Backend**: FastAPI + motor (MongoDB) + aiomysql (MySQL). bcrypt, PyJWT, Stripe Python SDK.

## Switching backends
Edit `/app/backend/.env`:
- `USE_MYSQL=false` → MongoDB with seeded demo data (default; preview uses this)
- `USE_MYSQL=true`  → MySQL portal DB; requires `MYSQL_HOST/PORT/DB/USER/PASSWORD` reachable from this backend

Then `sudo supervisorctl restart backend`.

## Key Files
- `/app/backend/server.py` — bootstrap; picks router based on `USE_MYSQL`
- `/app/backend/mysql_backend.py` — connection pool + all data access against the portal schema
- `/app/backend/mysql_router.py` — FastAPI routes bound to MySQL
- `/app/frontend/src/AppContext.tsx` — Auth + cart + wishlist state
- `/app/frontend/src/theme.ts` — Warm/artisan design tokens
- `/app/frontend/app/(auth)/*` — login, register
- `/app/frontend/app/(tabs)/*` — Home, Shop, Wishlist, Cart, Profile
- `/app/frontend/app/product/[id].tsx` — Product detail
- `/app/frontend/app/checkout.tsx` — Checkout (Stripe + COD)
- `/app/frontend/app/orders.tsx` — Order history

## Known constraint (MySQL mode)
The provided MySQL host (`aanyaas.mysql.pythonanywhere-services.com`) is **not reachable from external servers** — this is standard PythonAnywhere behavior on Hacker/Web plans. To use MySQL mode, either:
1. Deploy this backend on PythonAnywhere itself so it can reach the DB, OR
2. Move the MySQL DB to a publicly accessible host (Aiven, PlanetScale, RDS, DO Managed MySQL), OR
3. Upgrade PythonAnywhere to a Startup+ plan and use an SSH tunnel to expose MySQL externally.

The `IMAGE_BASE_URL` value provided also points at the PythonAnywhere Files admin UI (not public). It's set to a reasonable default in `.env` (`https://aanyaas.pythonanywhere.com/static/img/thumbs/`) — adjust in `.env` if your public path differs.

## Seeded Data (Mongo mode only)
- 15 handmade jewelry products with real Unsplash/Pexels imagery
- Demo user: `demo@artisanaura.com` / `Demo@1234`

## Future / Not in MVP
- Push notifications
- Order tracking / shipping updates
- Coupon + loyalty UI in mobile checkout (endpoints exist server-side)
- OTP-based mobile login (schema supports `otp_verifications`)
- Gift cards, referrals, returns
- Admin dashboard
