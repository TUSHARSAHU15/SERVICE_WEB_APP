import React, { useState } from 'react';
import { showAlert } from '../alert';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { api, setToken } from '../api';
import { useAuth } from '../../App';
import { useLang } from '../i18n';
import { colors, brandGradient, greenGradient } from '../theme';
import { BrandMark, Wordmark } from '../components/BrandLogo';
import { GradientButton } from '../components/UI';
import { Reveal, Pulse, PressScale } from '../components/Anim';

const PIN_RE = /^\d{4}$/;

export default function LoginScreen() {
  const { setUser } = useAuth();
  const { t } = useLang();
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState('customer');
  const [step, setStep] = useState('phone');
  const [account, setAccount] = useState(null);
  const [loading, setLoading] = useState(false);

  const isOwner = role === 'owner';
  const heroGradient = brandGradient;
  const actionGradient = greenGradient;

  function resetPinFields() {
    setPin('');
    setConfirmPin('');
  }

  function goTo(nextStep) {
    resetPinFields();
    setStep(nextStep);
  }

  async function finishLogin(res) {
    setToken(res.token);
    const u = await api('/auth/me');
    setUser(u);
  }

  async function checkPhone() {
    const cleanPhone = phone.trim();
    if (cleanPhone.length !== 10) return showAlert(t('invalidPhone'));
    setLoading(true);
    try {
      const res = await api('/auth/pin-status', { method: 'POST', body: JSON.stringify({ phone: cleanPhone, role }) });
      if (res.roleMismatch) return showAlert(t('roleMismatch'));
      setAccount(res);
      if (!res.exists || !res.hasPin) {
        setName(res.name || '');
        goTo('create');
      } else {
        goTo('pin');
      }
    } catch (e) { showAlert('Error', e.message); }
    finally { setLoading(false); }
  }

  async function createPin() {
    if (!name.trim()) return showAlert(t('nameRequired'));
    if (!PIN_RE.test(pin)) return showAlert(t('pinLength'));
    if (pin !== confirmPin) return showAlert(t('pinMismatch'));
    setLoading(true);
    try {
      const res = await api('/auth/create-pin', { method: 'POST', body: JSON.stringify({ phone: phone.trim(), pin, role, name: name.trim() }) });
      await finishLogin(res);
    } catch (e) { showAlert('Error', e.message); }
    finally { setLoading(false); }
  }

  async function loginWithPin() {
    if (!PIN_RE.test(pin)) return showAlert(t('pinLength'));
    setLoading(true);
    try {
      const res = await api('/auth/login-pin', { method: 'POST', body: JSON.stringify({ phone: phone.trim(), pin, role }) });
      await finishLogin(res);
    } catch (e) { showAlert('Error', e.message); }
    finally { setLoading(false); }
  }

  async function resetPin() {
    if (account?.name && !name.trim()) return showAlert(t('nameRequired'));
    if (!PIN_RE.test(pin)) return showAlert(t('pinLength'));
    if (pin !== confirmPin) return showAlert(t('pinMismatch'));
    setLoading(true);
    try {
      const res = await api('/auth/reset-pin', { method: 'POST', body: JSON.stringify({ phone: phone.trim(), pin, role, name }) });
      await finishLogin(res);
    } catch (e) { showAlert('Error', e.message); }
    finally { setLoading(false); }
  }

  const titles = {
    phone: isOwner ? t('providerLogin') : t('customerLogin'),
    create: t('createPin'),
    pin: t('enterPin'),
    forgot: t('resetPin'),
  };
  const subs = {
    phone: isOwner ? t('providerLoginSub') : t('customerLoginSub'),
    create: t('createPinSub'),
    pin: t('enterPinSub'),
    forgot: t('resetPinSub'),
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.cream }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingBottom: 30 }} showsVerticalScrollIndicator={false}>
        <LinearGradient colors={heroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
          <Reveal from="zoom" duration={600}>
            <Pulse min={0.97} max={1.03} duration={1500}>
              <View style={styles.logoWrap}>
                <BrandMark size={104} style={styles.logoImg} />
              </View>
            </Pulse>
          </Reveal>
          <Reveal delay={140} from="up">
            <Wordmark size={27} light />
          </Reveal>
          <Reveal delay={240} from="up">
            <Text style={styles.heroTitle}>{isOwner ? `${t('providerHeroTitle')} ${t('providerHeroTitle2')}` : `${t('heroTitle')} ${t('heroTitle2')}`}</Text>
          </Reveal>
          <Reveal delay={330} from="up">
            <Text style={styles.heroSub}>{isOwner ? t('providerHeroSub') : t('verifiedMistri')}</Text>
          </Reveal>
        </LinearGradient>

        <Reveal delay={220} duration={520} from="up" style={styles.card}>
          <Reveal key={step} from="right" duration={380}>
          <Text style={styles.cardTitle}>{titles[step]}</Text>
          <Text style={styles.cardSub}>{subs[step]}</Text>

          {step === 'phone' && (
            <>
              <Text style={styles.label}>{t('signInAs')}</Text>
              <View style={styles.roleRow}>
                {['customer', 'owner'].map(r => (
                  <PressScale key={r} style={[styles.roleBtn, role === r && (r === 'owner' ? styles.roleBtnOwner : styles.roleBtnActive)]} onPress={() => setRole(r)} activeScale={0.95}>
                    <Ionicons name={r === 'customer' ? 'person-outline' : 'construct-outline'} size={17} color={role === r ? '#fff' : colors.muted} />
                    <Text style={[styles.roleText, role === r && styles.roleTextActive]}>{r === 'customer' ? t('customer') : t('provider')}</Text>
                  </PressScale>
                ))}
              </View>

              <Text style={styles.label}>{t('mobileNumber')}</Text>
              <View style={styles.fieldBox}>
                <Text style={styles.prefix}>+91</Text>
                <TextInput style={styles.input} placeholder={t('mobileNumber')} placeholderTextColor="#9AA69D" keyboardType="phone-pad" value={phone} onChangeText={setPhone} maxLength={10} />
              </View>
              <GradientButton label={t('continueBtn')} iconRight="arrow-forward" gradient={actionGradient} loading={loading} onPress={checkPhone} style={{ marginTop: 14 }} />
            </>
          )}

          {step === 'create' && (
            <>
              <Text style={styles.label}>{account?.name ? t('registeredName') : t('name')} *</Text>
              <View style={styles.fieldBox}>
                <TextInput style={styles.input} placeholder={account?.name ? t('registeredName') : t('yourName')} placeholderTextColor="#9AA69D" value={name} onChangeText={setName} autoCapitalize="words" />
              </View>

              <Text style={styles.label}>{t('pin')}</Text>
              <View style={styles.fieldBox}>
                <TextInput style={styles.input} placeholder="••••" placeholderTextColor="#9AA69D" keyboardType="number-pad" secureTextEntry value={pin} onChangeText={v => setPin(v.replace(/\D/g, ''))} maxLength={4} />
              </View>

              <Text style={styles.label}>{t('confirmPin')}</Text>
              <View style={styles.fieldBox}>
                <TextInput style={styles.input} placeholder="••••" placeholderTextColor="#9AA69D" keyboardType="number-pad" secureTextEntry value={confirmPin} onChangeText={v => setConfirmPin(v.replace(/\D/g, ''))} maxLength={4} />
              </View>

              <GradientButton label={t('createPinBtn')} iconRight="arrow-forward" gradient={actionGradient} loading={loading} onPress={createPin} style={{ marginTop: 14 }} />
              <TouchableOpacity style={styles.backBtn} onPress={() => goTo('phone')}>
                <Text style={styles.backText}>← {t('back')}</Text>
              </TouchableOpacity>
            </>
          )}

          {step === 'pin' && (
            <>
              <Text style={styles.label}>{t('pin')}</Text>
              <View style={styles.fieldBox}>
                <TextInput style={styles.input} placeholder="••••" placeholderTextColor="#9AA69D" keyboardType="number-pad" secureTextEntry value={pin} onChangeText={v => setPin(v.replace(/\D/g, ''))} maxLength={4} />
              </View>
              <GradientButton label={t('loginWithPinBtn')} iconRight="arrow-forward" gradient={actionGradient} loading={loading} onPress={loginWithPin} style={{ marginTop: 14 }} />
              <TouchableOpacity style={styles.forgotBtn} onPress={() => { setName(''); goTo('forgot'); }}>
                <Text style={styles.forgotText}>{t('forgotPin')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.backBtn} onPress={() => goTo('phone')}>
                <Text style={styles.backText}>← {t('back')}</Text>
              </TouchableOpacity>
            </>
          )}

          {step === 'forgot' && (
            <>
              {account?.name ? (
                <>
                  <Text style={styles.label}>{t('registeredName')}</Text>
                  <View style={styles.fieldBox}>
                    <TextInput style={styles.input} placeholder={t('registeredNamePh')} placeholderTextColor="#9AA69D" value={name} onChangeText={setName} autoCapitalize="words" />
                  </View>
                </>
              ) : null}

              <Text style={styles.label}>{t('newPin')}</Text>
              <View style={styles.fieldBox}>
                <TextInput style={styles.input} placeholder="••••" placeholderTextColor="#9AA69D" keyboardType="number-pad" secureTextEntry value={pin} onChangeText={v => setPin(v.replace(/\D/g, ''))} maxLength={4} />
              </View>

              <Text style={styles.label}>{t('confirmPin')}</Text>
              <View style={styles.fieldBox}>
                <TextInput style={styles.input} placeholder="••••" placeholderTextColor="#9AA69D" keyboardType="number-pad" secureTextEntry value={confirmPin} onChangeText={v => setConfirmPin(v.replace(/\D/g, ''))} maxLength={4} />
              </View>

              <GradientButton label={t('resetPin')} iconRight="arrow-forward" gradient={actionGradient} loading={loading} onPress={resetPin} style={{ marginTop: 14 }} />
              <TouchableOpacity style={styles.backBtn} onPress={() => goTo('pin')}>
                <Text style={styles.backText}>← {t('back')}</Text>
              </TouchableOpacity>
            </>
          )}
          </Reveal>
        </Reveal>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  hero: { padding: 20, paddingTop: 48, paddingBottom: 46, borderBottomLeftRadius: 30, borderBottomRightRadius: 30, alignItems: 'center' },
  logoWrap: {
    alignItems: 'center', justifyContent: 'center', marginBottom: 10,
    shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 5,
  },
  logoImg: { borderRadius: 24 },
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
  roleBtnOwner: { backgroundColor: colors.orange, borderColor: colors.orange },
  roleText: { fontWeight: '800', color: colors.ink, fontSize: 12.5 },
  roleTextActive: { color: '#fff' },
  fieldBox: {
    flexDirection: 'row', alignItems: 'center', borderWidth: 1.4, borderColor: colors.line, borderRadius: 13,
    paddingHorizontal: 12, height: 48, backgroundColor: '#fff', marginBottom: 2,
  },
  prefix: { fontWeight: '900', color: colors.muted, marginRight: 8, fontSize: 13.5 },
  input: { flex: 1, fontSize: 14, color: colors.ink },
  forgotBtn: { marginTop: 12, alignItems: 'center' },
  forgotText: { color: colors.orange, fontWeight: '800', fontSize: 12.5 },
  backBtn: { marginTop: 10, alignItems: 'center' },
  backText: { color: colors.muted, fontWeight: '800', fontSize: 12.5 },
});
