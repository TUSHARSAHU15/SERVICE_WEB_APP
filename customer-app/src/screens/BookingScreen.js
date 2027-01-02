import React, { useEffect, useState } from 'react';
import { showAlert } from '../alert';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, ActivityIndicator, ScrollView, Platform, KeyboardAvoidingView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api';
import { useLang } from '../i18n';
import { colors, brandGradient, greenGradient, orangeGradient } from '../theme';
import ScreenHeader from '../components/ScreenHeader';
import { GradientButton, InfoStrip } from '../components/UI';
import { toneAt, serviceIcon } from '../icons';
import { Reveal, PressScale } from '../components/Anim';

function ymd(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

function formatTime(str) {
  if (!str) return '';
  const [hStr, mStr = '00'] = String(str).split(':');
  const h = parseInt(hStr, 10);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}${mStr === '00' ? '' : ':' + mStr} ${ampm}`;
}

export default function BookingScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const { t, lang } = useLang();
  const { shopId } = route.params || {};
  const [step, setStep] = useState('services');
  const [shop, setShop] = useState(null);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState(route.params?.serviceIds || []);
  const [notes, setNotes] = useState('');
  const [days] = useState(() => Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    return { iso: ymd(d), dayNum: d.getDate(), week: d.toLocaleDateString('en-US', { weekday: 'short' }) };
  }));
  const [date, setDate] = useState(ymd(new Date()));
  const [slots, setSlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotId, setSlotId] = useState(route.params?.slotId || null);
  const [couponCode, setCouponCode] = useState('');
  const [couponApplied, setCouponApplied] = useState(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [method, setMethod] = useState('CASH');
  const [submitting, setSubmitting] = useState(false);

  const selectedServices = services.filter(s => selectedIds.includes(s.id));
  const subtotal = selectedServices.reduce((sum, s) => sum + Number(s.price || 0), 0);
  const totalDuration = selectedServices.reduce((sum, s) => sum + (s.durationMin || 30), 0) || 30;
  const discount = couponApplied ? Math.min(couponApplied.discount || 0, subtotal) : 0;
  const finalPayable = Math.max(0, subtotal - discount);
  const selectedSlot = slots.find(s => s.id === slotId);
  const shopName = shop?.name || route.params?.shopName || '';

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const [sh, sv] = await Promise.all([
          api('/shops/' + shopId),
          api('/services/shop/' + shopId),
        ]);
        setShop(sh);
        setServices(sv);
      } catch (e) { showAlert('Error', e.message); }
      finally { setLoading(false); }
    })();
  }, [shopId]);

  useEffect(() => {
    (async () => {
      setLoadingSlots(true);
      try {
        const sl = await api('/slots?shopId=' + shopId + '&date=' + date + '&durationMin=' + totalDuration);
        setSlots(sl);
        setSlotId(prev => (sl.some(s => s.id === prev && !s.isFull) ? prev : null));
      } catch (e) { setSlots([]); }
      finally { setLoadingSlots(false); }
    })();
  }, [date, shopId, totalDuration]);

  async function applyCoupon() {
    const code = couponCode.trim().toUpperCase();
    if (!code) { setCouponApplied(null); return; }
    setApplyingCoupon(true);
    try {
      const res = await api('/bookings/validate-coupon', {
        method: 'POST',
        body: JSON.stringify({ couponCode: code, total: subtotal }),
      });
      setCouponApplied(res);
      showAlert('Coupon Applied', `You saved ₹${res.discount}!`);
    } catch (e) {
      setCouponApplied(null);
      showAlert('Coupon', e.message);
    } finally { setApplyingCoupon(false); }
  }

  function toggleService(id) {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  }

  function handleBack() {
    if (step === 'services') return navigation.goBack();
    setStep(step === 'confirm' ? 'schedule' : 'services');
  }

  async function book() {
    if (!slotId) return showAlert('', t('selectSlotFirst'));
    setSubmitting(true);
    try {
      await api('/bookings', {
        method: 'POST',
        body: JSON.stringify({
          shopId,
          date,
          startTime: selectedSlot.startTime,
          serviceIds: selectedIds,
          couponCode: (couponApplied?.code || couponCode.trim()) || undefined,
          notes: notes.trim() || undefined,
          paymentMethod: method,
        }),
      });
      showAlert(t('bookedTitle'), t('bookedMsg'), [
        { text: 'OK', onPress: () => navigation.reset({ index: 1, routes: [{ name: 'Home' }, { name: 'MyBookings' }] }) },
      ]);
    } catch (e) { showAlert('Error', e.message); }
    finally { setSubmitting(false); }
  }

  const monthLabel = new Date(date + 'T00:00:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const dateLabel = new Date(date + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const stepIndex = step === 'services' ? 0 : step === 'schedule' ? 1 : 2;

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScreenHeader navigation={navigation} brand gradient={brandGradient} onBack={handleBack} />

      <View style={styles.progressRow}>
        {[0, 1, 2].map(i => {
          const on = i <= stepIndex;
          return (
            <Reveal key={`${i}-${on}`} from="fade" duration={320} style={[styles.progressBar, on ? styles.progressBarActive : null]} />
          );
        })}
      </View>

      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: Math.max(insets.bottom + 24, 32) }} showsVerticalScrollIndicator={false}>
        {loading ? <ActivityIndicator style={{ marginTop: 40 }} color={colors.orange} /> : null}

        {!loading && step === 'services' ? (
          <Reveal key="services" from="right" duration={380}>
            <Text style={styles.h1}>{t('selectServicesTitle', { shop: shopName })}</Text>
            <Text style={styles.sub}>{t('selectServicesSub')}</Text>

            {services.length === 0 ? (
              <View style={styles.emptyBox}><Text style={styles.emptyText}>{t('noServices')}</Text></View>
            ) : services.map((s, i) => {
              const checked = selectedIds.includes(s.id);
              return (
                <Reveal key={s.id} delay={80 + Math.min(i, 6) * 55} from="up">
                <PressScale style={styles.svcRow} activeScale={0.98} onPress={() => toggleService(s.id)}>
                  <View style={[styles.checkbox, checked && styles.checkboxOn]}>
                    {checked ? <Ionicons name="checkmark" size={16} color="#fff" /> : null}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.svcRowName}>{lang === 'hi' && s.nameHi ? s.nameHi : s.name}</Text>
                    {s.description ? <Text style={styles.svcRowDesc} numberOfLines={2}>{s.description}</Text> : null}
                    <Text style={styles.svcRowDur}>{s.durationMin || 30} {t('min')}</Text>
                  </View>
                  <Text style={styles.svcRowPrice}>₹ {Number(s.price) % 1 === 0 ? Number(s.price) : Number(s.price).toFixed(2)}</Text>
                </PressScale>
                </Reveal>
              );
            })}

            <Reveal delay={180} from="up" style={styles.totalCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.totalLabel}>{t('totalLabel')}</Text>
                <Text style={styles.totalNames} numberOfLines={2}>
                  {selectedServices.length ? `(${selectedServices.map(s => s.name).join(' + ')})` : t('selectAtLeastOne')}
                </Text>
              </View>
              <Text style={styles.totalAmount}>₹ {subtotal}</Text>
            </Reveal>

            <Reveal delay={240} from="up" style={styles.notesBox}>
              <Ionicons name="create-outline" size={18} color="#7F8B84" />
              <TextInput
                style={styles.notesInput}
                value={notes}
                onChangeText={setNotes}
                placeholder={t('problemPh')}
                placeholderTextColor="#8B978E"
                multiline={false}
              />
            </Reveal>

            <Reveal delay={300} from="up">
            <GradientButton
              label={t('next')}
              iconRight="arrow-forward"
              gradient={greenGradient}
              disabled={selectedIds.length === 0}
              onPress={() => setStep('schedule')}
              style={{ marginTop: 14 }}
            />
            </Reveal>
          </Reveal>
        ) : null}

        {!loading && step === 'schedule' ? (
          <Reveal key="schedule" from="right" duration={380}>
            <Text style={styles.h1}>{t('chooseDateTitle')}</Text>
            <Text style={styles.sub}>{t('chooseDateSub')}</Text>

            <View style={styles.monthRow}>
              <Text style={styles.monthText}>{monthLabel}</Text>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 4 }}>
              {days.map((d, i) => {
                const active = date === d.iso;
                return (
                  <TouchableOpacity key={d.iso} style={[styles.dayCard, active && styles.dayCardActive]} onPress={() => setDate(d.iso)}>
                    <Text style={[styles.dayWeek, active && styles.dayTextLight]}>{d.week}</Text>
                    <Text style={[styles.dayNum, active && styles.dayTextLight]}>{d.dayNum}</Text>
                    <Text style={[styles.daySub, active && styles.dayTextLight]}>
                      {i === 0 ? t('todayLabel') : i === 1 ? t('tomorrowLabel') : ' '}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={[styles.h2, { marginTop: 16 }]}>{t('chooseTime')}</Text>
            {loadingSlots ? (
              <ActivityIndicator style={{ marginTop: 16 }} color={colors.orange} />
            ) : slots.length === 0 ? (
              <View style={styles.emptyBox}><Text style={styles.emptyText}>{t('noSlots')}</Text></View>
            ) : (
              <>
              <View style={styles.slotGrid}>
                {slots.map((s, i) => {
                  const active = slotId === s.id;
                  const full = !!s.isFull;
                  const free = s.freeCount ?? (full ? 0 : 1);
                  const total = s.totalCount ?? Math.max(free, 1);
                  const low = !full && total > 1 && free / total <= 0.5;
                  return (
                    <Reveal key={s.id} delay={Math.min(i, 14) * 28} from="zoom" style={styles.slotWrap}>
                    <PressScale
                      style={[
                        styles.slotChip,
                        low && styles.slotChipLow,
                        full && styles.slotChipFull,
                        active && styles.slotChipActive,
                      ]}
                      activeScale={full ? 1 : 0.93}
                      onPress={() => { if (!full) setSlotId(s.id); }}
                    >
                      <Text style={[styles.slotText, low && styles.slotTextLow, full && styles.slotTextFull, active && styles.dayTextLight]}>
                        {full ? t('slotFull') : formatTime(s.startTime)}
                      </Text>
                      {active ? <Ionicons name="checkmark" size={13} color="#fff" /> : null}
                    </PressScale>
                    </Reveal>
                  );
                })}
              </View>
              <View style={styles.legendRow}>
                <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: colors.greenSoft, borderColor: '#C4E0BE', borderWidth: 1.2 }]} /><Text style={styles.legendText}>{t('available')}</Text></View>
                <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: '#FFF8E1', borderColor: '#F3DF9A', borderWidth: 1.2 }]} /><Text style={styles.legendText}>Few left</Text></View>
                <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: '#FDECEC', borderColor: '#F3C4C2', borderWidth: 1.2 }]} /><Text style={styles.legendText}>{t('slotFull')}</Text></View>
              </View>
              </>
            )}

            <GradientButton
              label={t('next')}
              iconRight="arrow-forward"
              gradient={greenGradient}
              disabled={!slotId}
              onPress={() => setStep('confirm')}
              style={{ marginTop: 18 }}
            />
          </Reveal>
        ) : null}

        {!loading && step === 'confirm' ? (
          <Reveal key="confirm" from="right" duration={380}>
            <Text style={styles.h1}>{t('bookingDetails')}</Text>

            <Reveal delay={80} from="up" style={styles.shopCard}>
              <View style={[styles.shopIco, { backgroundColor: toneAt(0).circleBg }]}>
                <Ionicons name={serviceIcon(shop?.category) || 'construct'} size={22} color={toneAt(0).ico} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.shopName}>{shopName}</Text>
                <View style={styles.metaRow}>
                  <Ionicons name="star" size={12} color={colors.yellow} />
                  <Text style={styles.metaText}> {Number(shop?.rating || 0).toFixed(1)}</Text>
                  <Text style={styles.metaText}> • {shop?.category?.name || ''}</Text>
                </View>
                {shop?.address ? (
                  <View style={styles.metaRow}>
                    <Ionicons name="location" size={12} color={colors.green} />
                    <Text style={styles.metaText} numberOfLines={1}> {shop.address}</Text>
                  </View>
                ) : null}
              </View>
            </Reveal>

            <Reveal delay={140} from="up" style={styles.serviceCard}>
              <View style={styles.serviceCardHead}>
                <View style={styles.serviceCardIco}>
                  <Ionicons name="construct" size={16} color="#fff" />
                </View>
                <Text style={styles.serviceCardTitle}>{t('serviceDetails')}</Text>
              </View>
              <Text style={styles.serviceCardNames}>{selectedServices.map(s => s.name).join(' + ')}</Text>
              <Text style={styles.serviceCardSub}>{totalDuration} {t('min')}</Text>
              <View style={styles.serviceCardDivider} />
              <View style={styles.serviceCardMetaRow}>
                <View style={styles.serviceMetaItem}>
                  <Ionicons name="calendar" size={15} color={colors.orange} />
                  <Text style={styles.serviceMetaText}>{dateLabel}</Text>
                </View>
                <View style={styles.serviceMetaItem}>
                  <Ionicons name="time" size={15} color={colors.orange} />
                  <Text style={styles.serviceMetaText}>{formatTime(selectedSlot?.startTime)}</Text>
                </View>
              </View>
            </Reveal>

            <Reveal delay={200} from="up" style={styles.billCard}>
              <Text style={styles.billTitle}>{t('billDetails')}</Text>
              <View style={styles.billRow}>
                <Text style={styles.billLabel}>{t('serviceFee')}</Text>
                <Text style={styles.billValue}>₹{subtotal}</Text>
              </View>
              <View style={styles.billRow}>
                <Text style={styles.billLabel}>{t('platformFee')}</Text>
                <Text style={[styles.billValue, { color: colors.green }]}>{t('free')}</Text>
              </View>

              <View style={styles.couponBox}>
                <Ionicons name="ticket-outline" size={16} color={colors.orange} />
                <TextInput
                  style={styles.couponInput}
                  value={couponCode}
                  onChangeText={v => { setCouponCode(v); if (couponApplied) setCouponApplied(null); }}
                  placeholder={t('couponCode')}
                  placeholderTextColor="#8B978E"
                  autoCapitalize="characters"
                />
                <TouchableOpacity style={styles.applyCouponBtn} onPress={applyCoupon} disabled={applyingCoupon}>
                  {applyingCoupon ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.applyCouponText}>Apply</Text>}
                </TouchableOpacity>
              </View>

              {discount > 0 ? (
                <View style={[styles.billRow, { marginTop: 8, marginBottom: 0 }]}>
                  <Text style={[styles.billLabel, { color: colors.greenDeep }]}>Coupon Discount ({couponApplied?.code})</Text>
                  <Text style={[styles.billValue, { color: colors.greenDeep }]}>-₹{discount}</Text>
                </View>
              ) : null}

              <Text style={styles.methodLabel}>{t('paymentMethod')}</Text>
              <View style={styles.methodRow}>
                {['CASH', 'UPI', 'ONLINE'].map(m => {
                  const active = method === m;
                  return (
                    <TouchableOpacity key={m} style={[styles.methodChip, active && styles.methodChipActive]} onPress={() => setMethod(m)}>
                      <Text style={[styles.methodText, active && { color: '#fff' }]}>{m === 'ONLINE' ? 'Online' : m === 'CASH' ? 'Cash' : 'UPI'}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {method !== 'CASH' ? (
                <Text style={styles.methodHint}>Pay via {method} directly to the technician / shop after service.</Text>
              ) : null}

              <View style={styles.billDivider} />
              <View style={styles.totalRow}>
                <Text style={styles.totalPayable}>{t('totalPayable')}</Text>
                <Text style={styles.totalBig}>₹{finalPayable}</Text>
              </View>
            </Reveal>

            <Reveal delay={260} from="up">
            <GradientButton
              label={t('bookNow')}
              gradient={orangeGradient}
              loading={submitting}
              onPress={book}
              style={{ marginTop: 14 }}
            />
            </Reveal>

            <Reveal delay={320} from="up" style={styles.noteRow}>
              <Ionicons name="shield-checkmark" size={14} color={colors.green} />
              <Text style={styles.noteText}>{t('securePay')}</Text>
            </Reveal>
            <Reveal delay={360} from="up">
              <InfoStrip icon="lock-closed" text={t('rateClear')} tone="orange" style={{ marginTop: 10 }} />
            </Reveal>
          </Reveal>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.cream },
  progressRow: { flexDirection: 'row', gap: 6, paddingHorizontal: 14, paddingTop: 10 },
  progressBar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: '#E2E7DE' },
  progressBarActive: { backgroundColor: colors.orange },
  h1: { fontSize: 21, fontWeight: '900', color: colors.ink, lineHeight: 27 },
  h2: { fontSize: 16.5, fontWeight: '900', color: colors.ink, marginBottom: 8 },
  sub: { fontSize: 12, color: colors.muted, marginTop: 4, marginBottom: 14 },
  emptyBox: { backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: colors.line, padding: 18, alignItems: 'center', marginVertical: 8 },
  emptyText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  svcRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 14,
    borderWidth: 1.4, borderColor: colors.line, padding: 12, marginBottom: 9,
  },
  checkbox: { width: 25, height: 25, borderRadius: 8, borderWidth: 2, borderColor: '#C9D2CB', alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  checkboxOn: { backgroundColor: colors.green, borderColor: colors.green },
  svcRowName: { fontSize: 14, fontWeight: '800', color: colors.ink },
  svcRowDesc: { fontSize: 11, color: colors.muted, marginTop: 2, lineHeight: 15 },
  svcRowDur: { fontSize: 10.5, color: colors.muted, marginTop: 1 },
  svcRowPrice: { fontSize: 14.5, fontWeight: '900', color: colors.orangeDeep },
  totalCard: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#EDF7E8', borderRadius: 16,
    borderWidth: 1.4, borderColor: '#C7E1BF', padding: 14, marginTop: 4, marginBottom: 12,
  },
  totalLabel: { fontSize: 16, fontWeight: '900', color: colors.ink },
  totalNames: { fontSize: 10.5, color: colors.muted, marginTop: 3 },
  totalAmount: { fontSize: 26, fontWeight: '900', color: colors.greenDeep },
  notesBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', borderRadius: 14,
    borderWidth: 1.4, borderColor: colors.line, paddingHorizontal: 12, height: 46,
  },
  notesInput: { flex: 1, fontSize: 13, color: colors.ink, paddingVertical: 0 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14, marginBottom: 10 },
  monthText: { fontSize: 14.5, fontWeight: '900', color: colors.ink },
  dayCard: {
    width: 66, paddingVertical: 10, borderRadius: 14, borderWidth: 1.4, borderColor: colors.line,
    backgroundColor: '#fff', alignItems: 'center',
  },
  dayCardActive: { backgroundColor: colors.orange, borderColor: colors.orange },
  dayWeek: { fontSize: 10, fontWeight: '800', color: colors.muted, textTransform: 'uppercase' },
  dayNum: { fontSize: 20, fontWeight: '900', color: colors.ink, marginTop: 2 },
  daySub: { fontSize: 9, fontWeight: '700', color: colors.green, marginTop: 1 },
  dayTextLight: { color: '#fff' },
  slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slotWrap: { width: '31.5%' },
  slotChip: {
    width: '100%', paddingVertical: 11, borderRadius: 12, borderWidth: 1.4, borderColor: '#C4E0BE',
    backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 4,
  },
  slotChipLow: { backgroundColor: '#FFF8E1', borderColor: '#F3DF9A' },
  slotChipActive: { backgroundColor: colors.orange, borderColor: colors.orange },
  slotChipFull: { backgroundColor: '#FDECEC', borderColor: '#F3C4C2' },
  slotText: { fontSize: 12, fontWeight: '800', color: colors.greenDeep },
  slotTextLow: { color: '#8A6400' },
  slotTextFull: { color: '#B04A4A', fontSize: 11, letterSpacing: 0.4 },
  legendRow: { flexDirection: 'row', gap: 16, marginTop: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 12, height: 12, borderRadius: 4 },
  legendText: { fontSize: 11, color: colors.muted, fontWeight: '700' },
  shopCard: {
    flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 16,
    borderWidth: 1, borderColor: colors.line, padding: 12, marginTop: 12,
  },
  shopIco: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  shopName: { fontSize: 15.5, fontWeight: '900', color: colors.ink },
  metaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 3 },
  metaText: { fontSize: 11, color: colors.muted, fontWeight: '600' },
  serviceCard: { backgroundColor: '#E9F6E5', borderRadius: 16, borderWidth: 1.4, borderColor: '#BFDDB7', padding: 14, marginTop: 12 },
  serviceCardHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  serviceCardIco: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  serviceCardTitle: { fontSize: 15, fontWeight: '900', color: colors.greenDeep },
  serviceCardNames: { fontSize: 13.5, fontWeight: '800', color: colors.ink, marginTop: 8 },
  serviceCardSub: { fontSize: 11, color: colors.muted, marginTop: 2 },
  serviceCardDivider: { height: 1, backgroundColor: '#C7E1BF', marginVertical: 10 },
  serviceCardMetaRow: { flexDirection: 'row', gap: 18 },
  serviceMetaItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  serviceMetaText: { fontSize: 12.5, fontWeight: '800', color: colors.ink },
  billCard: { backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 14, marginTop: 12 },
  billTitle: { fontSize: 15.5, fontWeight: '900', color: colors.ink, marginBottom: 10 },
  billRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  billLabel: { fontSize: 12.5, color: colors.muted, fontWeight: '600' },
  billValue: { fontSize: 13, fontWeight: '800', color: colors.ink },
  couponBox: {
    flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1.2, borderColor: colors.line,
    borderRadius: 11, paddingHorizontal: 10, height: 42, marginTop: 4,
  },
  couponInput: { flex: 1, fontSize: 12.5, color: colors.ink, paddingVertical: 0 },
  applyCouponBtn: { backgroundColor: colors.orange, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  applyCouponText: { color: '#fff', fontSize: 11.5, fontWeight: '900' },
  methodHint: { fontSize: 11, color: colors.muted, marginTop: 6, fontWeight: '600' },
  methodLabel: { fontSize: 10.5, fontWeight: '800', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.4, marginTop: 12, marginBottom: 6 },
  methodRow: { flexDirection: 'row', gap: 8 },
  methodChip: { flex: 1, paddingVertical: 9, borderRadius: 11, borderWidth: 1.2, borderColor: colors.line, alignItems: 'center', backgroundColor: '#fff' },
  methodChipActive: { backgroundColor: colors.green, borderColor: colors.green },
  methodText: { fontSize: 12, fontWeight: '800', color: colors.ink },
  billDivider: { height: 1, backgroundColor: colors.line, marginVertical: 12 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totalPayable: { fontSize: 14, fontWeight: '900', color: colors.ink },
  totalBig: { fontSize: 24, fontWeight: '900', color: colors.greenDeep },
  noteRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, marginTop: 10 },
  noteText: { fontSize: 11, color: colors.muted, fontWeight: '700' },
});
