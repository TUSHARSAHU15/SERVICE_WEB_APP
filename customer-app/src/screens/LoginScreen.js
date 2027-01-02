import React, { useEffect, useRef, useState } from 'react';
import { showAlert } from '../alert';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { api, setToken, getDeviceId } from '../api';
import { useAuth } from '../auth';
import { useLang } from '../i18n';
import { colors, brandGradient, greenGradient } from '../theme';
import { BrandMark, Wordmark } from '../components/BrandLogo';
import { GradientButton } from '../components/UI';
import { Reveal, Pulse, PressScale } from '../components/Anim';

const PIN_RE = /^\d{4}$/;
const OTP_RE = /^\d{6}$/;

// Same rule as the server: 1234, 0000, 1111, 4321 and similar are not allowed.
function isWeakPin(pin) {
  if (!PIN_RE.test(String(pin || ''))) return true;
  const d = String(pin).split('').map(Number);
  if (d.every(v => v === d[0])) return true;
  const asc = d.every((v, i) => i === 0 || v === (d[i - 1] + 1) % 10);
  const desc = d.every((v, i) => i === 0 || v === (d[i - 1] + 9) % 10);
  if (asc || desc) return true;
  if (d[0] === d[2] && d[1] === d[3]) return true;
  return false;
}

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const { setUser } = useAuth();
  const { t } = useLang();
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [name, setName] = useState('');
  const [otp, setOtp] = useState('');
  const [otpToken, setOtpToken] = useState('');
  const [otpPurpose, setOtpPurpose] = useState('SIGNUP');
  const [otpNext, setOtpNext] = useState('create');
  const [otpInfo, setOtpInfo] = useState(null);
  const [otpSentTo, setOtpSentTo] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [deviceId, setDeviceId] = useState('');
  const [role, setRole] = useState('customer');
  const [step, setStep] = useState('phone');
  const [account, setAccount] = useState(null);
  const [loading, setLoading] = useState(false);
  const otpRef = useRef(null);

  const isOwner = role === 'owner';
  const heroGradient = brandGradient;
  const actionGradient = greenGradient;

  useEffect(() => { getDeviceId().then(setDeviceId).catch(() => {}); }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown(c => (c > 0 ? c - 1 : 0)), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  // On web, try the browser WebOTP API so the OTP can be filled from the SMS.
  useEffect(() => {
    if (step !== 'otp') return;
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.credentials && navigator.credentials.get) {
      try {
        navigator.credentials.get({ otp: { length: 6 } })
          .then(c => { if (c && c.code) setOtp(String(c.code).replace(/\D/g, '').slice(0, 6)); })
          .catch(() => {});
      } catch (e) { /* ignore */ }
    }
    const timer = setTimeout(() => { if (otpRef.current && otpRef.current.focus) otpRef.current.focus(); }, 300);
    return () => clearTimeout(timer);
  }, [step]);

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

  async function finishPinLogin(token) {
    const res = await api('/auth/login-pin', {
      method: 'POST',
      body: JSON.stringify({ phone: phone.trim(), pin, role, deviceId, ...(token ? { otpToken: token } : {}) }),
    });
    await finishLogin(res);
  }

  async function requestOtp(purpose, nextStep) {
    setLoading(true);
    try {
      const res = await api('/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ phone: phone.trim(), role, purpose }),
      });
      setOtpPurpose(purpose);
      setOtpNext(nextStep);
      setOtpInfo(res);
      setOtpNext(nextStep);
      setOtpSentTo(phone.trim());
      setOtp('');
      setCooldown(Number(res.resendAfter || 30));
      setStep('otp');
      if (res.fallback && res.devCode) {
        setOtp(String(res.devCode));
        showAlert(t('otpFallbackTitle'), t('otpFallbackMsg', { code: res.devCode }));
      }
    } catch (e) { showAlert('Error', e.message); }
    finally { setLoading(false); }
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
        setLoading(false);
        await requestOtp('SIGNUP', 'create');
      } else {
        goTo('pin');
      }
    } catch (e) { showAlert('Error', e.message); }
    finally { setLoading(false); }
  }

  async function verifyOtp() {
    const code = otp.trim();
    if (!OTP_RE.test(code)) return showAlert('', t('otpPlaceholder'));
    setLoading(true);
    try {
      const res = await api('/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ phone: phone.trim(), role, purpose: otpPurpose, code }),
      });
      setOtpToken(res.otpToken);
      if (otpNext === 'login') {
        // New phone: OTP is verified, now complete the PIN login.
        await finishPinLogin(res.otpToken);
      } else if (otpNext === 'reset') {
        goTo('forgot');
      } else {
        goTo('create');
      }
    } catch (e) { showAlert('Error', e.message); }
    finally { setLoading(false); }
  }

  async function createPin() {
    if (!account?.name && !name.trim()) return showAlert('', t('nameRequired'));
    if (!PIN_RE.test(pin)) return showAlert('', t('pinLength'));
    if (isWeakPin(pin)) return showAlert('', t('pinWeak'));
    if (pin !== confirmPin) return showAlert('', t('pinMismatch'));
    setLoading(true);
    try {
      const res = await api('/auth/create-pin', {
        method: 'POST',
        body: JSON.stringify({ phone: phone.trim(), pin, role, name: name.trim(), otpToken, deviceId }),
      });
      await finishLogin(res);
    } catch (e) { showAlert('Error', e.message); }
    finally { setLoading(false); }
  }

  async function loginWithPin() {
    if (!PIN_RE.test(pin)) return showAlert('', t('pinLength'));
    setLoading(true);
    try {
      await finishPinLogin();
    } catch (e) {
      if (e.code === 'NEW_DEVICE') {
        // New phone: send one OTP for safety, then finish the login.
        setLoading(false);
        await requestOtp('NEW_DEVICE', 'login');
        return;
      }
      showAlert('Error', e.message);
    }
    finally { setLoading(false); }
  }

  async function resetPin() {
    if (!PIN_RE.test(pin)) return showAlert('', t('pinLength'));
    if (isWeakPin(pin)) return showAlert('', t('pinWeak'));
    if (pin !== confirmPin) return showAlert('', t('pinMismatch'));
    setLoading(true);
    try {
      const res = await api('/auth/reset-pin', {
        method: 'POST',
        body: JSON.stringify({ phone: phone.trim(), pin, role, otpToken, deviceId }),
      });
      await finishLogin(res);
    } catch (e) { showAlert('Error', e.message); }
    finally { setLoading(false); }
  }

  function backToPhone() {
    setOtp('');
    setOtpToken('');
    setOtpInfo(null);
    goTo('phone');
  }

  const titles = {
    phone: isOwner ? t('providerLogin') : t('customerLogin'),
    otp: t('otpTitle'),
    create: t('createPin'),
    pin: t('enterPin'),
    forgot: t('resetPin'),
  };
  const subs = {
    phone: isOwner ? t('providerLoginSub') : t('customerLoginSub'),
    otp: t('otpSub', { phone: otpSentTo || phone.trim() }),
    create: t('createPinSub'),
    pin: t('enterPinSub'),
    forgot: t('resetPinSub'),
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.cream }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingBottom: Math.max(insets.bottom + 24, 30) }} showsVerticalScrollIndicator={false}>
        <LinearGradient colors={heroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, Platform.OS !== 'web' && { paddingTop: Math.max(insets.top + 12, 48) }]}>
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
                <TextInput style={styles.input} placeholder={t('mobileNumber')} placeholderTextColor="#9AA69D" keyboardType="phone-pad" value={phone} onChangeText={setPhone} maxLength={10} autoComplete="tel" />
              </View>
              <GradientButton label={t('continueBtn')} iconRight="arrow-forward" gradient={actionGradient} loading={loading} onPress={checkPhone} style={{ marginTop: 14 }} />
            </>
          )}

          {step === 'otp' && (
            <>
              <View style={styles.otpBanner}>
                <Ionicons name="chatbox-ellipses-outline" size={16} color={colors.greenDeep} />
                <Text style={styles.otpBannerText}>{t('otpSent', { phone: otpSentTo || phone.trim() })}</Text>
              </View>
              <Text style={styles.label}>{t('otpLabel')}</Text>
              <View style={styles.fieldBox}>
                <TextInput
                  ref={otpRef}
                  style={[styles.input, styles.otpInput]}
                  placeholder={t('otpPlaceholder')}
                  placeholderTextColor="#9AA69D"
                  keyboardType="number-pad"
                  value={otp}
                  onChangeText={v => setOtp(v.replace(/\D/g, '').slice(0, 6))}
                  maxLength={6}
                  autoComplete="sms-otp"
                  textContentType="oneTimeCode"
                />
              </View>
              <GradientButton label={t('verifyOtpBtn')} iconRight="arrow-forward" gradient={actionGradient} loading={loading} onPress={verifyOtp} style={{ marginTop: 14 }} />
              {cooldown > 0 ? (
                <View style={styles.resendBtn}>
                  <Text style={styles.resendDisabled}>{t('resendIn', { sec: cooldown })}</Text>
                </View>
              ) : (
                <TouchableOpacity style={styles.resendBtn} onPress={() => requestOtp(otpPurpose, otpNext)} disabled={loading}>
                  <Text style={styles.forgotText}>{t('resendOtp')}</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={styles.backBtn} onPress={backToPhone}>
                <Text style={styles.backText}>← {t('changeNumber')}</Text>
              </TouchableOpacity>
            </>
          )}

          {step === 'create' && (
            <>
              {!account?.name ? (
                <>
                  <Text style={styles.label}>{t('name')} *</Text>
                  <View style={styles.fieldBox}>
                    <TextInput style={styles.input} placeholder={t('yourName')} placeholderTextColor="#9AA69D" value={name} onChangeText={setName} autoCapitalize="words" />
                  </View>
                </>
              ) : (
                <>
                  <Text style={styles.label}>{t('registeredName')}</Text>
                  <View style={styles.fieldBox}>
                    <Text style={styles.input}>{account.name}</Text>
                  </View>
                </>
              )}

              <Text style={styles.label}>{t('pin')}</Text>
              <View style={styles.fieldBox}>
                <TextInput style={styles.input} placeholder="••••" placeholderTextColor="#9AA69D" keyboardType="number-pad" secureTextEntry value={pin} onChangeText={v => setPin(v.replace(/\D/g, ''))} maxLength={4} />
              </View>

              <Text style={styles.label}>{t('confirmPin')}</Text>
              <View style={styles.fieldBox}>
                <TextInput style={styles.input} placeholder="••••" placeholderTextColor="#9AA69D" keyboardType="number-pad" secureTextEntry value={confirmPin} onChangeText={v => setConfirmPin(v.replace(/\D/g, ''))} maxLength={4} />
              </View>

              <Text style={styles.hint}>{t('pinWeak')}</Text>
              <GradientButton label={t('createPinBtn')} iconRight="arrow-forward" gradient={actionGradient} loading={loading} onPress={createPin} style={{ marginTop: 10 }} />
              <TouchableOpacity style={styles.backBtn} onPress={backToPhone}>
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
              <TouchableOpacity style={styles.forgotBtn} onPress={() => requestOtp('RESET', 'reset')} disabled={loading}>
                <Text style={styles.forgotText}>{t('forgotPin')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.backBtn} onPress={() => goTo('phone')}>
                <Text style={styles.backText}>← {t('back')}</Text>
              </TouchableOpacity>
            </>
          )}

          {step === 'forgot' && (
            <>
              <Text style={styles.label}>{t('newPin')}</Text>
              <View style={styles.fieldBox}>
                <TextInput style={styles.input} placeholder="••••" placeholderTextColor="#9AA69D" keyboardType="number-pad" secureTextEntry value={pin} onChangeText={v => setPin(v.replace(/\D/g, ''))} maxLength={4} />
              </View>

              <Text style={styles.label}>{t('confirmPin')}</Text>
              <View style={styles.fieldBox}>
                <TextInput style={styles.input} placeholder="••••" placeholderTextColor="#9AA69D" keyboardType="number-pad" secureTextEntry value={confirmPin} onChangeText={v => setConfirmPin(v.replace(/\D/g, ''))} maxLength={4} />
              </View>

              <Text style={styles.hint}>{t('pinWeak')}</Text>
              <GradientButton label={t('resetPin')} iconRight="arrow-forward" gradient={actionGradient} loading={loading} onPress={resetPin} style={{ marginTop: 10 }} />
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
  hint: { fontSize: 10.5, color: colors.muted, marginTop: 8, lineHeight: 15 },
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
  otpInput: { fontSize: 20, fontWeight: '900', letterSpacing: 8, textAlign: 'center' },
  otpBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: colors.greenSoft,
    borderWidth: 1, borderColor: '#CDE5C5', borderRadius: 11, paddingHorizontal: 10, paddingVertical: 8, marginBottom: 4,
  },
  otpBannerText: { flex: 1, fontSize: 11.5, fontWeight: '700', color: colors.greenDeep },
  resendBtn: { marginTop: 12, alignItems: 'center' },
  resendDisabled: { color: colors.muted, fontWeight: '700', fontSize: 12 },
  forgotBtn: { marginTop: 12, alignItems: 'center' },
  forgotText: { color: colors.orange, fontWeight: '800', fontSize: 12.5 },
  backBtn: { marginTop: 10, alignItems: 'center' },
  backText: { color: colors.muted, fontWeight: '800', fontSize: 12.5 },
});
