# Apna Mistri

Multi-vendor appointment and service booking platform.

## Live URLs
- Customer/provider app: https://apna-mistri-app.vercel.app
- Admin panel: https://apna-mistri-admin.vercel.app
- Backend API: https://apna-mistri-api.vercel.app/api

Vercel projects: `apna-mistri-api` (root `backend`), `apna-mistri-admin` (root `admin-web`), and `apna-mistri-app` (root `customer-app`, web export to `dist`).

Admin: `admin@bookingapp.com`. The live admin password is not stored in this repo; change it after any deployment. The live API runs on Vercel with Neon Postgres and Vercel Blob for uploads.

Demo OTP: with no SMS gateway, the live API returns the OTP as `devCode` only for numbers listed in the `DEMO_PHONES` env variable: `9876543210`, `9876543211` (customers) and `9876543212`, `9876543213` (providers). Other numbers need a real SMS gateway.

Demo data: run `node prisma/seed-demo.js` from `backend/` with the unpooled `DATABASE_URL` to add demo shops, services, customers, providers, bookings, payments, reviews and coupons.
 This repo contains the **backend API** (Node.js + Express + PostgreSQL), a **static admin web panel**, and a **React Native (Expo) customer/owner app**.

## Structure
- `backend/` – REST API + Socket.IO + Prisma schema
- `admin-web/` – Static admin panel
- `customer-app/` – Expo React Native customer and provider app

## Prerequisites
- Node.js (v20 or newer)
- PostgreSQL
- npm
- Expo CLI (for the mobile app): `npm install -g expo-cli` (or use `npx expo`)

## Backend setup
1. Install PostgreSQL and create the database and user:
   ```sql
   CREATE USER booking WITH PASSWORD 'booking123' CREATEDB;
   CREATE DATABASE booking_app OWNER booking;
   ```
2. Install dependencies:
   ```bash
   cd backend
   npm install
   ```
3. Configure environment variables. Copy the example file and edit it:
   ```bash
   cp .env.example .env
   ```
   Variables (see `backend/.env.example`):
   - `DATABASE_URL` – PostgreSQL connection string, e.g. `postgresql://booking:booking123@localhost:5432/booking_app?schema=public`
   - `PORT` – API port (default `4000`)
   - `JWT_SECRET` – secret used to sign JWTs (use a long random string in production)
   - `NODE_ENV` – `development` returns OTP codes in responses; use `production` otherwise
   - `DEMO_PHONES` – comma-separated phone numbers that get the OTP as `devCode` in production (demo numbers only)
4. Run database migrations and seed data:
   ```bash
   npx prisma migrate dev
   node prisma/seed.js
   ```
5. Start the API:
   ```bash
   npm run dev
   ```
   The API runs at http://localhost:4000. Health check: http://localhost:4000/api/health

## Run smoke tests
```bash
cd backend
npm test
```

## Admin panel setup
The admin panel is a static site. Serve the `admin-web/` folder with any static server.

1. Start a static server, for example:
   ```bash
   cd admin-web
   python -m http.server 5173
   ```
   Then open http://localhost:5173.

2. The admin panel talks to the backend API. Configure the API base URL in `admin-web/config.js`:
   ```js
   window.API_BASE_URL = 'http://localhost:4000/api';
   ```
   A default `config.js` is included. You can also override via the `?api=` query parameter or `localStorage.adminApiBase`. See `admin-web/config.example.js`.

3. Sign in with the admin account configured in the backend (local seed default: `admin@bookingapp.com` / `admin123`; change it for any public deployment).

## Customer app setup
1. Install dependencies:
   ```bash
   cd customer-app
   npm install
   ```
2. Start the Expo dev server:
   ```bash
   npx expo start
   ```
   Or export for web:
   ```bash
   npx expo export --platform web
   ```
3. Point the app at the backend API by editing `customer-app/src/config.js`:
   ```js
   export const API_BASE = 'http://localhost:4000/api';
   export const UPLOADS_BASE = 'http://localhost:4000';
   ```
   A default `config.js` is included. See `customer-app/src/config.example.js`. On a real device, use your machine's LAN IP (e.g. `http://192.168.x.x:4000/api`).

## Key features implemented
- OTP auth (dev returns code), JWT
- Shops, categories, services, slots, availability/holidays
- Booking with double-booking prevention, commission, coupons
- In-app chat + photo upload (masked phone numbers)
- Payments recording + owner earnings
- Reviews/ratings
- Notifications
- Admin dashboard, shop/user management, coupons, reports, chat moderation
- Provider KYC with admin verification

## Not yet implemented
- Real SMS/OTP gateway, push notifications (FCM)
- Real payment gateway (Razorpay)
- File storage on cloud (S3/Cloudinary) – currently local `uploads/`
- i18n strings (Hindi/English) – schema supports names; UI strings partially done
