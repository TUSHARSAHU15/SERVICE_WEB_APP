// Auto-detect API URL for single-server, local dev, and Vercel deployments.
// Override anytime with EXPO_PUBLIC_API_URL (e.g. http://192.168.1.10:4000 for physical devices).
const PROD_ORIGIN = 'https://apna-mistri-api.vercel.app';

function detectOrigin() {
  if (typeof process !== 'undefined' && process.env && process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL.replace(/\/api\/?$/, '').replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location && window.location.hostname) {
    const { hostname, origin } = window.location;
    if (hostname === 'apna-mistri-app.vercel.app') return PROD_ORIGIN;
    if (typeof __DEV__ !== 'undefined' && __DEV__) return `http://${hostname}:4000`;
    // Single-server web build (e.g. http://localhost:4000 or custom domain)
    return origin;
  }
  return typeof __DEV__ !== 'undefined' && __DEV__ ? 'http://localhost:4000' : PROD_ORIGIN;
}

const ORIGIN = detectOrigin();

export const API_BASE = `${ORIGIN}/api`;
export const UPLOADS_BASE = ORIGIN;
