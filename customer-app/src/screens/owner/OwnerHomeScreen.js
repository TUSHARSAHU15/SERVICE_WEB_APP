import React, { useCallback, useState } from 'react';
import { showAlert } from '../../alert';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Alert, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api';
import { useLang } from '../../i18n';
import { useFocusEffect } from '@react-navigation/native';
import { colors, headerGradient, orangeGradient } from '../../theme';
import { useAuth } from '../../auth';
import { BrandMark } from '../../components/BrandLogo';
import NotificationBell from '../../components/NotificationBell';
import BottomNav from '../../components/BottomNav';
import { Avatar, GradientButton, OutlineButton, StatusPill } from '../../components/UI';
import { Reveal, PressScale, Pulse } from '../../components/Anim';

function formatTime(str) {
  if (!str) return '';
  const [hStr, mStr = '00'] = String(str).split(':');
  const h = parseInt(hStr, 10);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}${mStr === '00' ? '' : ':' + mStr} ${ampm}`;
}

export default function OwnerHomeScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { t } = useLang();
  const { user } = useAuth();
  const [shops, setShops] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const [s, b] = await Promise.all([
        api('/shops/owner/mine'),
        api('/bookings/owner'),
      ]);
      setShops(s);
      setBookings(b);
    } catch (e) { showAlert('Error', e.message); }
    finally { setLoading(false); }
  }

  useFocusEffect(useCallback(() => { load(); }, []));

  const pendingList = bookings.filter(b => b.status === 'PENDING');
  const req = pendingList[0];

  async function act(id, action) {
    try {
      await api('/bookings/' + id + '/' + action, { method: 'POST' });
      load();
    } catch (e) { showAlert('Error', e.message); }
  }

  async function chatCustomer(b) {
    try {
      const chat = await api('/chat/start', { method: 'POST', body: JSON.stringify({ shopId: b.shopId, bookingId: b.id }) });
      navigation.navigate('Chat', { chatId: chat.id, title: b.customer?.name || t('customerLabel') });
    } catch (e) { showAlert('Error', e.message); }
  }

  const reqDuration = req ? (req.services || []).reduce((sum, x) => sum + (x.service?.durationMin || 30), 0) || 30 : 30;
  const reqServices = req ? (req.services || []).map(x => x.service?.name).filter(Boolean).join(', ') : '';

  const quick = [
    { label: t('myShops'), icon: 'storefront', color: colors.orange, bg: colors.orangeSoft, screen: 'OwnerShops' },
    { label: t('bookings'), icon: 'calendar', color: colors.green, bg: colors.greenSoft, screen: 'OwnerBookings', params: {} },
    { label: t('earnings'), icon: 'wallet', color: colors.green, bg: colors.greenSoft, screen: 'OwnerEarnings' },
    { label: t('chats'), icon: 'chatbubble-ellipses', color: '#C98A10', bg: '#FFF1D2', screen: 'ChatList' },
  ];

  return (
    <View style={styles.container}>
      <LinearGradient colors={headerGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.top, { paddingTop: Platform.OS === 'web' ? 18 : Math.max(insets.top + 10, 44) }]}>
        <View style={styles.topRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <BrandMark size={34} />
            <Text style={styles.brandText}>MR. MISTRI</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <NotificationBell navigation={navigation} light />
            <Avatar name={user?.name || 'Owner'} size={38} bg="#fff" color={colors.orangeDeep} />
          </View>
        </View>
        <Text style={styles.topTitle}>{t('dashboard')}</Text>
        <View style={styles.verifiedRow}>
          <Ionicons name="shield-checkmark" size={14} color="#fff" />
          <Text style={styles.verifiedText}>{t('verifiedPartner')}</Text>
        </View>
      </LinearGradient>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14, marginTop: -26, paddingBottom: 20 }} showsVerticalScrollIndicator={false}>
        {loading ? <ActivityIndicator style={{ marginTop: 30 }} color={colors.orange} /> : null}

        {!loading && req ? (
          <Reveal from="up" duration={460} style={styles.reqCard}>
            <View style={styles.reqPills}>
              <Pulse min={0.94} max={1.06} duration={900}>
                <View style={styles.newPill}>
                  <Ionicons name="flash" size={11} color="#fff" />
                  <Text style={styles.newPillText}>{t('newBooking')}{pendingList.length > 1 ? ` (${pendingList.length})` : ''}</Text>
                </View>
              </Pulse>
            </View>

            <View style={styles.custRow}>
              <Avatar name={req.customer?.name || 'Customer'} size={48} bg={colors.orange} />
              <View style={{ flex: 1 }}>
                <Text style={styles.custLabel}>{t('customerLabel')}</Text>
                <Text style={styles.custName} numberOfLines={1}>{req.customer?.name || t('customerLabel')}</Text>
              </View>
              <StatusPill status="PENDING" label={t('pending')} />
            </View>

            <View style={styles.locStrip}>
              <Ionicons name="location" size={14} color={colors.green} />
              <Text style={styles.locStripText} numberOfLines={1}>
                {req.shop?.name || ''}{req.shop?.address ? ' • ' + req.shop.address : ''}
              </Text>
            </View>
            <Text style={styles.reqWhen}>
              {new Date(req.date).toLocaleDateString()} · {formatTime(req.startTime)}
            </Text>
            {reqServices ? <Text style={styles.reqServices}>{reqServices}</Text> : null}

            <View style={styles.tileRow}>
              <View style={styles.tile}>
                <View style={[styles.tileIco, { backgroundColor: colors.orangeSoft }]}>
                  <Ionicons name="cash" size={17} color={colors.orange} />
                </View>
                <Text style={styles.tileLabel}>{t('kitnaLagega')}</Text>
                <Text style={styles.tileValue}>₹{req.totalAmount}</Text>
              </View>
              <View style={styles.tile}>
                <View style={[styles.tileIco, { backgroundColor: colors.greenSoft }]}>
                  <Ionicons name="time" size={17} color={colors.green} />
                </View>
                <Text style={styles.tileLabel}>{t('kitnaTime')}</Text>
                <Text style={styles.tileValue}>{t('durationMinLabel', { min: reqDuration })}</Text>
              </View>
            </View>

            <GradientButton label={t('acceptBooking')} gradient={orangeGradient} onPress={() => act(req.id, 'accept')} style={{ marginTop: 4 }} />
            <View style={styles.reqActions}>
              <OutlineButton label={t('rejectBooking')} icon="close" color={colors.red} style={{ flex: 1, borderColor: '#F0C3C1', backgroundColor: '#FFF6F6' }} onPress={() => act(req.id, 'reject')} />
              <OutlineButton label={t('chat')} icon="chatbubble-ellipses-outline" color={colors.green} style={{ flex: 1 }} onPress={() => chatCustomer(req)} />
            </View>

            {pendingList.length > 1 ? (
              <TouchableOpacity style={styles.morePending} onPress={() => navigation.navigate('OwnerBookings', {})}>
                <Text style={styles.morePendingText}>+{pendingList.length - 1} {t('pending')}</Text>
                <Ionicons name="chevron-forward" size={15} color={colors.orange} />
              </TouchableOpacity>
            ) : null}
          </Reveal>
        ) : null}

        {!loading && !req ? (
          <Reveal from="zoom" style={styles.emptyRequest}>
            <View style={styles.emptyRequestIco}><Ionicons name="checkmark-done" size={26} color={colors.green} /></View>
            <Text style={styles.emptyRequestText}>{t('noPendingBooking')}</Text>
          </Reveal>
        ) : null}

        <Reveal delay={160} from="up" style={styles.statsRow}>
          <View style={[styles.stat, { backgroundColor: '#FFF7EE', borderColor: '#F2D6B8' }]}>
            <Ionicons name="storefront" size={18} color={colors.orange} />
            <Text style={styles.statVal}>{shops.length}</Text>
            <Text style={styles.statLabel}>{t('myShops')}</Text>
          </View>
          <View style={[styles.stat, { backgroundColor: '#F2FBF0', borderColor: '#CFE5C9' }]}>
            <Ionicons name="calendar" size={18} color={colors.green} />
            <Text style={styles.statVal}>{bookings.length}</Text>
            <Text style={styles.statLabel}>{t('bookings')}</Text>
          </View>
          <View style={[styles.stat, { backgroundColor: '#EAF5FB', borderColor: '#C6E1F1' }]}>
            <Ionicons name="hourglass" size={18} color={colors.green} />
            <Text style={styles.statVal}>{pendingList.length}</Text>
            <Text style={styles.statLabel}>{t('pending')}</Text>
          </View>
        </Reveal>

        <View style={styles.quickGrid}>
          {quick.map((q, i) => (
            <Reveal key={q.screen} delay={240 + i * 60} from="zoom" style={styles.quickWrap}>
            <PressScale style={styles.quickCard} activeScale={0.96} onPress={() => navigation.navigate(q.screen, q.params)}>
              <View style={[styles.quickIco, { backgroundColor: q.bg }]}>
                <Ionicons name={q.icon} size={20} color={q.color} />
              </View>
              <Text style={styles.quickLabel}>{q.label}</Text>
              <Ionicons name="chevron-forward" size={16} color="#B4BDB6" />
            </PressScale>
            </Reveal>
          ))}
        </View>
      </ScrollView>

      <BottomNav navigation={navigation} active="home" owner />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.cream },
  top: { paddingTop: 44, paddingHorizontal: 16, paddingBottom: 48, borderBottomLeftRadius: 26, borderBottomRightRadius: 26 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandText: { color: '#fff', fontSize: 19, fontWeight: '900' },
  topTitle: { color: '#fff', fontSize: 23, fontWeight: '900', marginTop: 14 },
  verifiedRow: {
    flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', marginTop: 6,
    backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 99,
  },
  verifiedText: { color: '#fff', fontSize: 10.5, fontWeight: '800' },
  reqCard: {
    backgroundColor: '#fff', borderRadius: 20, padding: 14, borderWidth: 1, borderColor: colors.line,
    shadowColor: '#000', shadowOpacity: 0.07, shadowRadius: 10, elevation: 3, marginBottom: 14,
  },
  reqPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  newPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.orange, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8 },
  newPillText: { color: '#fff', fontSize: 9.5, fontWeight: '900', letterSpacing: 0.3 },
  custRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  custLabel: { fontSize: 10.5, color: colors.muted, fontWeight: '700' },
  custName: { fontSize: 18, fontWeight: '900', color: colors.ink, marginTop: 1 },
  locStrip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#F6F8F3', borderRadius: 10,
    paddingHorizontal: 10, paddingVertical: 8, marginTop: 12,
  },
  locStripText: { flex: 1, fontSize: 11.5, fontWeight: '700', color: '#435247' },
  reqWhen: { fontSize: 11.5, color: colors.muted, fontWeight: '700', marginTop: 8 },
  reqServices: { fontSize: 11.5, color: colors.ink, fontWeight: '700', marginTop: 3 },
  tileRow: { flexDirection: 'row', gap: 10, marginTop: 12, marginBottom: 12 },
  tile: {
    flex: 1, backgroundColor: '#FAFBF7', borderRadius: 14, borderWidth: 1, borderColor: colors.line,
    paddingVertical: 11, alignItems: 'center',
  },
  tileIco: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', marginBottom: 5 },
  tileLabel: { fontSize: 10.5, color: colors.muted, fontWeight: '700' },
  tileValue: { fontSize: 16, fontWeight: '900', color: colors.ink, marginTop: 2 },
  reqActions: { flexDirection: 'row', gap: 8, marginTop: 8 },
  morePending: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3, marginTop: 12 },
  morePendingText: { fontSize: 12, fontWeight: '800', color: colors.orangeDeep },
  emptyRequest: {
    backgroundColor: '#fff', borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 20,
    alignItems: 'center', marginBottom: 14,
  },
  emptyRequestIco: { width: 50, height: 50, borderRadius: 25, backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  emptyRequestText: { fontSize: 12.5, fontWeight: '700', color: colors.muted, textAlign: 'center' },
  statsRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  stat: { flex: 1, borderRadius: 15, borderWidth: 1, paddingVertical: 11, alignItems: 'center' },
  statVal: { fontSize: 20, fontWeight: '900', color: colors.ink, marginTop: 4 },
  statLabel: { fontSize: 10, color: colors.muted, fontWeight: '700', marginTop: 1 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  quickWrap: { width: '48.5%', marginBottom: 9 },
  quickCard: {
    width: '100%', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff',
    borderRadius: 15, borderWidth: 1, borderColor: colors.line, padding: 11,
  },
  quickIco: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  quickLabel: { flex: 1, fontSize: 12.5, fontWeight: '800', color: colors.ink },
});
