import React, { useState, useEffect } from 'react';
import { showAlert } from '../alert';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api';
import { useAuth } from '../auth';
import { useLang } from '../i18n';
import { colors, greenGradient } from '../theme';
import { loadLocation, saveLocation } from '../location';
import LocationPicker from '../components/LocationPicker';
import ScreenHeader from '../components/ScreenHeader';
import BottomNav from '../components/BottomNav';
import { GradientButton, Avatar, OutlineButton, StatusPill } from '../components/UI';
import { Reveal, Pulse } from '../components/Anim';

const RANGE_OPTIONS = [2, 5, 10, 20, 50];

export default function ProfileScreen({ navigation }) {
  const { user, setUser, signOut } = useAuth();
  const { lang, setLang, t } = useLang();
  const isOwner = user?.role === 'OWNER';

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone] = useState(user?.phone || '');
  const [locationLabel, setLocationLabel] = useState(user?.locationLabel || '');
  const [lat, setLat] = useState(user?.latitude != null ? String(user.latitude) : '');
  const [lng, setLng] = useState(user?.longitude != null ? String(user.longitude) : '');
  const [radius, setRadius] = useState(user?.radiusKm != null ? String(user.radiusKm) : '20');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(user?.name || '');
    setEmail(user?.email || '');
    setLocationLabel(user?.locationLabel || '');
    setLat(user?.latitude != null ? String(user.latitude) : '');
    setLng(user?.longitude != null ? String(user.longitude) : '');
    setRadius(user?.radiusKm != null ? String(user.radiusKm) : '20');
  }, [user]);

  useEffect(() => {
    if (isOwner) return;
    (async () => {
      const loc = await loadLocation();
      if (!locationLabel && loc.label) setLocationLabel(loc.label);
      if (!lat && loc.lat != null) setLat(String(loc.lat));
      if (!lng && loc.lng != null) setLng(String(loc.lng));
      if (loc.radiusKm != null) setRadius(String(loc.radiusKm));
    })();
  }, [isOwner]);

  async function save() {
    setSaving(true);
    try {
      const payload = {
        name: name.trim() || null,
        email: email.trim() || null,
        language: lang,
      };
      if (!isOwner) {
        payload.locationLabel = locationLabel.trim() || null;
        payload.latitude = lat && !isNaN(parseFloat(lat)) ? parseFloat(lat) : null;
        payload.longitude = lng && !isNaN(parseFloat(lng)) ? parseFloat(lng) : null;
        payload.radiusKm = radius && !isNaN(parseFloat(radius)) ? parseFloat(radius) : 20;
      }
      const updated = await api('/auth/profile', { method: 'PUT', body: JSON.stringify(payload) });
      setUser(prev => ({ ...prev, ...updated, kyc: updated.kyc || prev?.kyc }));
      if (!isOwner) {
        await saveLocation({
          label: locationLabel.trim() || 'Nearby area',
          lat: payload.latitude,
          lng: payload.longitude,
          radiusKm: payload.radiusKm,
        });
      }
      showAlert(t('save'), t('profileUpdated'));
    } catch (e) { showAlert('Error', e.message); }
    finally { setSaving(false); }
  }

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScreenHeader navigation={navigation} title={t('profileTitle')} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14, paddingBottom: 20 }} showsVerticalScrollIndicator={false}>
        <Reveal from="zoom" duration={460} style={styles.heroCard}>
          <Pulse min={0.98} max={1.02} duration={1500}>
            <Avatar name={name || phone || 'U'} size={62} bg={colors.orange} />
          </Pulse>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroName} numberOfLines={1}>{name || (isOwner ? t('provider') : t('customer'))}</Text>
            <Text style={styles.heroPhone}>{phone ? '+91 ' + phone : ''}</Text>
            <View style={styles.rolePill}>
              <Ionicons name={isOwner ? 'construct' : 'person'} size={11} color={colors.greenDeep} />
              <Text style={styles.rolePillText}>{isOwner ? t('provider') : t('customer')}</Text>
            </View>
          </View>
        </Reveal>

        <Reveal delay={100} from="up" style={styles.card}>
          <Text style={styles.cardTitle}>{t('personalInfo')}</Text>
          <Text style={styles.label}>{t('name')}</Text>
          <TextInput style={styles.input} value={name} onChangeText={setName} placeholder={t('yourName')} placeholderTextColor="#9AA69D" />

          <Text style={styles.label}>{t('email')}</Text>
          <TextInput style={styles.input} value={email} onChangeText={setEmail} placeholder="you@example.com" placeholderTextColor="#9AA69D" keyboardType="email-address" autoCapitalize="none" />

          <Text style={styles.label}>{t('phone')}</Text>
          <View style={[styles.input, styles.readonly]}>
            <Text style={styles.readonlyText}>+91 {phone}</Text>
            <Ionicons name="lock-closed" size={13} color={colors.muted} />
          </View>

          <Text style={styles.label}>{t('language')}</Text>
          <View style={styles.row}>
            {['en', 'hi'].map(l => (
              <TouchableOpacity key={l} style={[styles.langBtn, lang === l && styles.langBtnActive]} onPress={() => setLang(l)}>
                <Ionicons name={l === 'en' ? 'language' : 'language-outline'} size={16} color={lang === l ? '#fff' : colors.muted} />
                <Text style={[styles.langText, lang === l && styles.langTextActive]}>{l === 'en' ? 'English' : 'हिंदी'}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </Reveal>

        {isOwner ? (
          <Reveal delay={180} from="up" style={styles.card}>
            <View style={styles.cardHead}>
              <Ionicons name="shield-checkmark" size={17} color={colors.green} />
              <Text style={styles.cardTitle}>Partner Account</Text>
            </View>
            <View style={styles.partnerRow}>
              <Text style={styles.partnerLabel}>KYC Verification</Text>
              <StatusPill status={user?.kyc?.status === 'APPROVED' ? 'CONFIRMED' : 'PENDING'} label={user?.kyc?.status || 'PENDING'} />
            </View>
            <TouchableOpacity style={styles.shopLinkBtn} onPress={() => navigation.navigate('OwnerShops')}>
              <Ionicons name="storefront-outline" size={16} color={colors.orangeDeep} />
              <Text style={styles.shopLinkText}>Manage {t('myShops')} & Shop Locations</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.orangeDeep} />
            </TouchableOpacity>
          </Reveal>
        ) : (
          <Reveal delay={180} from="up" style={styles.card}>
            <View style={styles.cardHead}>
              <Ionicons name="location" size={17} color={colors.green} />
              <Text style={styles.cardTitle}>{t('locationRange')}</Text>
            </View>
            <LocationPicker
              label={locationLabel}
              lat={lat}
              lng={lng}
              onChange={({ label: l, lat: la, lng: lo }) => {
                setLocationLabel(l || '');
                setLat(la != null ? String(la) : '');
                setLng(lo != null ? String(lo) : '');
              }}
              t={t}
            />
            <Text style={styles.label}>{t('rangeKm')}</Text>
            <View style={styles.chipRow}>
              {RANGE_OPTIONS.map(km => {
                const active = String(km) === String(radius);
                return (
                  <TouchableOpacity key={km} style={[styles.chip, active && styles.chipActive]} onPress={() => setRadius(String(km))}>
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{km} KM</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TextInput style={styles.input} value={radius} onChangeText={setRadius} keyboardType="numeric" placeholder="20" placeholderTextColor="#9AA69D" />
          </Reveal>
        )}

        <Reveal delay={260} from="up">
        <GradientButton label={t('save')} icon="checkmark-circle" gradient={greenGradient} loading={saving} onPress={save} style={{ marginTop: 4 }} />
        </Reveal>
        <Reveal delay={320} from="up">
        <OutlineButton label={t('logout')} icon="log-out-outline" color={colors.red} onPress={signOut} style={{ marginTop: 10, borderColor: '#F0C3C1', backgroundColor: '#FFF6F6' }} />
        </Reveal>
      </ScrollView>
      <BottomNav navigation={navigation} active="profile" owner={isOwner} />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.cream },
  heroCard: {
    flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#fff', borderRadius: 18,
    borderWidth: 1, borderColor: colors.line, padding: 14, marginBottom: 12,
  },
  heroName: { fontSize: 18, fontWeight: '900', color: colors.ink },
  heroPhone: { fontSize: 12.5, color: colors.muted, marginTop: 2, fontWeight: '600' },
  rolePill: {
    flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', backgroundColor: colors.greenSoft,
    borderRadius: 99, paddingHorizontal: 8, paddingVertical: 3, marginTop: 6,
  },
  rolePillText: { fontSize: 10, fontWeight: '900', color: colors.greenDeep },
  card: { backgroundColor: '#fff', borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 14, marginBottom: 12 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  cardTitle: { fontSize: 15, fontWeight: '900', color: colors.ink },
  label: { fontWeight: '800', marginTop: 10, marginBottom: 5, color: colors.muted, fontSize: 10.5, textTransform: 'uppercase', letterSpacing: 0.4 },
  input: { borderWidth: 1.4, borderColor: colors.line, borderRadius: 12, padding: 11, backgroundColor: '#fff', color: colors.ink, fontSize: 13.5, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  readonly: { backgroundColor: '#F3F5F1' },
  readonlyText: { color: colors.muted, fontSize: 13.5, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 8 },
  langBtn: { flex: 1, height: 42, borderRadius: 12, borderWidth: 1.4, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, backgroundColor: '#fff' },
  langBtnActive: { backgroundColor: colors.orange, borderColor: colors.orange },
  langText: { fontWeight: '800', color: colors.ink, fontSize: 12.5 },
  langTextActive: { color: '#fff' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  chip: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 10, backgroundColor: '#F4F6F1', borderWidth: 1, borderColor: colors.line },
  chipActive: { backgroundColor: colors.green, borderColor: colors.green },
  chipText: { fontSize: 11.5, fontWeight: '800', color: colors.ink },
  chipTextActive: { color: '#fff' },
  partnerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, marginBottom: 10 },
  partnerLabel: { fontSize: 13, fontWeight: '700', color: colors.ink },
  shopLinkBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.orangeSoft,
    borderWidth: 1.2, borderColor: '#F5CE9F', borderRadius: 12, padding: 12,
  },
  shopLinkText: { flex: 1, fontSize: 13, fontWeight: '800', color: colors.orangeDeep },
});
