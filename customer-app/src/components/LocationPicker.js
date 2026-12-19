import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Platform, Linking, ActivityIndicator, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';

async function geocodeArea(name) {
  const url = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(name);
  const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
  const data = await res.json();
  if (!Array.isArray(data) || data.length === 0) return null;
  const r = data[0];
  return { lat: parseFloat(r.lat), lng: parseFloat(r.lon), label: r.display_name || name };
}

async function reverseGeocode(lat, lng) {
  const url = 'https://nominatim.openstreetmap.org/reverse?format=json&lat=' + lat + '&lon=' + lng;
  try {
    const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
    const data = await res.json();
    return data?.display_name || null;
  } catch (e) {
    return null;
  }
}

export default function LocationPicker({ label, lat, lng, onChange, t }) {
  const [area, setArea] = useState(label || '');
  const [busy, setBusy] = useState(false);
  useEffect(() => { setArea(label || ''); }, [label]);
  const curLat = (lat != null && lat !== '' && !isNaN(Number(lat))) ? Number(lat) : null;
  const curLng = (lng != null && lng !== '' && !isNaN(Number(lng))) ? Number(lng) : null;

  async function searchArea() {
    const name = area.trim();
    if (!name) return;
    setBusy(true);
    try {
      const r = await geocodeArea(name);
      if (!r) { Alert.alert('Error', 'Area not found'); return; }
      setArea(r.label);
      onChange({ label: r.label, lat: r.lat, lng: r.lng });
    } catch (e) { Alert.alert('Error', e.message); }
    finally { setBusy(false); }
  }

  async function useCurrent() {
    setBusy(true);
    try {
      let la, lo;
      if (Platform.OS === 'web') {
        await new Promise((resolve, reject) => {
          if (!navigator.geolocation) { reject(new Error('Geolocation not supported')); return; }
          navigator.geolocation.getCurrentPosition(
            (pos) => { la = pos.coords.latitude; lo = pos.coords.longitude; resolve(); },
            (err) => reject(err),
            { enableHighAccuracy: true, timeout: 15000 }
          );
        });
      } else {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.status !== 'granted') throw new Error('Location permission denied');
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        la = pos.coords.latitude; lo = pos.coords.longitude;
      }
      const name = (await reverseGeocode(la, lo)) || 'My area';
      setArea(name);
      onChange({ label: name, lat: la, lng: lo });
    } catch (e) { Alert.alert('Error', e.message || 'Could not get location'); }
    finally { setBusy(false); }
  }

  const mapSrc = (curLat != null && curLng != null)
    ? 'https://maps.google.com/maps?q=' + curLat + ',' + curLng + '&z=14&output=embed'
    : null;

  return (
    <View>
      <Text style={styles.label}>{t ? t('areaName') : 'Area name'}</Text>
      <View style={styles.row}>
        <TextInput
          style={[styles.input, { flex: 1 }]}
          value={area}
          onChangeText={setArea}
          placeholder={t ? t('nearbyArea') : 'Area'}
          onSubmitEditing={searchArea}
        />
        <TouchableOpacity style={styles.btn} onPress={searchArea} disabled={busy}>
          {busy ? <ActivityIndicator color="#fff" size="small" /> : <Ionicons name="search" size={16} color="#fff" />}
        </TouchableOpacity>
      </View>
      <TouchableOpacity style={styles.currentBtn} onPress={useCurrent} disabled={busy}>
        <Ionicons name="locate" size={16} color="#fff" />
        <Text style={styles.currentBtnText}>{t ? t('useCurrentLocation') : 'Use current location'}</Text>
      </TouchableOpacity>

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
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: { borderWidth: 1.4, borderColor: '#E3EAE0', borderRadius: 12, padding: 11, backgroundColor: '#fff', color: '#1C2B20', fontSize: 13.5 },
  btn: { width: 42, height: 42, borderRadius: 12, backgroundColor: '#2E9B4F', alignItems: 'center', justifyContent: 'center' },
  currentBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 8, height: 42, borderRadius: 12, backgroundColor: '#F58220' },
  currentBtnText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  mapWrap: { marginTop: 10, height: 180, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: '#E3EAE0' },
  openMapBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, padding: 10 },
  openMapText: { color: '#2E9B4F', fontWeight: '800', fontSize: 12.5 },
  coords: { marginTop: 6, fontSize: 10.5, color: '#5F6F63', fontWeight: '600' },
});
