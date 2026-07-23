# ArtisanAura — Handmade Jewelry E-Commerce Mobile App

## Overview
Cross-platform (iOS/Android/Web) Expo mobile app for a handmade jewelry & accessories boutique with an editorial, warm-artisan aesthetic. FastAPI backend + MongoDB. Warm earthy palette (terracotta, clay, parchment) with Playfair Display serif headings and DM Sans body.

## Core Features (MVP)
- JWT email/password authentication (register, login, secure token storage)
- Product catalog with 5 categories: Necklaces, Earrings, Rings, Bracelets, Accessories (15 seeded products)
- Product detail: multi-image carousel, variants (size/length), material/care accordion, reviews & ratings
- Search + category chip filters
- Wishlist / favorites (server-persisted per user)
- Cart with quantity stepper, variant support (client-side, AsyncStorage persisted)
- Checkout: shipping address form + Stripe hosted checkout OR Cash on Delivery
- Order history with payment status badges
- 5-tab bottom navigation with iOS glass tab bar and cart badge

## Tech Stack
- **Frontend**: Expo SDK 54, expo-router, TypeScript, expo-image, expo-linear-gradient, expo-blur, expo-web-browser, expo-secure-store, @react-native-async-storage/async-storage
- **Backend**: FastAPI, motor (MongoDB), bcrypt, PyJWT, Stripe Python SDK
- **Design tokens**: from /app/design_guidelines.json (3 Editorial Mobile LIGHT + warm/artisan)

## Key Files
- `/app/backend/server.py` — All API routes (auth, products, reviews, wishlist, orders, Stripe session creation)
- `/app/frontend/src/AppContext.tsx` — Auth + cart + wishlist state
- `/app/frontend/src/theme.ts` — Design tokens
- `/app/frontend/app/(auth)/*` — login, register
- `/app/frontend/app/(tabs)/*` — Home, Shop, Wishlist, Cart, Profile
- `/app/frontend/app/product/[id].tsx` — Product detail
- `/app/frontend/app/checkout.tsx` — Checkout with Stripe + COD
- `/app/frontend/app/orders.tsx` — Order history

## Integrations
- **Stripe** (test mode) — hosted Checkout via `expo-web-browser`. Falls back gracefully if key invalid.
- **JWT + bcrypt** — 30-day tokens.

## Seeded Data
- 15 handmade jewelry products with real Unsplash/Pexels imagery
- Demo user: demo@artisanaura.com / Demo@1234

## Future / Not in MVP
- Push notifications
- MySQL integration with existing web portal (user mentioned as future work)
- Real Stripe webhooks (currently uses post-return verification via `stripe.checkout.Session.retrieve`)
- Order tracking / shipping updates
