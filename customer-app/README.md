# Customer App (Expo)

React Native (Expo) customer app for the booking platform.

## Run

```bash
npm install
npx expo start
```

Then open in Expo Go (Android/iOS) or press `w` for web.

## Backend

The app talks to the backend at the URL configured in `src/config.js` (re-exported by `src/api.js`).
- Edit `src/config.js` to point at your backend:
  ```js
  export const API_BASE = 'http://localhost:4000/api';
  export const UPLOADS_BASE = 'http://localhost:4000';
  ```
- A default `config.js` is included. See `src/config.example.js`.
- On a real device, set `API_BASE` / `UPLOADS_BASE` to your machine's LAN IP (e.g. `http://192.168.x.x:4000/api`).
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