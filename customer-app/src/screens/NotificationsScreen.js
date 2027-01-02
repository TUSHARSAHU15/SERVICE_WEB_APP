import React, { useCallback, useState } from 'react';
import { showAlert } from '../alert';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, Platform, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api';
import { useAuth } from '../auth';
import { useLang } from '../i18n';
import { colors } from '../theme';
import ScreenHeader from '../components/ScreenHeader';
import { Reveal, PressScale } from '../components/Anim';

function categoryMeta(cat) {
  switch (cat) {
    case 'BOOKING_CONFIRM': return { icon: 'checkmark-circle', color: '#1F7A3B', bg: '#EAF6EA' };
    case 'REMINDER': return { icon: 'alarm', color: '#C96A10', bg: '#FFF1DF' };
    case 'WORK_COMPLETE': return { icon: 'construct', color: '#1F6EA0', bg: '#E8F3FB' };
    case 'CHAT': return { icon: 'chatbubble-ellipses', color: '#C98A10', bg: '#FFF1D2' };
    default: return { icon: 'notifications', color: colors.orangeDeep, bg: colors.orangeSoft };
  }
}

export default function NotificationsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { t } = useLang();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  async function load() {
    try {
      const list = await api('/notifications');
      setItems(Array.isArray(list) ? list : []);
    } catch (e) { showAlert('Error', e.message); }
    finally { setLoading(false); setRefreshing(false); }
  }

  useFocusEffect(useCallback(() => {
    load();
    const timer = setInterval(load, 25000);
    return () => clearInterval(timer);
  }, []));

  async function openNotif(n) {
    if (!n.isRead) {
      setItems(prev => prev.map(x => (x.id === n.id ? { ...x, isRead: true } : x)));
      api('/notifications/' + n.id + '/read', { method: 'POST' }).catch(() => {});
    }
    const d = n.data || {};
    if (d.chatId) navigation.navigate('Chat', { chatId: d.chatId });
    else if (d.bookingId) navigation.navigate(user?.role === 'OWNER' ? 'OwnerBookings' : 'MyBookings');
  }

  async function markAllRead() {
    try {
      await api('/notifications/read-all', { method: 'POST' });
      setItems(prev => prev.map(x => ({ ...x, isRead: true })));
    } catch (e) { showAlert('Error', e.message); }
  }

  function catLabel(cat, type) {
    switch (cat) {
      case 'BOOKING_CONFIRM': return t('catBookingConfirm');
      case 'REMINDER': return t('catReminder');
      case 'WORK_COMPLETE': return t('catWorkComplete');
      case 'CHAT': return t('catChat');
      case 'BOOKING': return t('catBooking');
      default: return type === 'CHAT' ? t('catChat') : t('catBooking');
    }
  }

  function when(n) {
    const d = new Date(n.sendAt || n.createdAt);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  return (
    <View style={styles.container}>
      <ScreenHeader
        navigation={navigation}
        title={t('notifications')}
        right={items.some(i => !i.isRead) ? (
          <TouchableOpacity style={styles.readAllBtn} onPress={markAllRead}>
            <Ionicons name="checkmark-done" size={15} color="#fff" />
          </TouchableOpacity>
        ) : null}
      />
      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={colors.orange} />
        </View>
      ) : (
        <FlatList
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 14, paddingBottom: Platform.OS !== 'web' ? Math.max(insets.bottom + 20, 24) : 24 }}
          data={items}
          keyExtractor={n => n.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} colors={[colors.orange]} />}
          renderItem={({ item: n, index }) => {
            const meta = categoryMeta(n.category || n.type);
            return (
              <Reveal delay={Math.min(index, 7) * 50} from="up">
              <PressScale style={[styles.card, !n.isRead && styles.cardUnread]} activeScale={0.98} onPress={() => openNotif(n)}>
                <View style={[styles.ico, { backgroundColor: meta.bg }]}>
                  <Ionicons name={meta.icon} size={20} color={meta.color} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.topRow}>
                    <View style={[styles.catPill, { backgroundColor: meta.bg }]}>
                      <Text style={[styles.catText, { color: meta.color }]}>{catLabel(n.category, n.type)}</Text>
                    </View>
                    <Text style={styles.time}>{when(n)}</Text>
                  </View>
                  <Text style={styles.title} numberOfLines={1}>{n.title}</Text>
                  <Text style={styles.body}>{n.body}</Text>
                </View>
                {!n.isRead ? <View style={styles.unreadDot} /> : null}
              </PressScale>
              </Reveal>
            );
          }}
          ListEmptyComponent={(
            <Reveal from="zoom">
            <View style={styles.emptyCard}>
              <View style={styles.emptyIco}>
                <Ionicons name="notifications-off-outline" size={28} color={colors.orange} />
              </View>
              <Text style={styles.emptyTitle}>{t('noNotifications')}</Text>
            </View>
            </Reveal>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.cream },
  loadingBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  readAllBtn: {
    width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center', justifyContent: 'center',
  },
  card: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: '#fff', padding: 12,
    borderRadius: 16, marginBottom: 9, borderWidth: 1, borderColor: colors.line,
  },
  cardUnread: { borderColor: '#F3C99B', backgroundColor: '#FFFBF5' },
  ico: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  catPill: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  catText: { fontSize: 9, fontWeight: '900', letterSpacing: 0.2 },
  time: { fontSize: 9.5, color: colors.muted, fontWeight: '600' },
  title: { fontSize: 13.5, fontWeight: '900', color: colors.ink, marginTop: 4 },
  body: { fontSize: 12, color: '#4A5A4E', marginTop: 2, lineHeight: 17 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.orange, marginTop: 6 },
  emptyCard: { backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 26, alignItems: 'center', marginTop: 10 },
  emptyIco: { width: 58, height: 58, borderRadius: 29, backgroundColor: colors.orangeSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  emptyTitle: { fontSize: 14.5, fontWeight: '900', color: colors.ink },
});
