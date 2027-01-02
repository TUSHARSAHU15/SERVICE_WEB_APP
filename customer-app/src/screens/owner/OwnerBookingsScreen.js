import React, { useCallback, useState } from 'react';
import { showAlert } from '../../alert';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, Alert, ActivityIndicator, ScrollView } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api';
import { useLang } from '../../i18n';
import { colors } from '../../theme';
import ScreenHeader from '../../components/ScreenHeader';
import BottomNav from '../../components/BottomNav';
import { Avatar, StatusPill } from '../../components/UI';
import { toneAt } from '../../icons';
import { Reveal, PressScale } from '../../components/Anim';

function formatTime(str) {
  if (!str) return '';
  const [hStr, mStr = '00'] = String(str).split(':');
  const h = parseInt(hStr, 10);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}${mStr === '00' ? '' : ':' + mStr} ${ampm}`;
}

export default function OwnerBookingsScreen({ route, navigation }) {
  const { t } = useLang();
  const shopId = route.params?.shopId;
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');

  async function load() {
    setLoading(true);
    try {
      const qs = statusFilter ? '?status=' + statusFilter : '';
      const data = await api('/bookings/owner' + qs);
      setBookings(shopId ? data.filter(b => b.shopId === shopId) : data);
    } catch (e) { showAlert('Error', e.message); }
    finally { setLoading(false); }
  }

  useFocusEffect(useCallback(() => { load(); }, [statusFilter, shopId]));

  async function act(id, action) {
    try {
      await api('/bookings/' + id + '/' + action, { method: 'POST' });
      load();
    } catch (e) { showAlert('Error', e.message); }
  }

  async function markPaid(b) {
    const method = b.payment?.method || 'CASH';
    showAlert('Mark as Paid', `Confirm payment received (${method}) for ₹${b.totalAmount}?`, [
      { text: t('cancel'), style: 'cancel' },
      {
        text: 'Mark Paid',
        onPress: async () => {
          try {
            await api('/payments', { method: 'POST', body: JSON.stringify({ bookingId: b.id, method }) });
            load();
          } catch (e) { showAlert('Error', e.message); }
        },
      },
    ]);
  }

  async function startChat(b) {
    try {
      const chat = await api('/chat/start', { method: 'POST', body: JSON.stringify({ shopId: b.shopId, bookingId: b.id }) });
      navigation.navigate('Chat', { chatId: chat.id, title: b.customer?.name || t('customerLabel') });
    } catch (e) { showAlert('Error', e.message); }
  }

  const filters = ['', 'PENDING', 'ACCEPTED', 'CONFIRMED', 'COMPLETED', 'REJECTED', 'CANCELLED'];

  return (
    <View style={styles.container}>
      <ScreenHeader navigation={navigation} title={t('bookings')} />
      <View style={styles.filterWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 14, paddingVertical: 10 }}>
          {filters.map(s => (
            <PressScale key={s || 'all'} style={[styles.chip, statusFilter === s && styles.chipActive]} activeScale={0.94} onPress={() => setStatusFilter(s)}>
              <Text style={[styles.chipText, statusFilter === s && styles.chipTextActive]}>{s || t('all')}</Text>
            </PressScale>
          ))}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={colors.orange} />
        </View>
      ) : (
        <FlatList
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 20 }}
          data={bookings}
          keyExtractor={b => b.id}
          renderItem={({ item: b, index }) => {
            const tone = toneAt(index);
            const names = (b.services || []).map(x => x.service?.name).filter(Boolean).join(', ');
            return (
              <Reveal delay={Math.min(index, 7) * 65} from="up">
              <View style={styles.card}>
                <View style={styles.headRow}>
                  <Avatar name={b.customer?.name || 'Customer'} size={42} bg={tone.circleBg} color={tone.ico} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title} numberOfLines={1}>{b.customer?.name || t('customerLabel')}</Text>
                    <Text style={styles.meta} numberOfLines={1}>{b.shop?.name || ''}</Text>
                  </View>
                  <StatusPill status={b.status} />
                </View>

                <View style={styles.whenRow}>
                  <Ionicons name="time-outline" size={13} color={colors.muted} />
                  <Text style={styles.whenText}>{new Date(b.date).toLocaleDateString()} · {formatTime(b.startTime)}</Text>
                </View>

                {names ? (
                  <View style={styles.namesRow}>
                    <Ionicons name="list" size={13} color={colors.muted} />
                    <Text style={styles.namesText}> {names}</Text>
                  </View>
                ) : null}

                <View style={styles.whenRow}>
                  <Ionicons name="person-outline" size={13} color={colors.muted} />
                  <Text style={styles.whenText}>
                    {b.mistri?.name ? t('assignedMistri', { name: b.mistri.name }) : t('notAssigned')}
                    {b.extendedMin ? ` · ${t('extraTime', { min: b.extendedMin })}` : ''}
                  </Text>
                </View>

                <View style={styles.amountRow}>
                  <Text style={styles.amount}>₹{b.totalAmount}</Text>
                  {b.payment?.method ? <View style={styles.payPill}><Text style={styles.payPillText}>{b.payment.method}</Text></View> : null}
                  {b.payment?.status === 'PAID' ? (
                    <View style={[styles.payPill, { backgroundColor: colors.greenSoft }]}><Text style={[styles.payPillText, { color: colors.greenDeep }]}>PAID</Text></View>
                  ) : null}
                </View>

                <View style={styles.actions}>
                  {b.status === 'PENDING' ? (
                    <>
                      <TouchableOpacity style={[styles.actBtn, { backgroundColor: colors.green, borderColor: colors.green }]} onPress={() => act(b.id, 'accept')}>
                        <Ionicons name="checkmark" size={15} color="#fff" />
                        <Text style={styles.actText}>{t('accept')}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={[styles.actBtn, styles.actRed]} onPress={() => act(b.id, 'reject')}>
                        <Ionicons name="close" size={15} color={colors.red} />
                        <Text style={[styles.actText, { color: colors.red }]}>{t('reject')}</Text>
                      </TouchableOpacity>
                    </>
                  ) : null}
                  {['ACCEPTED', 'CONFIRMED'].includes(b.status) ? (
                    <>
                      <TouchableOpacity style={[styles.actBtn, { backgroundColor: colors.orange, borderColor: colors.orange }]} onPress={() => act(b.id, 'complete')}>
                        <Ionicons name="checkmark-done" size={15} color="#fff" />
                        <Text style={styles.actText}>{t('workComplete')}</Text>
                      </TouchableOpacity>
                      {(b.extendedMin || 0) < 180 ? (
                        <TouchableOpacity style={[styles.actBtn, { backgroundColor: '#FFF7EE', borderColor: '#F0C994' }]} onPress={() => act(b.id, 'extend')}>
                          <Ionicons name="time-outline" size={14} color={colors.orangeDeep} />
                          <Text style={[styles.actText, { color: colors.orangeDeep }]}>{t('extendTime')}</Text>
                        </TouchableOpacity>
                      ) : null}
                    </>
                  ) : null}
                  {['ACCEPTED', 'CONFIRMED', 'COMPLETED'].includes(b.status) && b.payment?.status !== 'PAID' ? (
                    <TouchableOpacity style={[styles.actBtn, { backgroundColor: colors.greenSoft, borderColor: colors.green }]} onPress={() => markPaid(b)}>
                      <Ionicons name="cash-outline" size={14} color={colors.greenDeep} />
                      <Text style={[styles.actText, { color: colors.greenDeep }]}>Mark Paid</Text>
                    </TouchableOpacity>
                  ) : null}
                  <TouchableOpacity style={[styles.actBtn, { backgroundColor: '#fff', borderColor: colors.green }]} onPress={() => startChat(b)}>
                    <Ionicons name="chatbubble-ellipses-outline" size={14} color={colors.green} />
                    <Text style={[styles.actText, { color: colors.green }]}>{t('chat')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
              </Reveal>
            );
          }}
          ListEmptyComponent={
            <Reveal from="zoom">
            <View style={styles.emptyCard}>
              <View style={styles.emptyIco}><Ionicons name="calendar-outline" size={28} color={colors.orange} /></View>
              <Text style={styles.emptyTitle}>{t('noBookings')}</Text>
            </View>
            </Reveal>
          }
        />
      )}
      <BottomNav navigation={navigation} active="bookings" owner />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.cream },
  loadingBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  filterWrap: { backgroundColor: 'transparent' },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line },
  chipActive: { backgroundColor: colors.orange, borderColor: colors.orange },
  chipText: { color: colors.ink, fontSize: 11.5, fontWeight: '700' },
  chipTextActive: { color: '#fff', fontWeight: '900' },
  card: {
    backgroundColor: '#fff', padding: 13, borderRadius: 16, marginBottom: 10, borderWidth: 1,
    borderColor: colors.line, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 5, elevation: 1,
  },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 14.5, fontWeight: '900', color: colors.ink },
  meta: { color: colors.muted, fontSize: 11.5, marginTop: 2, fontWeight: '600' },
  whenRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 9 },
  whenText: { color: colors.muted, fontSize: 11.5, fontWeight: '700' },
  namesRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 9, backgroundColor: '#F7F8F4', borderRadius: 9, padding: 8 },
  namesText: { flex: 1, fontSize: 11.5, color: '#435247', fontWeight: '600' },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 9 },
  amount: { fontSize: 16, fontWeight: '900', color: colors.greenDeep },
  payPill: { backgroundColor: colors.greenSoft, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
  payPillText: { fontSize: 9.5, fontWeight: '900', color: colors.greenDeep },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 10 },
  actBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 11, paddingVertical: 8,
    borderRadius: 10, borderWidth: 1.3, borderColor: colors.line,
  },
  actRed: { backgroundColor: '#FFF6F6', borderColor: '#F0C3C1' },
  actText: { color: '#fff', fontSize: 11.5, fontWeight: '800' },
  emptyCard: { backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 26, alignItems: 'center', marginTop: 10 },
  emptyIco: { width: 58, height: 58, borderRadius: 29, backgroundColor: colors.orangeSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  emptyTitle: { fontSize: 14.5, fontWeight: '900', color: colors.ink },
});
