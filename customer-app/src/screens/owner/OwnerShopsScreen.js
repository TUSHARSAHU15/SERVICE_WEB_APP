import React, { useEffect, useState } from 'react';
import { showAlert } from '../../alert';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, TextInput, ScrollView, Image, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import { api, apiForm, fileUrl } from '../../api';
import { useAuth } from '../../auth';
import { useLang } from '../../i18n';
import { colors, greenGradient, orangeGradient } from '../../theme';
import ScreenHeader from '../../components/ScreenHeader';
import { GradientButton, StatusPill } from '../../components/UI';
import { Reveal } from '../../components/Anim';

async function requestShopGps() {
  if (Platform.OS === 'web') {
    return await new Promise((resolve, reject) => {
      if (!navigator.geolocation) { reject(new Error('Geolocation is not supported in this browser')); return; }
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => reject(new Error('Please allow location permission in your browser')),
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      );
    });
  }
  const perm = await Location.requestForegroundPermissionsAsync();
  if (perm.status !== 'granted') {
    throw new Error('Location permission is required to set your shop location');
  }
  const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  return { lat: pos.coords.latitude, lng: pos.coords.longitude };
}

export default function OwnerShopsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { t } = useLang();
  const [shops, setShops] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [existingPhotoUrl, setExistingPhotoUrl] = useState(null);

  const [name, setName] = useState('');
  const [ownerName, setOwnerName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [categoryId, setCategoryId] = useState('');
  const [address, setAddress] = useState('');
  const [openTime, setOpenTime] = useState('09:00');
  const [closeTime, setCloseTime] = useState('20:00');
  const [photoAsset, setPhotoAsset] = useState(null);
  const [coords, setCoords] = useState(null);
  const [locBusy, setLocBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const [s, c] = await Promise.all([api('/shops/owner/mine'), api('/shops/categories')]);
      setShops(s); setCategories(c);
      if (!categoryId && c.length) setCategoryId(c[0].id);
    } catch (e) { showAlert('Error', e.message); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  async function captureLocation(showErr = false) {
    setLocBusy(true);
    try {
      const pos = await requestShopGps();
      setCoords(pos);
      return pos;
    } catch (e) {
      if (showErr) showAlert('Location Permission', e.message);
      return null;
    } finally {
      setLocBusy(false);
    }
  }

  async function pickPhoto() {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) { showAlert('Permission needed', 'Please allow photo library access'); return; }
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
      if (!res.canceled) setPhotoAsset(res.assets[0]);
    } catch (e) { showAlert('Error', e.message); }
  }

  function resetForm() {
    setEditId(null);
    setExistingPhotoUrl(null);
    setName('');
    setOwnerName(user?.name || '');
    setPhone(user?.phone || '');
    setAddress('');
    setOpenTime('09:00');
    setCloseTime('20:00');
    setPhotoAsset(null);
    setCoords(null);
    setShowForm(false);
  }

  function openEdit(shop) {
    setEditId(shop.id);
    setExistingPhotoUrl(shop.photoUrl || null);
    setName(shop.name || '');
    setOwnerName(shop.ownerName || user?.name || '');
    setPhone(shop.phone || user?.phone || '');
    setCategoryId(shop.categoryId || (categories[0]?.id || ''));
    setAddress(shop.address || '');
    setOpenTime(shop.openTime || '09:00');
    setCloseTime(shop.closeTime || '20:00');
    setPhotoAsset(null);
    setCoords(shop.latitude != null && shop.longitude != null ? { lat: shop.latitude, lng: shop.longitude } : null);
    setShowForm(true);
  }

  function toggleForm() {
    if (showForm) {
      resetForm();
    } else {
      setEditId(null);
      setExistingPhotoUrl(null);
      setShowForm(true);
      if (!coords) captureLocation(false);
    }
  }

  async function toggleShopClose(shop) {
    try {
      await api(`/shops/${shop.id}/close`, {
        method: 'POST',
        body: JSON.stringify({ closed: !shop.temporarilyClosed }),
      });
      load();
    } catch (e) { showAlert('Error', e.message); }
  }

  async function saveShop() {
    if (!name.trim()) return showAlert(t('nameRequired'));
    if (!categoryId) return showAlert('Category required', 'Please select a category');
    if (!/^\d{10}$/.test(phone.trim())) return showAlert('Phone required', 'Enter a valid 10-digit shop phone number');
    if (!address.trim()) return showAlert('Address required', 'Enter your shop address');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(openTime.trim()) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(closeTime.trim())) {
      return showAlert('Hours required', 'Enter valid opening and closing times (HH:MM, e.g. 09:00 and 20:00)');
    }
    if (!photoAsset && !existingPhotoUrl) return showAlert('Shop photo required', 'Please upload a photo of your shop');

    let pos = coords;
    if (!pos) {
      pos = await captureLocation(true);
      if (!pos) return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        ownerName: ownerName.trim() || user?.name || undefined,
        phone: phone.trim(),
        categoryId,
        address: address.trim(),
        openTime: openTime.trim(),
        closeTime: closeTime.trim(),
        latitude: pos.lat,
        longitude: pos.lng,
      };
      const shop = editId
        ? await api(`/shops/${editId}`, { method: 'PUT', body: JSON.stringify(payload) })
        : await api('/shops', { method: 'POST', body: JSON.stringify(payload) });

      if (photoAsset) {
        try {
          const form = new FormData();
          if (Platform.OS === 'web' && photoAsset.file) {
            form.append('photo', photoAsset.file, photoAsset.file.name || photoAsset.fileName || 'shop.jpg');
          } else {
            form.append('photo', {
              uri: String(photoAsset.uri),
              name: String(photoAsset.fileName || 'shop.jpg'),
              type: String(photoAsset.mimeType || 'image/jpeg'),
            });
          }
          await apiForm(`/shops/${shop.id}/photo`, form);
        } catch (pe) {
          resetForm();
          load();
          showAlert('Shop saved, photo failed', `${pe.message}. Tap Edit on the shop to retry photo upload.`);
          return;
        }
      }

      resetForm();
      load();
    } catch (e) { showAlert('Error', e.message); }
    finally { setSubmitting(false); }
  }

  return (
    <View style={styles.container}>
      <ScreenHeader navigation={navigation} title={t('myShops')} />
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: Platform.OS !== 'web' ? Math.max(insets.bottom + 20, 24) : 24 }} showsVerticalScrollIndicator={false}>
        <GradientButton
          label={showForm ? t('cancel') : t('addShop')}
          icon={showForm ? 'close' : 'add'}
          gradient={greenGradient}
          onPress={toggleForm}
          style={{ marginBottom: 12 }}
        />
        {showForm && (
          <Reveal from="up" duration={380} style={styles.form}>
            <Text style={styles.label}>{t('shopName')} *</Text>
            <TextInput style={styles.input} placeholder={t('shopName')} placeholderTextColor="#9AA69D" value={name} onChangeText={setName} />

            <Text style={styles.label}>Owner Name</Text>
            <TextInput style={styles.input} placeholder="Owner full name" placeholderTextColor="#9AA69D" value={ownerName} onChangeText={setOwnerName} />

            <Text style={styles.label}>Shop Phone *</Text>
            <TextInput style={styles.input} placeholder="10-digit mobile number" placeholderTextColor="#9AA69D" keyboardType="phone-pad" maxLength={10} value={phone} onChangeText={setPhone} />

            <Text style={styles.label}>{t('category')} *</Text>
            <View style={styles.catRow}>
              {categories.map(c => (
                <TouchableOpacity key={c.id} style={[styles.chip, categoryId === c.id && styles.chipActive]} onPress={() => setCategoryId(c.id)}>
                  <Text style={[styles.chipText, categoryId === c.id && styles.chipTextActive]}>{c.name}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>{t('address')} *</Text>
            <TextInput style={styles.input} placeholder={t('address')} placeholderTextColor="#9AA69D" value={address} onChangeText={setAddress} />

            <View style={styles.timeRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Open Time *</Text>
                <TextInput style={styles.input} placeholder="09:00" placeholderTextColor="#9AA69D" value={openTime} onChangeText={setOpenTime} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Close Time *</Text>
                <TextInput style={styles.input} placeholder="20:00" placeholderTextColor="#9AA69D" value={closeTime} onChangeText={setCloseTime} />
              </View>
            </View>

            <Text style={styles.label}>Shop Photo *</Text>
            {photoAsset || existingPhotoUrl ? (
              <View style={styles.previewWrap}>
                <Image source={{ uri: photoAsset ? photoAsset.uri : fileUrl(existingPhotoUrl) }} style={styles.preview} resizeMode="cover" />
                <TouchableOpacity style={styles.changeBtn} onPress={pickPhoto}>
                  <Ionicons name="camera-outline" size={14} color="#fff" />
                  <Text style={styles.changeBtnText}>Change photo</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity style={styles.uploadBox} onPress={pickPhoto} activeOpacity={0.8}>
                <Ionicons name="camera-outline" size={24} color={colors.orange} />
                <Text style={styles.uploadTitle}>Upload shop photo</Text>
              </TouchableOpacity>
            )}

            <Text style={styles.label}>Shop GPS Location *</Text>
            <TouchableOpacity style={[styles.locPill, coords && styles.locPillReady]} onPress={() => captureLocation(true)} disabled={locBusy}>
              {locBusy ? (
                <ActivityIndicator size="small" color={colors.green} />
              ) : (
                <Ionicons name={coords ? 'checkmark-circle' : 'location-outline'} size={18} color={coords ? colors.green : colors.orange} />
              )}
              <Text style={[styles.locPillText, coords && { color: colors.greenDeep }]}>
                {locBusy ? 'Getting shop location…' : coords ? 'Shop GPS location captured' : 'Allow shop location permission'}
              </Text>
            </TouchableOpacity>

            <GradientButton label={editId ? t('save') : t('create')} icon="checkmark" gradient={orangeGradient} loading={submitting} onPress={saveShop} style={{ marginTop: 12 }} />
          </Reveal>
        )}
        {loading ? <ActivityIndicator style={{ marginTop: 20 }} color={colors.orange} /> : null}
        {!loading && shops.map((shop, index) => (
          <Reveal key={shop.id} delay={Math.min(index, 6) * 65} from="up">
          <View style={styles.card}>
            <View style={styles.cardHead}>
              {shop.photoUrl ? (
                <Image source={{ uri: fileUrl(shop.photoUrl) }} style={styles.shopThumb} />
              ) : (
                <View style={styles.shopIco}><Ionicons name="storefront" size={19} color={colors.orange} /></View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={styles.title} numberOfLines={1}>{shop.name}</Text>
                <Text style={styles.meta} numberOfLines={1}>{[shop.category?.name, shop.address].filter(Boolean).join(' · ')}</Text>
                {shop.openTime && shop.closeTime ? (
                  <Text style={styles.meta}>{shop.openTime} – {shop.closeTime}</Text>
                ) : null}
              </View>
              <StatusPill status={shop.isApproved ? 'CONFIRMED' : 'PENDING'} label={shop.isApproved ? t('approved') : t('pendingApproval')} />
            </View>
            <View style={styles.row}>
              <TouchableOpacity style={[styles.btn, { backgroundColor: colors.orangeSoft }]} onPress={() => navigation.navigate('OwnerServices', { shopId: shop.id, shopName: shop.name })}>
                <Ionicons name="construct-outline" size={14} color={colors.orangeDeep} />
                <Text style={[styles.btnText, { color: colors.orangeDeep }]}>{t('services')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btn, { backgroundColor: colors.greenSoft }]} onPress={() => navigation.navigate('OwnerMistris', { shopId: shop.id, shopName: shop.name })}>
                <Ionicons name="people-outline" size={14} color={colors.greenDeep} />
                <Text style={[styles.btnText, { color: colors.greenDeep }]}>{t('mistris')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btn, { backgroundColor: colors.blueSoft }]} onPress={() => navigation.navigate('OwnerBookings', { shopId: shop.id })}>
                <Ionicons name="calendar-outline" size={14} color="#1F6EA0" />
                <Text style={[styles.btnText, { color: '#1F6EA0' }]}>{t('bookings')}</Text>
              </TouchableOpacity>
            </View>
            <View style={[styles.row, { marginTop: 7 }]}>
              <TouchableOpacity style={[styles.btn, { backgroundColor: '#F4F6F1' }]} onPress={() => openEdit(shop)}>
                <Ionicons name="create-outline" size={14} color={colors.ink} />
                <Text style={[styles.btnText, { color: colors.ink }]}>{t('edit') || 'Edit'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btn, { backgroundColor: '#FFF1D2' }]} onPress={() => navigation.navigate('OwnerNotify', { shopId: shop.id, shopName: shop.name })}>
                <Ionicons name="notifications-outline" size={14} color="#C98A10" />
                <Text style={[styles.btnText, { color: '#C98A10' }]}>{t('templates')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btn, { backgroundColor: shop.temporarilyClosed ? colors.greenSoft : '#FDECEC' }]}
                onPress={() => toggleShopClose(shop)}
              >
                <Ionicons name={shop.temporarilyClosed ? 'lock-open-outline' : 'lock-closed-outline'} size={14} color={shop.temporarilyClosed ? colors.greenDeep : colors.red} />
                <Text style={[styles.btnText, { color: shop.temporarilyClosed ? colors.greenDeep : colors.red }]}>
                  {shop.temporarilyClosed ? 'Reopen Shop' : 'Close Shop'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
          </Reveal>
        ))}
        {!loading && shops.length === 0 && (
          <Reveal from="zoom"><View style={styles.emptyCard}><Text style={styles.meta}>{t('noShopsYet')}</Text></View></Reveal>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.cream },
  form: { backgroundColor: '#fff', padding: 14, borderRadius: 16, marginBottom: 12, borderWidth: 1, borderColor: colors.line },
  input: { borderWidth: 1.4, borderColor: colors.line, borderRadius: 12, padding: 11, marginBottom: 6, backgroundColor: '#fff', color: colors.ink, fontSize: 13.5 },
  label: { fontWeight: '800', marginTop: 8, marginBottom: 5, color: colors.muted, fontSize: 10.5, textTransform: 'uppercase', letterSpacing: 0.4 },
  catRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 4 },
  timeRow: { flexDirection: 'row', gap: 10 },
  chip: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 10, backgroundColor: '#F4F6F1', borderWidth: 1, borderColor: colors.line },
  chipActive: { backgroundColor: colors.orange, borderColor: colors.orange },
  chipText: { color: colors.ink, fontSize: 11.5, fontWeight: '700' },
  chipTextActive: { color: '#fff', fontWeight: '900' },
  uploadBox: {
    borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#F5CE9F', borderRadius: 12,
    padding: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.orangeSoft, gap: 6,
  },
  uploadTitle: { fontSize: 12.5, fontWeight: '800', color: colors.orangeDeep },
  previewWrap: { position: 'relative', borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: colors.line },
  preview: { width: '100%', height: 150, backgroundColor: '#F4F6F1' },
  changeBtn: {
    position: 'absolute', bottom: 8, right: 8, flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: 'rgba(27,42,35,0.8)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999,
  },
  changeBtnText: { color: '#fff', fontSize: 11.5, fontWeight: '800' },
  card: { backgroundColor: '#fff', padding: 13, borderRadius: 16, marginBottom: 10, borderWidth: 1, borderColor: colors.line, elevation: 1 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  shopIco: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.orangeSoft, alignItems: 'center', justifyContent: 'center' },
  shopThumb: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#F4F6F1' },
  title: { fontSize: 15, fontWeight: '900', color: colors.ink },
  meta: { color: colors.muted, marginTop: 2, fontSize: 11.5, fontWeight: '600' },
  row: { flexDirection: 'row', gap: 7, marginTop: 11 },
  btn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 9, borderRadius: 10 },
  btnText: { fontSize: 11.5, fontWeight: '800' },
  emptyCard: { backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 20, alignItems: 'center' },
  locPill: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2, padding: 11,
    borderRadius: 12, borderWidth: 1.4, borderColor: '#F5CE9F', backgroundColor: colors.orangeSoft,
  },
  locPillReady: { borderColor: '#C4E0BE', backgroundColor: colors.greenSoft },
  locPillText: { flex: 1, fontSize: 12.5, fontWeight: '800', color: colors.orangeDeep },
});
