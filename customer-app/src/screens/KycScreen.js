import React, { useEffect, useState, useCallback } from 'react';
import { showAlert } from '../alert';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Image, ActivityIndicator, Alert, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { api, apiForm, fileUrl } from '../api';
import { useAuth } from '../../App';
import { useLang } from '../i18n';
import { colors, greenGradient, orangeGradient } from '../theme';
import ScreenHeader from '../components/ScreenHeader';
import { GradientButton, OutlineButton, InfoStrip } from '../components/UI';
import { Reveal, PressScale, Pulse } from '../components/Anim';

const DOC_TYPES = [
  { key: 'PAN', labelKey: 'docPan' },
  { key: 'AADHAAR', labelKey: 'docAadhaar' },
  { key: 'VOTER_ID', labelKey: 'docVoter' },
  { key: 'DRIVING_LICENSE', labelKey: 'docDl' },
  { key: 'PASSPORT', labelKey: 'docPassport' },
];

function appendPhoto(form, field, asset, fallbackName) {
  if (!asset) return;
  if (Platform.OS === 'web' && asset.file) {
    // Web: ImagePicker gives a File object.
    form.append(field, asset.file, asset.file.name || asset.fileName || fallbackName);
  } else {
    form.append(field, {
      uri: String(asset.uri),
      name: String(asset.fileName || fallbackName),
      type: String(asset.mimeType || 'image/jpeg'),
    });
  }
}

export default function KycScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { user, setUser, signOut } = useAuth();
  const { lang, setLang, t } = useLang();
  const [kyc, setKyc] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [editing, setEditing] = useState(false);

  const [fullName, setFullName] = useState(user?.name || '');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [docType, setDocType] = useState('PAN');
  const [docNumber, setDocNumber] = useState('');
  const [docAsset, setDocAsset] = useState(null);
  const [selfieAsset, setSelfieAsset] = useState(null);

  const fillForm = useCallback((rec) => {
    if (!rec) return;
    setFullName(rec.fullName || '');
    setAddress(rec.address || '');
    setCity(rec.city || '');
    setDocType(rec.docType || 'PAN');
    setDocNumber(rec.docNumber || '');
  }, []);

  const load = useCallback(async () => {
    try {
      const rec = await api('/kyc/me');
      setKyc(rec);
      if (rec && rec.status === 'APPROVED') {
        setUser(prev => ({ ...prev, kyc: rec }));
      } else if (rec && !editing) {
        fillForm(rec);
      }
    } catch (e) { /* ignore polling errors */ }
    finally { setLoading(false); }
  }, [editing, fillForm, setUser]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const timer = setInterval(async () => {
      try {
        const rec = await api('/kyc/me');
        setKyc(rec);
        if (rec && rec.status === 'APPROVED') {
          clearInterval(timer);
          setUser(prev => ({ ...prev, kyc: rec }));
        }
      } catch (e) { /* ignore */ }
    }, 8000);
    return () => clearInterval(timer);
  }, [setUser]);

  async function pickPhoto(setter) {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) { showAlert(t('kycTitle'), t('kycPermission')); return; }
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.7 });
      if (res.canceled) return;
      setter(res.assets[0]);
    } catch (e) { showAlert(t('kycTitle'), e.message); }
  }

  async function submit() {
    const docUrl = kyc?.docPhotoUrl;
    const selfieUrl = kyc?.selfieUrl;
    if (!fullName.trim() || !address.trim() || !docNumber.trim() || (!docAsset && !docUrl) || (!selfieAsset && !selfieUrl)) {
      showAlert(t('kycTitle'), t('kycRequired'));
      return;
    }
    setSubmitting(true);
    try {
      const form = new FormData();
      form.append('fullName', fullName.trim());
      form.append('address', address.trim());
      form.append('city', city.trim());
      form.append('docType', docType);
      form.append('docNumber', docNumber.trim().toUpperCase());
      appendPhoto(form, 'docPhoto', docAsset, 'document.jpg');
      appendPhoto(form, 'selfie', selfieAsset, 'selfie.jpg');
      const rec = await apiForm('/kyc/submit', form);
      setKyc(rec);
      setDocAsset(null);
      setSelfieAsset(null);
      setEditing(false);
      showAlert(t('kycSubmittedTitle'), t('kycSubmitted'));
    } catch (e) { showAlert(t('kycTitle'), e.message); }
    finally { setSubmitting(false); }
  }

  const status = kyc?.status;
  const showForm = !kyc || status === 'REJECTED' || editing;
  const docPreview = docAsset?.uri || fileUrl(kyc?.docPhotoUrl);
  const selfiePreview = selfieAsset?.uri || fileUrl(kyc?.selfieUrl);

  const headerRight = (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <TouchableOpacity style={styles.headBtn} onPress={() => setLang(lang === 'en' ? 'hi' : 'en')}>
        <Text style={styles.headBtnText}>{lang === 'en' ? 'हिं' : 'EN'}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.headBtn} onPress={signOut}>
        <Ionicons name="log-out-outline" size={18} color="#fff" />
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={styles.container}>
      <ScreenHeader navigation={navigation} title={t('kycTitle')} subtitle={t('kycSubtitle')} right={headerRight} showBack={false} />
      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.orange} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: Math.max(insets.bottom + 24, 28) }} showsVerticalScrollIndicator={false}>
          {status === 'PENDING' && (
            <Reveal from="zoom" duration={460} style={styles.statusCard}>
              <Pulse min={0.95} max={1.05} duration={1300}>
                <View style={[styles.statusIco, { backgroundColor: colors.orangeSoft }]}>
                  <Ionicons name="hourglass-outline" size={26} color={colors.orange} />
                </View>
              </Pulse>
              <Text style={styles.statusTitle}>{t('kycPendingTitle')}</Text>
              <Text style={styles.statusMsg}>{t('kycPendingMsg')}</Text>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>{t('kycFullName')}</Text>
                <Text style={styles.detailVal}>{kyc.fullName}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>{t('kycDocDetails')}</Text>
                <Text style={styles.detailVal}>{t(DOC_TYPES.find(d => d.key === kyc.docType)?.labelKey || 'kycDocDetails')} · {kyc.docNumber}</Text>
              </View>
              <View style={styles.thumbRow}>
                {kyc.docPhotoUrl ? <Image source={{ uri: fileUrl(kyc.docPhotoUrl) }} style={styles.thumb} /> : null}
                {kyc.selfieUrl ? <Image source={{ uri: fileUrl(kyc.selfieUrl) }} style={styles.thumb} /> : null}
              </View>
              <OutlineButton label={t('kycRefresh')} icon="refresh" color={colors.green} onPress={load} style={{ marginTop: 12, alignSelf: 'stretch' }} />
            </Reveal>
          )}

          {status === 'REJECTED' && (
            <Reveal from="up" duration={420} style={[styles.statusCard, { borderColor: '#F3C4C2', backgroundColor: '#FFF7F7' }]}>
              <View style={[styles.statusIco, { backgroundColor: '#FDECEC' }]}>
                <Ionicons name="close-circle-outline" size={28} color={colors.red} />
              </View>
              <Text style={[styles.statusTitle, { color: colors.red }]}>{t('kycRejectedTitle')}</Text>
              {kyc.rejectionReason ? (
                <Text style={styles.statusMsg}>{t('kycRejectedReason')}: {kyc.rejectionReason}</Text>
              ) : null}
              <Text style={styles.statusMsg}>{t('kycRejectedMsg')}</Text>
            </Reveal>
          )}

          {showForm && (
            <>
              {!kyc ? (
                <InfoStrip icon="shield-checkmark-outline" tone="orange" text={t('kycIntro')} style={{ marginBottom: 12 }} />
              ) : null}

              <Reveal delay={80} from="up" style={styles.card}>
                <Text style={styles.cardTitle}>{t('kycBasicDetails')}</Text>
                <Text style={styles.label}>{t('kycFullName')}</Text>
                <TextInput style={styles.input} value={fullName} onChangeText={setFullName} placeholder={t('yourName')} placeholderTextColor="#9AA69D" />

                <Text style={styles.label}>{t('phone')}</Text>
                <View style={[styles.input, styles.readonly]}>
                  <Text style={styles.readonlyText}>+91 {user?.phone || ''}</Text>
                  <Ionicons name="lock-closed" size={13} color={colors.muted} />
                </View>

                <Text style={styles.label}>{t('kycAddress')}</Text>
                <TextInput style={[styles.input, styles.multiline]} value={address} onChangeText={setAddress} placeholder={t('kycAddressPh')} placeholderTextColor="#9AA69D" multiline />

                <Text style={styles.label}>{t('kycCity')}</Text>
                <TextInput style={styles.input} value={city} onChangeText={setCity} placeholder={t('kycCityPh')} placeholderTextColor="#9AA69D" />
              </Reveal>

              <Reveal delay={160} from="up" style={styles.card}>
                <Text style={styles.cardTitle}>{t('kycDocDetails')}</Text>
                <Text style={styles.label}>{t('kycDocType')}</Text>
                <View style={styles.chipRow}>
                  {DOC_TYPES.map(d => {
                    const active = docType === d.key;
                    return (
                      <TouchableOpacity key={d.key} style={[styles.chip, active && styles.chipActive]} onPress={() => setDocType(d.key)}>
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>{t(d.labelKey)}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.label}>{t('kycDocNumber')}</Text>
                <TextInput
                  style={styles.input}
                  value={docNumber}
                  onChangeText={setDocNumber}
                  placeholder={t('kycDocNumberPh')}
                  placeholderTextColor="#9AA69D"
                  autoCapitalize="characters"
                  autoCorrect={false}
                />
              </Reveal>

              <Reveal delay={240} from="up" style={styles.card}>
                <Text style={styles.cardTitle}>{t('kycUploadsTitle')}</Text>

                <Text style={styles.label}>{t('kycDocPhoto')}</Text>
                {docPreview ? (
                  <View style={styles.previewWrap}>
                    <Image source={{ uri: docPreview }} style={styles.preview} resizeMode="cover" />
                    <TouchableOpacity style={styles.changeBtn} onPress={() => pickPhoto(setDocAsset)}>
                      <Ionicons name="camera-outline" size={14} color="#fff" />
                      <Text style={styles.changeBtnText}>{t('kycChange')}</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity style={styles.uploadBox} onPress={() => pickPhoto(setDocAsset)} activeOpacity={0.8}>
                    <Ionicons name="card-outline" size={26} color={colors.orange} />
                    <Text style={styles.uploadTitle}>{t('kycUpload')}</Text>
                    <Text style={styles.uploadHint}>{t('kycDocHint')}</Text>
                  </TouchableOpacity>
                )}

                <Text style={[styles.label, { marginTop: 14 }]}>{t('kycSelfie')}</Text>
                {selfiePreview ? (
                  <View style={styles.previewWrap}>
                    <Image source={{ uri: selfiePreview }} style={styles.preview} resizeMode="cover" />
                    <TouchableOpacity style={styles.changeBtn} onPress={() => pickPhoto(setSelfieAsset)}>
                      <Ionicons name="camera-outline" size={14} color="#fff" />
                      <Text style={styles.changeBtnText}>{t('kycChange')}</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity style={styles.uploadBox} onPress={() => pickPhoto(setSelfieAsset)} activeOpacity={0.8}>
                    <Ionicons name="person-circle-outline" size={28} color={colors.orange} />
                    <Text style={styles.uploadTitle}>{t('kycUpload')}</Text>
                    <Text style={styles.uploadHint}>{t('kycSelfieHint')}</Text>
                  </TouchableOpacity>
                )}
              </Reveal>

              <Reveal delay={320} from="up">
              <GradientButton
                label={status === 'REJECTED' ? t('kycResubmitBtn') : t('kycSubmit')}
                icon="shield-checkmark"
                gradient={status === 'REJECTED' ? orangeGradient : greenGradient}
                loading={submitting}
                onPress={submit}
                style={{ marginTop: 2 }}
              />
              </Reveal>

              {status === 'REJECTED' ? (
                <OutlineButton label={t('cancel')} color={colors.muted} onPress={() => { setEditing(false); setDocAsset(null); setSelfieAsset(null); }} style={{ marginTop: 10 }} />
              ) : null}
            </>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.cream },
  headBtn: {
    width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  headBtnText: { color: '#fff', fontWeight: '900', fontSize: 12 },
  card: { backgroundColor: '#fff', borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 14, marginBottom: 12 },
  cardTitle: { fontSize: 15, fontWeight: '900', color: colors.ink },
  label: { fontWeight: '800', marginTop: 10, marginBottom: 5, color: colors.muted, fontSize: 10.5, textTransform: 'uppercase', letterSpacing: 0.4 },
  input: {
    borderWidth: 1.4, borderColor: colors.line, borderRadius: 12, padding: 11, backgroundColor: '#fff',
    color: colors.ink, fontSize: 13.5,
  },
  multiline: { minHeight: 70, textAlignVertical: 'top' },
  readonly: { backgroundColor: '#F3F5F1', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  readonlyText: { color: colors.muted, fontSize: 13.5, fontWeight: '700' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 10, backgroundColor: '#F4F6F1', borderWidth: 1, borderColor: colors.line },
  chipActive: { backgroundColor: colors.green, borderColor: colors.green },
  chipText: { fontSize: 11.5, fontWeight: '800', color: colors.ink },
  chipTextActive: { color: '#fff' },
  uploadBox: {
    borderWidth: 1.5, borderColor: '#F0C9A2', borderStyle: 'dashed', borderRadius: 14, backgroundColor: '#FFFBF6',
    alignItems: 'center', justifyContent: 'center', paddingVertical: 20, gap: 4,
  },
  uploadTitle: { fontSize: 13, fontWeight: '900', color: colors.ink, marginTop: 2 },
  uploadHint: { fontSize: 11, color: colors.muted, fontWeight: '600' },
  previewWrap: { borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: colors.line },
  preview: { width: '100%', height: 160, backgroundColor: '#EEF1EC' },
  changeBtn: {
    position: 'absolute', right: 8, bottom: 8, flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: 'rgba(27,42,35,0.78)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 99,
  },
  changeBtnText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  statusCard: {
    backgroundColor: '#fff', borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 18,
    alignItems: 'center', marginBottom: 12,
  },
  statusIco: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  statusTitle: { fontSize: 17, fontWeight: '900', color: colors.ink },
  statusMsg: { fontSize: 12.5, color: colors.muted, fontWeight: '600', textAlign: 'center', lineHeight: 18, marginTop: 5 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignSelf: 'stretch', marginTop: 9 },
  detailLabel: { fontSize: 11, fontWeight: '800', color: colors.muted },
  detailVal: { fontSize: 12.5, fontWeight: '800', color: colors.ink, flexShrink: 1, textAlign: 'right', marginLeft: 12 },
  thumbRow: { flexDirection: 'row', gap: 10, marginTop: 12, alignSelf: 'flex-start' },
  thumb: { width: 78, height: 78, borderRadius: 12, backgroundColor: '#EEF1EC' },
});
