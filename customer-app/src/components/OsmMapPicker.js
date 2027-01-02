import React, { useEffect, useMemo } from 'react';
import { View, StyleSheet, Platform } from 'react-native';

const WebView = Platform.OS !== 'web' ? require('react-native-webview').WebView : null;

function buildMapHtml(lat, lng) {
  const safeLat = Number.isFinite(Number(lat)) ? Number(lat) : 21.209;
  const safeLng = Number.isFinite(Number(lng)) ? Number(lng) : 81.378;
  return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; }
    .hint {
      position: fixed; top: 8px; left: 50%; transform: translateX(-50%);
      z-index: 999; background: rgba(27,42,35,0.85); color: #fff;
      font: 600 11px system-ui, sans-serif; padding: 5px 10px; border-radius: 999px;
      pointer-events: none; white-space: nowrap;
    }
  </style>
</head>
<body>
  <div class="hint">Tap map or drag pin to exact spot</div>
  <div id="map"></div>
  <script>
    var map = L.map('map').setView([${safeLat}, ${safeLng}], 15);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);
    var marker = L.marker([${safeLat}, ${safeLng}], { draggable: true }).addTo(map);

    function emit(ll) {
      var msg = JSON.stringify({ type: 'pin', lat: ll.lat, lng: ll.lng });
      if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(msg);
      else if (window.parent) window.parent.postMessage(msg, '*');
    }
    marker.on('dragend', function () { emit(marker.getLatLng()); });
    map.on('click', function (e) {
      marker.setLatLng(e.latlng);
      emit(e.latlng);
    });
  </script>
</body>
</html>`;
}

export default function OsmMapPicker({ lat, lng, onPick, height = 220 }) {
  const html = useMemo(() => buildMapHtml(lat, lng), [lat, lng]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    function onMsg(ev) {
      try {
        const d = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
        if (d && d.type === 'pin' && Number.isFinite(d.lat) && Number.isFinite(d.lng)) {
          onPick(d.lat, d.lng);
        }
      } catch (e) { /* ignore */ }
    }
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [onPick]);

  if (Platform.OS === 'web') {
    return (
      <View style={[styles.wrap, { height }]}>
        <iframe title="osm-map" srcDoc={html} style={{ width: '100%', height: '100%', border: 0 }} />
      </View>
    );
  }

  return (
    <View style={[styles.wrap, { height }]}>
      <WebView
        source={{ html }}
        style={{ flex: 1 }}
        javaScriptEnabled
        domStorageEnabled
        nestedScrollEnabled
        onMessage={(ev) => {
          try {
            const d = JSON.parse(ev.nativeEvent.data);
            if (d && d.type === 'pin' && Number.isFinite(d.lat) && Number.isFinite(d.lng)) {
              onPick(d.lat, d.lng);
            }
          } catch (e) { /* ignore */ }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 10,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1.4,
    borderColor: '#E3EAE0',
    backgroundColor: '#F4F6F1',
  },
});
