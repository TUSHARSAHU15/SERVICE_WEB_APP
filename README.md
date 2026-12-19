# Apna Mistri

Multi-vendor appointment and service booking platform. This repo currently contains the **backend API** (Node.js + Express + PostgreSQL) and a **lightweight admin web panel**.

## Structure
- `backend/` – REST API + Socket.IO + Prisma schema
- `admin-web/` – Static admin panel (open `index.html` in browser)
- Mobile apps (Customer/Owner) are next: React Native recommended.

## Backend setup
1. Install PostgreSQL (or use existing). Create DB/user:
   ```
   CREATE USER booking WITH PASSWORD 'booking123' CREATEDB;
   CREATE DATABASE booking_app OWNER booking;
   ```
2. `cd backend && npm install`
3. Copy `.env` (already present) and adjust `DATABASE_URL`.
4. `npx prisma migrate dev` then `node prisma/seed.js`
5. `npm run dev` → http://localhost:4000

## Admin panel
Open `admin-web/index.html`. Default admin: admin@bookingapp.com / admin123 (API must run on localhost:4000).

## Key features implemented
- OTP auth (dev returns code), JWT
- Shops, categories, services, slots, availability/holidays
- Booking with double-booking prevention, commission, coupons
- In-app chat + photo upload (masked phone numbers)
- Payments recording + owner earnings
- Reviews/ratings
- Notifications
- Admin dashboard, shop/user management, coupons, reports, chat moderation

## Not yet implemented
- Real SMS/OTP gateway, push notifications (FCM)
- Real payment gateway (Razorpay)
- Mobile apps (React Native)
- File storage on cloud (S3/Cloudinary) – currently local `uploads/`
- i18n strings (Hindi/English) – schema supports names; UI strings TBD