import React, { useState, useEffect } from 'react';
import { showAlert } from '../alert';
import { View, Text, TouchableOpacity, StyleSheet, Platform, Linking, ActivityIndicator, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';

// Build a short, readable area name from the reverse-geocode result.
function shortArea(data) {
  const a = data?.address || {};
  const parts = [
    a.neighbourhood || a.suburb || a.village || a.hamlet || a.residential || a.road,
    a.city || a.town || a.municipality || a.county || a.state_district || a.state,
  ].filter(Boolean);
  const uniq = [...new Set(parts)];
  if (uniq.length) return uniq.join(', ');
  return data?.display_name || null;
}

async function reverseGeocode(lat, lng) {
  const url = 'https://nominatim.openstreetmap.org/reverse?format=json&addressdetails=1&lat=' + lat + '&lon=' + lng;
  try {
    const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
    const data = await res.json();
    return shortArea(data);
  } catch (e) {
    return null;
  }
}

async function getDevicePosition() {
  if (Platform.OS === 'web') {
    return await new Promise((resolve, reject) => {
      if (!navigator.geolocation) { reject(new Error('Geolocation not supported')); return; }
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        (err) => reject(err),
        { enableHighAccuracy: true, timeout: 15000 }
      );
    });
  }
  const perm = await Location.requestForegroundPermissionsAsync();
  if (perm.status !== 'granted') throw new Error('Location permission denied');
  const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  return { lat: pos.coords.latitude, lng: pos.coords.longitude };
}

// Area name is fetched automatically from the device location. No manual typing.
export default function LocationPicker({ label, lat, lng, onChange, t }) {
  const [area, setArea] = useState(label || '');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const curLat = (lat != null && lat !== '' && !isNaN(Number(lat))) ? Number(lat) : null;
  const curLng = (lng != null && lng !== '' && !isNaN(Number(lng))) ? Number(lng) : null;

  async function detect(showAlert) {
    setBusy(true);
    setFailed(false);
    try {
      const pos = await getDevicePosition();
      const name = (await reverseGeocode(pos.lat, pos.lng)) || area || label || (t ? t('nearbyArea') : 'Nearby area');
      setArea(name);
      onChange({ label: name, lat: pos.lat, lng: pos.lng });
    } catch (e) {
      setFailed(true);
      if (showAlert) showAlert('Location', e.message || 'Could not get location');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    detect(false);
  }, []);

  useEffect(() => {
    if (label && label !== area) setArea(label);
  }, [label]);

  const mapSrc = (curLat != null && curLng != null)
    ? 'https://maps.google.com/maps?q=' + curLat + ',' + curLng + '&z=14&output=embed'
    : null;

  const statusText = busy
    ? (t ? t('areaDetecting') : 'Detecting area from your location…')
    : failed
      ? (t ? t('areaFetchFailed') : 'Could not fetch area. Tap refresh to try again.')
      : (t ? t('areaFetched') : 'Fetched from your location');

  return (
    <View>
      <Text style={styles.label}>{t ? t('areaName') : 'Area name'}</Text>
      <View style={styles.areaCard}>
        <View style={styles.areaIco}>
          <Ionicons name="location" size={18} color="#2E9B4F" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.areaName} numberOfLines={2}>
            {busy && !area ? (t ? t('nearbyArea') : 'Nearby area') : (area || (t ? t('nearbyArea') : 'Nearby area'))}
          </Text>
          <Text style={[styles.areaSub, failed && { color: '#C0392B' }]} numberOfLines={2}>{statusText}</Text>
        </View>
        <TouchableOpacity
          style={styles.refreshBtn}
          onPress={() => detect(true)}
          disabled={busy}
          accessibilityLabel={t ? t('refreshLocation') : 'Refresh location'}
        >
          {busy ? <ActivityIndicator color="#fff" size="small" /> : <Ionicons name="refresh" size={18} color="#fff" />}
        </TouchableOpacity>
      </View>

      {Platform.OS === 'web' && mapSrc ? (
        <View style={styles.mapWrap}>
          <iframe title="map" src={mapSrc} style={{ width: '100%', height: '100%', border: 0 }} loading="lazy" />
        </View>
      ) : null}

      {Platform.OS !== 'web' && mapSrc ? (
        <TouchableOpacity style={styles.openMapBtn} onPress={() => Linking.openURL('https://www.google.com/maps?q=' + curLat + ',' + curLng)}>
          <Ionicons name="map-outline" size={16} color="#2E9B4F" />
          <Text style={styles.openMapText}>Open in Google Maps</Text>
        </TouchableOpacity>
      ) : null}

      {curLat != null && curLng != null ? (
        <Text style={styles.coords}>{Number(curLat).toFixed(5)}, {Number(curLng).toFixed(5)}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontWeight: '800', marginTop: 10, marginBottom: 5, color: '#5F6F63', fontSize: 10.5, textTransform: 'uppercase', letterSpacing: 0.4 },
  areaCard: {
    flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.4, borderColor: '#E3EAE0',
    borderRadius: 12, padding: 10, backgroundColor: '#F7FBF5',
  },
  areaIco: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#EAF6EA', alignItems: 'center', justifyContent: 'center' },
  areaName: { fontSize: 14, fontWeight: '800', color: '#1C2B20' },
  areaSub: { fontSize: 10.5, color: '#5F6F63', marginTop: 2, fontWeight: '600' },
  refreshBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#2E9B4F', alignItems: 'center', justifyContent: 'center' },
  mapWrap: { marginTop: 10, height: 180, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: '#E3EAE0' },
  openMapBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, padding: 10 },
  openMapText: { color: '#2E9B4F', fontWeight: '800', fontSize: 12.5 },
  coords: { marginTop: 6, fontSize: 10.5, color: '#5F6F63', fontWeight: '600' },
});
