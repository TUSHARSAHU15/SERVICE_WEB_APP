import AsyncStorage from '@react-native-async-storage/async-storage';

// Change this to your machine's LAN IP when running on a real device.
export const API_BASE = 'http://localhost:4000/api';
export const UPLOADS_BASE = 'http://localhost:4000';

let token = null;
export async function loadToken() {
  token = await AsyncStorage.getItem('token');
  return token;
}
export function setToken(t) {
  token = t;
  if (t) AsyncStorage.setItem('token', t);
  else AsyncStorage.removeItem('token');
}
export function getToken() { return token; }

export async function api(path, opts = {}) {
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  if (token) headers.Authorization = 'Bearer ' + token;
  const res = await fetch(API_BASE + path, { ...opts, headers });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
  if (!res.ok) throw new Error((data && data.error) || res.statusText);
  return data;
}

export async function apiForm(path, formData) {
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  const res = await fetch(API_BASE + path, { method: 'POST', headers, body: formData });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
  if (!res.ok) throw new Error((data && data.error) || res.statusText);
  return data;
}