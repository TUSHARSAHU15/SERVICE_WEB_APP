import React, { useState, useEffect } from 'react';
import { showAlert } from '../alert';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Platform, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { api } from '../api';
import OsmMapPicker from './OsmMapPicker';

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
  const url = `https://nominatim.openstreetmap.org/reverse?format=json&addressdetails=1&lat=${lat}&lon=${lng}`;
  try {
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    const data = await res.json();
    const label = shortArea(data);
    if (label) return label;
  } catch (e) { /* fall through to native geocoder */ }

  if (Platform.OS !== 'web') {
    try {
      const [place] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
      if (place) {
        const parts = [place.subregion || place.district || place.street, place.city || place.region].filter(Boolean);
        if (parts.length) return [...new Set(parts)].join(', ');
      }
    } catch (e) { /* ignore */ }
  }
  return null;
}

async function searchAndResolveLocation(query) {
  if (Platform.OS !== 'web' && !/^https?:\/\//i.test(query)) {
    try {
      const geo = await Location.geocodeAsync(query);
      if (geo && geo.length) {
        const { latitude, longitude } = geo[0];
        let label = query;
        try {
          const [place] = await Location.reverseGeocodeAsync({ latitude, longitude });
          if (place) {
            const parts = [place.subregion || place.district || place.street, place.city || place.region].filter(Boolean);
            if (parts.length) label = [...new Set(parts)].join(', ');
          }
        } catch (e) { /* keep query as label */ }
        return { label, lat: latitude, lng: longitude };
      }
    } catch (e) { /* fall through to backend search */ }
  }

  const items = await api(`/shops/resolve-location?q=${encodeURIComponent(query)}`);
  if (Array.isArray(items) && items.length) return items[0];
  throw new Error('Location not found. Try adding your city or pincode.');
}

async function getDevicePosition() {
  if (Platform.OS === 'web') {
    return await new Promise((resolve, reject) => {
      if (!navigator.geolocation) { reject(new Error('Geolocation not supported')); return; }
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        (err) => reject(err),
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      );
    });
  }
  const perm = await Location.requestForegroundPermissionsAsync();
  if (perm.status !== 'granted') throw new Error('Location permission denied');
  const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  return { lat: pos.coords.latitude, lng: pos.coords.longitude };
}

export async function detectCurrentLocation() {
  const pos = await getDevicePosition();
  const label = await reverseGeocode(pos.lat, pos.lng);
  return { label: label || 'Nearby area', lat: pos.lat, lng: pos.lng };
}

export default function LocationPicker({ label, lat, lng, onChange, t, autoDetect = true }) {
  const [area, setArea] = useState(label || '');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [showMap, setShowMap] = useState(false);

  const curLat = (lat != null && lat !== '' && !isNaN(Number(lat))) ? Number(lat) : null;
  const curLng = (lng != null && lng !== '' && !isNaN(Number(lng))) ? Number(lng) : null;

  async function detect(showErr) {
    setBusy(true);
    setFailed(false);
    try {
      const pos = await getDevicePosition();
      const name = (await reverseGeocode(pos.lat, pos.lng)) || area || label || (t ? t('nearbyArea') : 'Nearby area');
      setArea(name);
      onChange({ label: name, lat: pos.lat, lng: pos.lng });
    } catch (e) {
      setFailed(true);
      if (showErr) showAlert('Location', e.message || 'Could not get location. Paste a Google Maps link below.');
    } finally {
      setBusy(false);
    }
  }

  async function applySearch() {
    const q = query.trim();
    if (!q) return showAlert('Location', 'Enter a city, area or pincode');
    setSearching(true);
    try {
      const item = await searchAndResolveLocation(q);
      setArea(item.label);
      setQuery('');
      setFailed(false);
      onChange({ label: item.label, lat: item.lat, lng: item.lng, autoSave: true });
    } catch (e) {
      showAlert('Location', e.message || 'Location not found');
    } finally {
      setSearching(false);
    }
  }

  async function handleMapPick(pickedLat, pickedLng) {
    setFailed(false);
    const name = (await reverseGeocode(pickedLat, pickedLng)) || (t ? t('nearbyArea') : 'Selected spot');
    setArea(name);
    onChange({ label: name, lat: pickedLat, lng: pickedLng });
  }

  useEffect(() => {
    if (autoDetect && (curLat == null || curLng == null)) detect(false);
  }, []);

  useEffect(() => {
    if (label && label !== area) setArea(label);
  }, [label]);

  const statusText = busy
    ? (t ? t('areaDetecting') : 'Detecting area from your location…')
    : failed
      ? (t ? t('areaFetchFailed') : 'Could not detect GPS. Search or pick on map.')
      : (t ? t('areaFetched') : 'Location selected');

  return (
    <View>
      <TouchableOpacity style={styles.gpsBtn} onPress={() => detect(true)} disabled={busy}>
        {busy ? <ActivityIndicator color="#fff" size="small" /> : <Ionicons name="locate" size={18} color="#fff" />}
        <Text style={styles.gpsBtnText}>{busy ? 'Detecting your location…' : 'Use Current GPS Location'}</Text>
      </TouchableOpacity>

      <Text style={styles.label}>Or search city, area or pincode</Text>
      <View style={styles.searchRow}>
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder="e.g. Sector 10 Bhilai, or 490006"
          placeholderTextColor="#8B978E"
          autoCapitalize="words"
          returnKeyType="search"
          onSubmitEditing={applySearch}
        />
        <TouchableOpacity style={styles.searchBtn} onPress={applySearch} disabled={searching}>
          {searching ? <ActivityIndicator color="#fff" size="small" /> : <Ionicons name="search" size={17} color="#fff" />}
        </TouchableOpacity>
      </View>

      <Text style={styles.label}>{t ? t('areaName') : 'Selected Area'}</Text>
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
      </View>

      <TouchableOpacity style={styles.mapToggleBtn} onPress={() => setShowMap((v) => !v)}>
        <Ionicons name="map-outline" size={16} color="#2E9B4F" />
        <Text style={styles.openMapText}>{showMap ? 'Hide Interactive Map' : 'Pick Exact Spot on Map (OpenStreetMap)'}</Text>
        <Ionicons name={showMap ? 'chevron-up' : 'chevron-down'} size={16} color="#2E9B4F" />
      </TouchableOpacity>

      {showMap ? (
        <OsmMapPicker lat={curLat} lng={curLng} onPick={handleMapPick} height={220} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gpsBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: '#2E9B4F', borderRadius: 14, paddingVertical: 13, marginTop: 2,
  },
  gpsBtnText: { color: '#fff', fontSize: 13.5, fontWeight: '900' },
  label: { fontWeight: '800', marginTop: 16, marginBottom: 7, color: '#5F6F63', fontSize: 10.5, textTransform: 'uppercase', letterSpacing: 0.4 },
  searchRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  searchInput: {
    flex: 1, height: 42, borderWidth: 1.4, borderColor: '#E3EAE0', borderRadius: 12,
    paddingHorizontal: 12, backgroundColor: '#fff', fontSize: 13.5, color: '#1C2B20',
  },
  searchBtn: { width: 42, height: 42, borderRadius: 12, backgroundColor: '#F58220', alignItems: 'center', justifyContent: 'center' },
  resultsBox: {
    marginTop: 8, maxHeight: 180, borderWidth: 1, borderColor: '#E3EAE0', borderRadius: 12,
    backgroundColor: '#fff', overflow: 'hidden',
  },
  resultRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: '#F0F3ED',
  },
  resultText: { flex: 1, fontSize: 12.5, color: '#1C2B20', fontWeight: '600' },
  areaCard: {
    flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.4, borderColor: '#E3EAE0',
    borderRadius: 12, padding: 10, backgroundColor: '#F7FBF5',
  },
  areaIco: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#EAF6EA', alignItems: 'center', justifyContent: 'center' },
  areaName: { fontSize: 14, fontWeight: '800', color: '#1C2B20' },
  areaSub: { fontSize: 10.5, color: '#5F6F63', marginTop: 2, fontWeight: '600' },
  refreshBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#2E9B4F', alignItems: 'center', justifyContent: 'center' },
  mapToggleBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    marginTop: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12,
    backgroundColor: '#EAF6EA', borderWidth: 1, borderColor: '#C4E0BE',
  },
  openMapText: { color: '#1F7A3B', fontWeight: '800', fontSize: 12.5 },
  coords: { marginTop: 6, fontSize: 10.5, color: '#5F6F63', fontWeight: '600' },
});
