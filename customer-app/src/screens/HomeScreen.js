import React, { useEffect, useRef, useState, useCallback } from 'react';
import { showAlert } from '../alert';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator,
  ScrollView, Modal, Alert, Platform, KeyboardAvoidingView, RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api';
import { useLang } from '../i18n';
import { useFocusEffect } from '@react-navigation/native';
import { colors, headerGradient } from '../theme';
import { loadLocation, saveLocation } from '../location';
import { serviceIcon, toneAt } from '../icons';
import LocationPicker, { detectCurrentLocation } from '../components/LocationPicker';
import { BrandMark, Wordmark } from '../components/BrandLogo';
import BottomNav from '../components/BottomNav';
import NotificationBell from '../components/NotificationBell';
import { GradientButton, InfoStrip } from '../components/UI';
import { Reveal, PressScale, Pulse } from '../components/Anim';

const RANGE_OPTIONS = [1, 2, 5, 10, 20, 50];

export default function HomeScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { t, lang } = useLang();
  const [shops, setShops] = useState([]);
  const [categories, setCategories] = useState([]);
  const [q, setQ] = useState('');
  const [qSubmitted, setQSubmitted] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [loading, setLoading] = useState(false);
  const [location, setLocation] = useState(null);
  const [editOpen, setEditOpen] = useState(false);
  const [locLabel, setLocLabel] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [radius, setRadius] = useState('20');
  const [pendingRange, setPendingRange] = useState(20);
  const [detectingLoc, setDetectingLoc] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const autoDetectTried = useRef(false);

  async function refreshLocation() {
    let loc = await loadLocation();
    const needsDetect = loc.lat == null || loc.lng == null || !loc.label || loc.label === 'My area' || loc.label === 'Nearby area';
    if (needsDetect && !autoDetectTried.current) {
      autoDetectTried.current = true;
      setDetectingLoc(true);
      try {
        const detected = await detectCurrentLocation();
        loc = await saveLocation({ ...loc, label: detected.label, lat: detected.lat, lng: detected.lng });
        api('/auth/profile', {
          method: 'PUT',
          body: JSON.stringify({ locationLabel: loc.label, latitude: loc.lat, longitude: loc.lng, radiusKm: loc.radiusKm }),
        }).catch(() => {});
      } catch (e) { /* user denied or GPS unavailable; keep default */ }
      finally { setDetectingLoc(false); }
    }
    setLocation(loc);
    setLocLabel(loc.label || '');
    setRadius(String(loc.radiusKm ?? 20));
    setLat(loc.lat != null ? String(loc.lat) : '');
    setLng(loc.lng != null ? String(loc.lng) : '');
    setPendingRange(Math.round(loc.radiusKm ?? 20));
  }

  useFocusEffect(useCallback(() => {
    refreshLocation();
    api('/shops/categories').then(setCategories).catch(() => {});
  }, []));

  async function loadShops(catId, loc, query) {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query) params.set('q', query);
      if (catId) params.set('categoryId', catId);
      if (loc && loc.lat != null && loc.lng != null) {
        params.set('lat', loc.lat);
        params.set('lng', loc.lng);
        if (loc.radiusKm != null) params.set('radius', loc.radiusKm);
      }
      const data = await api('/shops?' + params.toString());
      setShops(data);
    } catch (e) { showAlert('Error', e.message); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    if (!location) return;
    if (categoryId || qSubmitted) loadShops(categoryId, location, qSubmitted ? q.trim() : '');
  }, [categoryId, location, qSubmitted]);

  const showResults = !!(categoryId || qSubmitted);
  const selectedCat = categories.find(c => c.id === categoryId);
  const catName = selectedCat ? (lang === 'hi' && selectedCat.nameHi ? selectedCat.nameHi : selectedCat.name) : '';

  function openModal() {
    setLocLabel(location?.label || '');
    setLat(location?.lat != null ? String(location.lat) : '');
    setLng(location?.lng != null ? String(location.lng) : '');
    setRadius(String(location?.radiusKm ?? 20));
    setPendingRange(Math.round(location?.radiusKm || 20));
    setEditOpen(true);
  }

  async function saveLoc(override) {
    const km = parseFloat(radius) || 20;
    const rawLabel = override?.label !== undefined ? override.label : locLabel;
    const rawLat = override?.lat !== undefined ? override.lat : lat;
    const rawLng = override?.lng !== undefined ? override.lng : lng;
    const parsedLat = rawLat !== '' && rawLat != null && !isNaN(parseFloat(rawLat)) ? parseFloat(rawLat) : null;
    const parsedLng = rawLng !== '' && rawLng != null && !isNaN(parseFloat(rawLng)) ? parseFloat(rawLng) : null;
    const v = await saveLocation({
      label: String(rawLabel || '').trim() || 'Nearby area',
      lat: parsedLat,
      lng: parsedLng,
      radiusKm: km,
    });
    api('/auth/profile', {
      method: 'PUT',
      body: JSON.stringify({ locationLabel: v.label, latitude: v.lat, longitude: v.lng, radiusKm: v.radiusKm }),
    }).catch(() => {});
    setLocation(v);
    setPendingRange(Math.round(v.radiusKm));
    setEditOpen(false);
    loadShops(categoryId, v, qSubmitted ? q.trim() : '');
  }

  async function applyRange() {
    const v = await saveLocation({ ...(location || {}), radiusKm: pendingRange });
    setLocation(v);
    api('/auth/profile', {
      method: 'PUT',
      body: JSON.stringify({ radiusKm: v.radiusKm }),
    }).catch(() => {});
  }

  async function onRefresh() {
    setRefreshing(true);
    try {
      await api('/shops/categories').then(setCategories).catch(() => {});
      if (categoryId || qSubmitted) await loadShops(categoryId, location, qSubmitted ? q.trim() : '');
    } finally { setRefreshing(false); }
  }

  function submitSearch() {
    const query = q.trim();
    if (!query) { setQSubmitted(false); return; }
    setCategoryId('');
    setQSubmitted(true);
  }

  function selectCategory(id) {
    setQ('');
    setQSubmitted(false);
    setCategoryId(id);
  }

  function closeResults() {
    setCategoryId('');
    setQSubmitted(false);
    setQ('');
    setShops([]);
  }

  function renderShopCard(s, i) {
    const tone = toneAt(i);
    const cat = s.category || selectedCat;
    const kmTxt = s.distance != null ? t('kmAway', { km: Number(s.distance).toFixed(1) }) : (s.address || t('nearby'));
    const open = s.isActive && !s.temporarilyClosed;
    return (
      <Reveal key={s.id} delay={Math.min(i, 7) * 60} from="up">
      <PressScale style={styles.shopCard} onPress={() => navigation.navigate('ShopDetail', { shopId: s.id })} activeScale={0.98}>
        <View style={[styles.shopIco, { backgroundColor: tone.circleBg }]}>
          <Ionicons name={serviceIcon(cat)} size={22} color={tone.ico} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.shopName} numberOfLines={1}>{s.name}</Text>
          <View style={styles.metaRow}>
            <Ionicons name="location" size={12} color={colors.green} />
            <Text style={styles.shopMeta} numberOfLines={1}> {kmTxt}</Text>
          </View>
          <View style={styles.metaRow}>
            <Ionicons name="star" size={12} color={colors.yellow} />
            <Text style={styles.shopMeta}>
              {' '}{Number(s.rating || 0).toFixed(1)} · {s.reviewCount ? t('reviewsCount', { count: s.reviewCount }) : t('noReviewsYet')}
            </Text>
          </View>
          <View style={styles.tagsRow}>
            <View style={[styles.tag, { backgroundColor: open ? colors.greenSoft : '#FDECEC' }]}>
              <Text style={[styles.tagText, { color: open ? colors.greenDeep : colors.red }]}>{open ? t('openNow') : t('closedNow')}</Text>
            </View>
            {s.isApproved ? (
              <View style={styles.tag}><Text style={styles.tagText}># {t('verifiedPartner')}</Text></View>
            ) : null}
          </View>
        </View>
      </PressScale>
      </Reveal>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.orange]} />}
      >
        {!showResults ? (
          <View style={[styles.page, Platform.OS !== 'web' && { paddingTop: Math.max(insets.top + 8, 16) }]}>
            <Reveal from="up">
            <View style={styles.topRow}>
              <PressScale style={styles.locBtn} onPress={openModal} activeScale={0.97}>
                <View style={styles.locCircle}>
                  <Ionicons name="location" size={19} color={colors.green} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.locTitle} numberOfLines={1}>
                    {detectingLoc ? 'Detecting location…' : (location?.label || t('nearbyArea'))}
                  </Text>
                  <Text style={styles.locSub} numberOfLines={1}>Tap to change area</Text>
                </View>
              </PressScale>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <NotificationBell navigation={navigation} />
                <PressScale style={styles.radiusBadge} onPress={openModal} activeScale={0.94}>
                  <Text style={styles.radiusBadgeNum}>{Math.round(location?.radiusKm || 20)} KM</Text>
                  <View style={styles.radiusBadgeRow}>
                    <Text style={styles.radiusBadgeText}>{t('takSeva')}</Text>
                    <Ionicons name="shield-checkmark" size={10} color="#fff" />
                  </View>
                </PressScale>
              </View>
            </View>
            </Reveal>

            <Reveal delay={90} from="zoom" style={styles.brandCenter}>
              <Pulse min={0.98} max={1.02} duration={1600}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <BrandMark size={46} />
                  <Wordmark size={31} />
                </View>
              </Pulse>
            </Reveal>

            <Reveal delay={150} from="up">
            <View style={styles.searchbar}>
              <Ionicons name="search" size={18} color="#8B978E" />
              <TextInput
                style={styles.searchInput}
                placeholder={t('searchWork')}
                placeholderTextColor="#8B978E"
                value={q}
                onChangeText={setQ}
                returnKeyType="search"
                onSubmitEditing={submitSearch}
              />
              {q ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <TouchableOpacity onPress={() => setQ('')}>
                    <Ionicons name="close-circle" size={18} color="#B4BDB6" />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.searchGoBtn} onPress={submitSearch}>
                    <Ionicons name="arrow-forward" size={15} color="#fff" />
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>
            </Reveal>

            <Reveal delay={230} from="up">
            <LinearGradient colors={['#F7941D', '#F58220', '#F0A22B']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.promo}>
              <View style={styles.promoIco}>
                <Ionicons name="construct" size={20} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.promoTitle}>{t('promoTitle', { area: location?.label || '', km: Math.round(location?.radiusKm || 20) })}</Text>
                <Text style={styles.promoSub}>{t('promoSub')}</Text>
              </View>
            </LinearGradient>
            </Reveal>

            <Reveal delay={300} from="up" style={styles.secHead}>
              <Text style={styles.secTitle}>{t('ourServices')}</Text>
              <Text style={styles.secRight}>{categories.length} {t('services')}</Text>
            </Reveal>

            <View style={styles.grid}>
              {categories.map((c, i) => {
                const tone = toneAt(i);
                const primary = lang === 'hi' && c.nameHi ? c.nameHi : c.name;
                const secondary = lang === 'hi' ? c.name : c.nameHi;
                return (
                  <Reveal key={c.id} delay={340 + i * 60} from="zoom" style={styles.svcWrap}>
                  <PressScale
                    style={[styles.svcCard, { backgroundColor: tone.bg, borderColor: tone.border }]}
                    activeScale={0.95}
                    onPress={() => selectCategory(c.id)}
                  >
                    <View style={[styles.svcIcoTile, { backgroundColor: tone.icoBg }]}>
                      <Ionicons name={serviceIcon(c)} size={27} color={tone.ico} />
                    </View>
                    <Text style={styles.svcName} numberOfLines={1}>{primary}</Text>
                    {secondary ? <Text style={styles.svcSub} numberOfLines={1}>{secondary}</Text> : null}
                  </PressScale>
                  </Reveal>
                );
              })}
              {categories.length === 0 && !loading ? (
                <Text style={styles.emptyText}>{t('noData')}</Text>
              ) : null}
            </View>
          </View>
        ) : (
          <View style={[styles.page, Platform.OS !== 'web' && { paddingTop: Math.max(insets.top + 8, 16) }]}>
            <Reveal from="right">
            <View style={styles.catHeader}>
              <TouchableOpacity style={styles.backCircle} onPress={closeResults}>
                <Ionicons name="arrow-back" size={20} color={colors.ink} />
              </TouchableOpacity>
              <View style={{ flex: 1 }}>
                <Text style={styles.catTitle} numberOfLines={1}>
                  {selectedCat
                    ? `${selectedCat.name}${selectedCat.nameHi ? ' - ' + selectedCat.nameHi : ''}`
                    : t('searchFor', { q: q.trim() })}
                </Text>
                <Text style={styles.catSub}>{t('availableInRange', { count: shops.length, km: Math.round(location?.radiusKm || 20) })}</Text>
              </View>
            </View>
            </Reveal>

            <Reveal delay={60} from="up">
            <PressScale style={styles.locBar} onPress={openModal} activeScale={0.98}>
              <Ionicons name="location" size={17} color={colors.green} />
              <Text style={styles.locBarText} numberOfLines={1}>{location?.label || t('nearbyArea')}</Text>
              <Ionicons name="chevron-forward" size={16} color="#B4BDB6" />
            </PressScale>
            </Reveal>

            <Reveal delay={110} from="up">
            <View style={styles.rangeCard}>
              <View style={styles.rangeHead}>
                <Ionicons name="locate" size={22} color={colors.green} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rangeTitle}>{t('rangeTitle')}</Text>
                  <Text style={styles.rangeSub}>{t('rangeSub')}</Text>
                </View>
              </View>
              <View style={styles.chipRow}>
                {RANGE_OPTIONS.map(km => {
                  const active = pendingRange === km;
                  return (
                    <TouchableOpacity
                      key={km}
                      style={[styles.rangeChip, active && styles.rangeChipActive]}
                      onPress={() => setPendingRange(km)}
                    >
                      <Text style={[styles.rangeChipText, active && styles.rangeChipTextActive]}>{km} KM</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <View style={styles.rangeRow}>
                <View style={styles.rangeDisplay}>
                  <Text style={styles.rangeDisplayNum}>{pendingRange} KM</Text>
                </View>
                <TouchableOpacity style={styles.showBtn} onPress={applyRange}>
                  <Text style={styles.showBtnText}>{t('show')}</Text>
                </TouchableOpacity>
              </View>
            </View>
            </Reveal>

            <Reveal delay={180} from="up">
            <InfoStrip text={t('rangeInfo', { km: Math.round(location?.radiusKm || 20) })} style={{ marginBottom: 6 }} />
            </Reveal>

            <Reveal delay={220} from="up" style={styles.countRow}>
              <Text style={styles.countTitle}>
                {selectedCat
                  ? t('categoryInRange', { count: shops.length, cat: catName, km: Math.round(location?.radiusKm || 20) })
                  : t('availableInRange', { count: shops.length, km: Math.round(location?.radiusKm || 20) })}
              </Text>
              <Text style={styles.countRight}>{shops.length} {t('available')}</Text>
            </Reveal>

            {loading ? (
              <ActivityIndicator style={{ marginTop: 26 }} color={colors.orange} />
            ) : shops.length === 0 ? (
              <Reveal from="zoom">
              <View style={styles.emptyCard}>
                <View style={styles.emptyIco}>
                  <Ionicons name="construct-outline" size={28} color={colors.orange} />
                </View>
                <Text style={styles.emptyTitle}>{t('noShops')}</Text>
                <Text style={styles.emptyHint}>{t('noShopsHint')}</Text>
              </View>
              </Reveal>
            ) : shops.map((s, i) => renderShopCard(s, i))}

            <Reveal delay={280} from="up">
            <InfoStrip text={t('verifiedNote')} style={{ marginTop: 4 }} />
            </Reveal>
          </View>
        )}
      </ScrollView>

      <BottomNav navigation={navigation} active="home" />

      <Modal visible={editOpen} animationType="slide" transparent statusBarTranslucent onRequestClose={() => setEditOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
          <View style={[styles.modalSheet, Platform.OS !== 'web' && { paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
            <View style={styles.handle} />
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>{t('editLocation')}</Text>
              <TouchableOpacity onPress={() => setEditOpen(false)} style={styles.closeModalBtn}>
                <Ionicons name="close" size={20} color={colors.muted} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ flexGrow: 0 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 12 }}>
            <LocationPicker
              label={locLabel}
              lat={lat}
              lng={lng}
              autoDetect={false}
              onChange={({ label: l, lat: la, lng: lo, autoSave }) => {
                setLocLabel(l || '');
                setLat(la != null ? String(la) : '');
                setLng(lo != null ? String(lo) : '');
                if (autoSave) saveLoc({ label: l, lat: la, lng: lo });
              }}
              t={t}
            />
            <Text style={[styles.label, { marginTop: 16 }]}>{t('rangeKm')}</Text>
            <View style={[styles.chipRow, { gap: 8 }]}>
              {RANGE_OPTIONS.map(km => {
                const active = String(km) === String(radius);
                return (
                  <TouchableOpacity
                    key={km}
                    style={[styles.rangeChip, active && styles.rangeChipActive]}
                    onPress={() => setRadius(String(km))}
                  >
                    <Text style={[styles.rangeChipText, active && styles.rangeChipTextActive]}>{km} KM</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <GradientButton label={t('saveChanges')} onPress={saveLoc} style={{ marginTop: 20 }} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.cream },
  page: { paddingHorizontal: 14, paddingTop: 14 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  locBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9 },
  locCircle: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#EAF6EA', alignItems: 'center', justifyContent: 'center' },
  locTitle: { fontSize: 15, fontWeight: '900', color: colors.ink },
  locSub: { fontSize: 10.5, color: colors.muted, marginTop: 1 },
  radiusBadge: { backgroundColor: colors.green, borderRadius: 12, paddingHorizontal: 9, paddingVertical: 6, alignItems: 'center' },
  radiusBadgeNum: { color: '#fff', fontSize: 12.5, fontWeight: '900' },
  radiusBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  radiusBadgeText: { color: '#fff', fontSize: 9, fontWeight: '800' },
  brandCenter: { alignItems: 'center', marginTop: 12, marginBottom: 4 },
  searchbar: {
    flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, borderRadius: 14,
    backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line, paddingHorizontal: 12, marginTop: 10,
  },
  searchInput: { flex: 1, fontSize: 13.5, color: colors.ink, paddingVertical: 0 },
  searchGoBtn: { width: 28, height: 28, borderRadius: 9, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center' },
  promo: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, padding: 12, marginTop: 12 },
  promoIco: { width: 38, height: 38, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' },
  promoTitle: { color: '#fff', fontSize: 13, fontWeight: '900' },
  promoSub: { color: 'rgba(255,255,255,0.95)', fontSize: 10.5, marginTop: 2, lineHeight: 14 },
  secHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16, marginBottom: 10 },
  secTitle: { fontSize: 17.5, fontWeight: '900', color: colors.ink },
  secRight: { fontSize: 12, fontWeight: '800', color: colors.green },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  svcWrap: { width: '48.5%', marginBottom: 10 },
  svcCard: { width: '100%', alignItems: 'center', borderRadius: 18, borderWidth: 1.5, padding: 12 },
  svcIcoTile: { width: 54, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  svcName: { fontSize: 14.5, fontWeight: '900', color: colors.ink, marginTop: 8, textAlign: 'center' },
  svcSub: { fontSize: 10.5, color: colors.muted, marginTop: 1, textAlign: 'center' },
  emptyText: { color: colors.muted, fontSize: 12.5, paddingVertical: 18, width: '100%', textAlign: 'center' },
  catHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  backCircle: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  catTitle: { fontSize: 17, fontWeight: '900', color: colors.ink },
  catSub: { fontSize: 11, color: colors.muted, marginTop: 1 },
  locBar: {
    flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', borderRadius: 14,
    borderWidth: 1, borderColor: colors.line, paddingHorizontal: 12, paddingVertical: 11, marginBottom: 10,
  },
  locBarText: { flex: 1, fontSize: 13.5, fontWeight: '800', color: colors.ink },
  rangeCard: { backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 12, marginBottom: 10 },
  rangeHead: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  rangeTitle: { fontSize: 15, fontWeight: '900', color: colors.ink },
  rangeSub: { fontSize: 10.5, color: colors.muted, marginTop: 1 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 8 },
  rangeChip: { paddingHorizontal: 8, paddingVertical: 7, borderRadius: 10, backgroundColor: '#F4F6F1', borderWidth: 1, borderColor: colors.line },
  rangeChipActive: { backgroundColor: colors.green, borderColor: colors.green },
  rangeChipText: { fontSize: 11, fontWeight: '800', color: colors.ink },
  rangeChipTextActive: { color: '#fff' },
  rangeRow: { flexDirection: 'row', gap: 8, marginTop: 10, alignItems: 'center' },
  rangeDisplay: {
    flex: 1, height: 42, borderRadius: 12, borderWidth: 1.5, borderColor: '#CFE3C8', backgroundColor: colors.greenSoft,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12,
  },
  rangeDisplayNum: { fontSize: 14, fontWeight: '900', color: colors.greenDeep },
  showBtn: { height: 42, borderRadius: 12, backgroundColor: colors.green, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  showBtnText: { color: '#fff', fontSize: 13, fontWeight: '900' },
  countRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, marginBottom: 10, gap: 8 },
  countTitle: { flex: 1, fontSize: 14, fontWeight: '900', color: colors.ink },
  countRight: { fontSize: 11, fontWeight: '800', color: colors.green },
  shopCard: {
    flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: '#fff', borderRadius: 16,
    padding: 12, marginBottom: 10, borderWidth: 1, borderColor: colors.line,
    shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 5, elevation: 1,
  },
  shopIco: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  shopName: { fontSize: 14.5, fontWeight: '900', color: colors.ink },
  metaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 3 },
  shopMeta: { fontSize: 10.5, color: colors.muted, fontWeight: '600' },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 6 },
  tag: { backgroundColor: colors.greenSoft, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  tagText: { fontSize: 9, fontWeight: '800', color: colors.greenDeep },
  emptyCard: { backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 24, alignItems: 'center', marginBottom: 10 },
  emptyIco: { width: 58, height: 58, borderRadius: 29, backgroundColor: colors.orangeSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  emptyTitle: { fontSize: 14.5, fontWeight: '900', color: colors.ink },
  emptyHint: { fontSize: 11.5, color: colors.muted, marginTop: 4, textAlign: 'center' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalSheet: { width: '100%', backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24, maxHeight: '90%' },
  handle: { width: 42, height: 4, borderRadius: 2, backgroundColor: '#D9DFD4', alignSelf: 'center', marginBottom: 14 },
  modalHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  modalTitle: { fontSize: 18, fontWeight: '900', color: colors.ink },
  closeModalBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#F4F6F1', alignItems: 'center', justifyContent: 'center' },
  label: { fontWeight: '800', marginTop: 10, marginBottom: 5, color: colors.muted, fontSize: 10.5, textTransform: 'uppercase', letterSpacing: 0.4 },
  input: { borderWidth: 1.4, borderColor: colors.line, borderRadius: 12, padding: 11, backgroundColor: '#fff', color: colors.ink, fontSize: 13.5 },
});
