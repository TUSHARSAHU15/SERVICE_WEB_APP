import AsyncStorage from '@react-native-async-storage/async-storage';

// API base URLs come from src/config.js (see config.example.js).
import { API_BASE as CONFIG_API_BASE, UPLOADS_BASE as CONFIG_UPLOADS_BASE } from './config';
export const API_BASE = CONFIG_API_BASE;
export const UPLOADS_BASE = CONFIG_UPLOADS_BASE;

// Build a full URL for a stored file. Absolute URLs are returned as-is.
export function fileUrl(url) {
  if (!url) return null;
  return /^https?:/.test(url) ? url : UPLOADS_BASE + url;
}

let token = null;
let onAuthError = null;
export function setOnAuthError(fn) { onAuthError = fn; }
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
  if (!res.ok) {
    if (token && (res.status === 401 || (res.status === 403 && data?.error === 'Account is blocked'))) {
      setToken(null);
      if (onAuthError) onAuthError(data?.error || 'Session expired');
    }
    const err = new Error((data && data.error) || res.statusText);
    err.data = data;
    err.code = data && data.code;
    throw err;
  }
  return data;
}

// Stable device id for the OTP check on a new phone.
export async function getDeviceId() {
  let id = await AsyncStorage.getItem('deviceId');
  if (!id) {
    id = 'dev-' + Math.random().toString(36).slice(2) + '-' + Date.now().toString(36);
    await AsyncStorage.setItem('deviceId', id);
  }
  return id;
}

export function apiForm(path, formData) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', API_BASE + path);
    if (token) xhr.setRequestHeader('Authorization', 'Bearer ' + token);
    xhr.onload = () => {
      let data = null;
      try { data = xhr.responseText ? JSON.parse(xhr.responseText) : null; } catch (e) { data = xhr.responseText; }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data);
      } else {
        if (token && (xhr.status === 401 || (xhr.status === 403 && data?.error === 'Account is blocked'))) {
          setToken(null);
          if (onAuthError) onAuthError(data?.error || 'Session expired');
        }
        reject(new Error((data && data.error) || xhr.statusText || `Upload failed (${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new Error('Network request failed'));
    xhr.send(formData);
  });
}