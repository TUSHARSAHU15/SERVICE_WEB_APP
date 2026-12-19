# Customer App (Expo)

React Native (Expo) customer app for the booking platform.

## Run

```bash
npm install
npx expo start
```

Then open in Expo Go (Android/iOS) or press `w` for web.

## Backend

The app talks to the backend at `http://localhost:4000/api` (see `src/api.js`).
- On a real device, change `API_BASE` / `UPLOADS_BASE` in `src/api.js` to your machine's LAN IP (e.g. `http://192.168.x.x:4000/api`).
- Backend must be running: `cd ../backend && npm run dev`

## Features (initial)

- Phone OTP login (dev OTP returned by backend)
- Nearby/approved shop listing with search and category filter
- Shop details, services, slots, reviews
- Booking with coupon and payment method
- My bookings with cancel
- In-app chat (text + photo) with polling
- Masked call initiation
- Profile update and logout