import React, { useCallback, useState } from 'react';
import { showAlert } from '../alert';
import { View, Text, FlatList, TouchableOpacity, TextInput, StyleSheet, Alert, ActivityIndicator, Platform, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api';
import { useLang } from '../i18n';
import { colors } from '../theme';
import ScreenHeader from '../components/ScreenHeader';
import BottomNav from '../components/BottomNav';
import { StatusPill } from '../components/UI';
import { Reveal, PressScale } from '../components/Anim';
import { toneAt, serviceIcon } from '../icons';

function formatTime(str) {
  if (!str) return '';
  const [hStr, mStr = '00'] = String(str).split(':');
  const h = parseInt(hStr, 10);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}${mStr === '00' ? '' : ':' + mStr} ${ampm}`;
}

export default function MyBookingsScreen({ navigation }) {
  const { t } = useLang();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [reviewing, setReviewing] = useState(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  async function load(isRefresh = false) {
    if (!isRefresh) setLoading(true);
    try {
      const data = await api('/bookings/me');
      setBookings(data);
    } catch (e) { showAlert('Error', e.message); }
    finally { setLoading(false); setRefreshing(false); }
  }

  useFocusEffect(useCallback(() => { load(); }, []));

  async function doCancel(id) {
    try {
      await api('/bookings/' + id + '/cancel', { method: 'POST' });
      load();
    } catch (e) { showAlert('Error', e.message); }
  }

  function cancel(id) {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm('Cancel this booking?')) doCancel(id);
      return;
    }
    Alert.alert('Cancel Booking', 'Are you sure you want to cancel this booking?', [
      { text: 'No', style: 'cancel' },
      { text: 'Yes, Cancel', style: 'destructive', onPress: () => doCancel(id) },
    ]);
  }

  async function startChat(b) {
    try {
      const chat = await api('/chat/start', { method: 'POST', body: JSON.stringify({ shopId: b.shopId, bookingId: b.id }) });
      navigation.navigate('Chat', { chatId: chat.id, title: b.shop?.name });
    } catch (e) { showAlert('Error', e.message); }
  }

  async function submitReview(booking) {
    try {
      await api('/reviews', {
        method: 'POST',
        body: JSON.stringify({ shopId: booking.shopId, bookingId: booking.id, rating: reviewRating, comment: reviewComment.trim() }),
      });
      showAlert(t('review'), t('reviewThanks'));
      setReviewing(null);
      setReviewComment('');
      setReviewRating(5);
      load();
    } catch (e) { showAlert('Error', e.message); }
  }

  function renderItem({ item: b, index }) {
    const tone = toneAt(index);
    const names = (b.services || []).map(x => x.service?.name).filter(Boolean).join(', ');
    const canCancel = ['PENDING', 'ACCEPTED', 'CONFIRMED'].includes(b.status);
    return (
      <Reveal delay={Math.min(index, 7) * 70} from="up">
      <View style={styles.card}>
        <View style={styles.cardHead}>
          <View style={[styles.shopIco, { backgroundColor: tone.circleBg }]}>
            <Ionicons name={serviceIcon(b.shop?.category) || 'construct'} size={20} color={tone.ico} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title} numberOfLines={1}>{b.shop?.name || ''}</Text>
            <Text style={styles.meta}>{new Date(b.date).toLocaleDateString()} · {formatTime(b.startTime)}</Text>
          </View>
          <StatusPill status={b.status} label={b.status} />
        </View>

        {names ? (
          <View style={styles.namesRow}>
            <Ionicons name="list" size={13} color={colors.muted} />
            <Text style={styles.namesText}> {names}</Text>
          </View>
        ) : null}

        <View style={styles.amountRow}>
          <Text style={styles.amountLabel}>{t('total')}</Text>
          <Text style={styles.amount}>₹{b.totalAmount}</Text>
          {b.payment?.method ? (
            <View style={styles.payPill}><Text style={styles.payPillText}>{b.payment.method}</Text></View>
          ) : null}
        </View>

        <View style={styles.row}>
          {canCancel ? (
            <TouchableOpacity style={styles.btnDanger} onPress={() => cancel(b.id)}>
              <Ionicons name="close-circle-outline" size={15} color={colors.red} />
              <Text style={[styles.btnText, { color: colors.red }]}>{t('cancel')}</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity style={styles.btnGreen} onPress={() => startChat(b)}>
            <Ionicons name="chatbubble-ellipses-outline" size={15} color="#fff" />
            <Text style={styles.btnText}>{t('chat')}</Text>
          </TouchableOpacity>
          {b.status === 'COMPLETED' && !b.review ? (
            <TouchableOpacity style={styles.btnOrange} onPress={() => {
              if (reviewing === b.id) setReviewing(null);
              else { setReviewRating(5); setReviewComment(''); setReviewing(b.id); }
            }}>
              <Ionicons name="star-outline" size={15} color="#fff" />
              <Text style={styles.btnText}>{t('review')}</Text>
            </TouchableOpacity>
          ) : b.review ? (
            <View style={styles.reviewedPill}>
              <Ionicons name="star" size={13} color={colors.yellow} />
              <Text style={styles.reviewedText}>Rated {b.review.rating}/5</Text>
            </View>
          ) : null}
        </View>

        {reviewing === b.id ? (
          <View style={styles.ratingBox}>
            <View style={styles.ratingRow}>
              <Text style={styles.rateLabel}>{t('rating')}:</Text>
              {[1, 2, 3, 4, 5].map(r => (
                <TouchableOpacity key={r} style={styles.rateBtn} onPress={() => setReviewRating(r)}>
                  <Ionicons name={r <= reviewRating ? 'star' : 'star-outline'} size={24} color={colors.yellow} />
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.commentRow}>
              <TextInput
                style={styles.commentInput}
                value={reviewComment}
                onChangeText={setReviewComment}
                placeholder="Write a short review (optional)"
                placeholderTextColor="#8B978E"
              />
              <TouchableOpacity style={styles.submitRevBtn} onPress={() => submitReview(b)}>
                <Text style={styles.submitRevText}>Submit</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </View>
      </Reveal>
    );
  }

  return (
    <View style={styles.container}>
      <ScreenHeader navigation={navigation} title={t('myBookings')} />
      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={colors.orange} />
        </View>
      ) : (
        <FlatList
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 14, paddingBottom: 20 }}
          data={bookings}
          keyExtractor={b => b.id}
          renderItem={renderItem}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(true); }} colors={[colors.orange]} />}
          ListEmptyComponent={
            <Reveal from="zoom">
            <View style={styles.emptyCard}>
              <View style={styles.emptyIco}>
                <Ionicons name="calendar-outline" size={28} color={colors.orange} />
              </View>
              <Text style={styles.emptyTitle}>{t('noBookings')}</Text>
              <Text style={styles.emptyHint}>{t('noBookingsHint')}</Text>
            </View>
            </Reveal>
          }
        />
      )}
      <BottomNav navigation={navigation} active="bookings" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.cream },
  loadingBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: {
    backgroundColor: '#fff', borderRadius: 16, padding: 13, marginBottom: 11, borderWidth: 1,
    borderColor: colors.line, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 5, elevation: 1,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  shopIco: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15, fontWeight: '900', color: colors.ink },
  meta: { fontSize: 11.5, color: colors.muted, marginTop: 2, fontWeight: '600' },
  namesRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 9, backgroundColor: '#F7F8F4', borderRadius: 9, padding: 8 },
  namesText: { flex: 1, fontSize: 11.5, color: '#435247', fontWeight: '600' },
  amountRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10, gap: 6 },
  amountLabel: { fontSize: 11.5, color: colors.muted, fontWeight: '700' },
  amount: { fontSize: 15, fontWeight: '900', color: colors.greenDeep },
  payPill: { backgroundColor: colors.greenSoft, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
  payPillText: { fontSize: 9.5, fontWeight: '900', color: colors.greenDeep },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 11 },
  btnDanger: {
    flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1.3, borderColor: '#F0C3C1',
    backgroundColor: '#FFF6F6', paddingHorizontal: 11, paddingVertical: 8, borderRadius: 10,
  },
  btnGreen: {
    flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.green,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10,
  },
  btnOrange: {
    flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.orange,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10,
  },
  btnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  ratingBox: { marginTop: 10, paddingTop: 9, borderTopWidth: 1, borderTopColor: colors.line },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rateLabel: { fontSize: 11.5, fontWeight: '800', color: colors.muted, marginRight: 4 },
  rateBtn: { padding: 2 },
  commentRow: { flexDirection: 'row', gap: 8, marginTop: 8, alignItems: 'center' },
  commentInput: { flex: 1, borderWidth: 1.2, borderColor: colors.line, borderRadius: 10, paddingHorizontal: 10, height: 38, fontSize: 12.5, color: colors.ink, backgroundColor: '#FAFBF8' },
  submitRevBtn: { backgroundColor: colors.green, paddingHorizontal: 14, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  submitRevText: { color: '#fff', fontSize: 12, fontWeight: '900' },
  reviewedPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FFF8E1', borderWidth: 1, borderColor: '#F3DF9A', paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10 },
  reviewedText: { fontSize: 11.5, fontWeight: '800', color: '#8A6400' },
  emptyCard: { backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 26, alignItems: 'center', marginTop: 10 },
  emptyIco: { width: 58, height: 58, borderRadius: 29, backgroundColor: colors.orangeSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  emptyTitle: { fontSize: 15, fontWeight: '900', color: colors.ink },
  emptyHint: { fontSize: 12, color: colors.muted, marginTop: 4, textAlign: 'center' },
});
