import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, ActivityIndicator, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { api, setToken } from '../api';
import { useAuth } from '../../App';
import { useLang } from '../i18n';
import { colors, brandGradient, greenGradient, blueGradient } from '../theme';
import { BrandMark, Wordmark } from '../components/BrandLogo';
import { GradientButton } from '../components/UI';

export default function LoginScreen() {
  const { setUser } = useAuth();
  const { t } = useLang();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState('customer');
  const [step, setStep] = useState('phone');
  const [devCode, setDevCode] = useState(null);
  const [loading, setLoading] = useState(false);

  const isOwner = role === 'owner';
  const heroGradient = isOwner ? blueGradient : brandGradient;
  const actionGradient = isOwner ? blueGradient : greenGradient;

  async function sendOtp() {
    if (!phone) return Alert.alert('Enter phone');
    setLoading(true);
    try {
      const res = await api('/auth/send-otp', { method: 'POST', body: JSON.stringify({ phone, role }) });
      setDevCode(res.devCode);
      setStep('code');
    } catch (e) { Alert.alert('Error', e.message); }
    finally { setLoading(false); }
  }

  async function verify() {
    if (!code) return Alert.alert('Enter OTP');
    setLoading(true);
    try {
      const res = await api('/auth/verify-otp', { method: 'POST', body: JSON.stringify({ phone, code, role, name }) });
      setToken(res.token);
      const u = await api('/auth/me');
      setUser(u);
    } catch (e) { Alert.alert('Error', e.message); }
    finally { setLoading(false); }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.cream }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingBottom: 30 }} showsVerticalScrollIndicator={false}>
        <LinearGradient colors={heroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
          <View style={styles.logoWrap}>
            <BrandMark size={84} />
          </View>
          <Wordmark size={27} light />
          <Text style={styles.heroTitle}>{isOwner ? `${t('providerHeroTitle')} ${t('providerHeroTitle2')}` : `${t('heroTitle')} ${t('heroTitle2')}`}</Text>
          <Text style={styles.heroSub}>{isOwner ? t('providerHeroSub') : t('verifiedMistri')}</Text>
        </LinearGradient>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{step === 'phone' ? (isOwner ? t('providerLogin') : t('customerLogin')) : t('verify')}</Text>
          <Text style={styles.cardSub}>{step === 'phone' ? (isOwner ? t('providerLoginSub') : t('customerLoginSub')) : t('otpCode')}</Text>

          {step === 'phone' ? (
            <>
              <Text style={styles.label}>{t('signInAs')}</Text>
              <View style={styles.roleRow}>
                {['customer', 'owner'].map(r => (
                  <TouchableOpacity key={r} style={[styles.roleBtn, role === r && (r === 'owner' ? styles.roleBtnOwner : styles.roleBtnActive)]} onPress={() => setRole(r)}>
                    <Ionicons name={r === 'customer' ? 'person-outline' : 'construct-outline'} size={17} color={role === r ? '#fff' : colors.muted} />
                    <Text style={[styles.roleText, role === r && styles.roleTextActive]}>{r === 'customer' ? t('customer') : t('provider')}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>{t('mobileNumber')}</Text>
              <View style={styles.fieldBox}>
                <Text style={styles.prefix}>+91</Text>
                <TextInput style={styles.input} placeholder={t('mobileNumber')} placeholderTextColor="#9AA69D" keyboardType="phone-pad" value={phone} onChangeText={setPhone} maxLength={10} />
              </View>
              <GradientButton label={t('loginBtn')} iconRight="arrow-forward" gradient={actionGradient} loading={loading} onPress={sendOtp} style={{ marginTop: 14 }} />
            </>
          ) : (
            <>
              {devCode ? (
                <View style={styles.devPill}>
                  <Ionicons name="information-circle" size={14} color={colors.greenDeep} />
                  <Text style={styles.dev}>{t('devOtp')}: {devCode}</Text>
                </View>
              ) : null}
              <Text style={styles.label}>{t('otpCode')}</Text>
              <View style={styles.fieldBox}>
                <TextInput style={styles.input} placeholder={t('otpCode')} placeholderTextColor="#9AA69D" keyboardType="number-pad" value={code} onChangeText={setCode} maxLength={6} />
              </View>
              <Text style={styles.label}>{t('nameOptional')}</Text>
              <View style={styles.fieldBox}>
                <TextInput style={styles.input} placeholder={t('nameOptional')} placeholderTextColor="#9AA69D" value={name} onChangeText={setName} />
              </View>
              <GradientButton label={t('verify')} iconRight="arrow-forward" gradient={actionGradient} loading={loading} onPress={verify} style={{ marginTop: 14 }} />
              <TouchableOpacity style={styles.backBtn} onPress={() => setStep('phone')}>
                <Text style={styles.backText}>← {t('back')}</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  hero: { padding: 20, paddingTop: 48, paddingBottom: 46, borderBottomLeftRadius: 30, borderBottomRightRadius: 30, alignItems: 'center' },
  logoWrap: {
    width: 104, height: 104, borderRadius: 52, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center',
    marginBottom: 10, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 10, elevation: 4,
  },
  heroTitle: { fontSize: 21, fontWeight: '900', color: '#fff', marginTop: 12, textAlign: 'center' },
  heroSub: { fontSize: 12.5, color: 'rgba(255,255,255,0.92)', marginTop: 4, textAlign: 'center', fontWeight: '600' },
  card: {
    margin: 16, marginTop: -24, backgroundColor: '#fff', borderRadius: 22, padding: 18,
    shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 14, elevation: 5,
  },
  cardTitle: { fontSize: 21, fontWeight: '900', color: colors.ink, marginBottom: 2 },
  cardSub: { fontSize: 12, color: colors.muted, marginBottom: 12, fontWeight: '600' },
  label: { fontSize: 10.5, fontWeight: '800', color: colors.muted, marginBottom: 6, marginTop: 8, textTransform: 'uppercase', letterSpacing: 0.5 },
  roleRow: { flexDirection: 'row', gap: 8 },
  roleBtn: {
    flex: 1, height: 44, borderRadius: 12, borderWidth: 1.4, borderColor: colors.line, alignItems: 'center',
    justifyContent: 'center', backgroundColor: '#fff', flexDirection: 'row', gap: 6,
  },
  roleBtnActive: { backgroundColor: colors.green, borderColor: colors.green },
  roleText: { fontWeight: '800', color: colors.ink, fontSize: 12.5 },
  roleBtnOwner: { backgroundColor: colors.blue, borderColor: colors.blue },
  roleTextActive: { color: '#fff' },
  fieldBox: {
    flexDirection: 'row', alignItems: 'center', borderWidth: 1.4, borderColor: colors.line, borderRadius: 13,
    paddingHorizontal: 12, height: 48, backgroundColor: '#fff', marginBottom: 2,
  },
  prefix: { fontWeight: '900', color: colors.muted, marginRight: 8, fontSize: 13.5 },
  input: { flex: 1, fontSize: 14, color: colors.ink },
  devPill: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: colors.greenSoft,
    borderRadius: 10, paddingVertical: 8, marginBottom: 4,
  },
  dev: { color: colors.greenDeep, fontWeight: '800', fontSize: 12.5 },
  backBtn: { marginTop: 12, alignItems: 'center' },
  backText: { color: colors.muted, fontWeight: '800', fontSize: 12.5 },
});
