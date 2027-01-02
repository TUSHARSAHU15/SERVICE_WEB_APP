import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'app_location';
const DEFAULT = { label: 'Nearby area', lat: null, lng: null, radiusKm: 20 };

export async function loadLocation() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) {
      const v = JSON.parse(raw);
      return { ...DEFAULT, ...v, radiusKm: v?.radiusKm ?? DEFAULT.radiusKm };
    }
  } catch (e) {}
  return { ...DEFAULT };
}

export async function saveLocation(loc) {
  const v = { ...DEFAULT, ...(loc || {}) };
  await AsyncStorage.setItem(KEY, JSON.stringify(v));
  return v;
}

export const DEFAULT_LOCATION = DEFAULT;
