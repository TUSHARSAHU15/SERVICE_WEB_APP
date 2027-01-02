import React, { useCallback, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api';
import { showAlert } from '../alert';
import { useAuth } from '../auth';
import { useLang } from '../i18n';
import { colors } from '../theme';
import ScreenHeader from '../components/ScreenHeader';
import BottomNav from '../components/BottomNav';
import { Avatar } from '../components/UI';
import { toneAt } from '../icons';
import { Reveal, PressScale } from '../components/Anim';

export default function ChatListScreen({ navigation }) {
  const { t } = useLang();
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const [chats, setChats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  async function load(isRefresh = false) {
    if (!isRefresh) setLoading(true);
    try { setChats(await api('/chat')); }
    catch (e) { showAlert('Error', e.message); }
    finally { setLoading(false); setRefreshing(false); }
  }

  useFocusEffect(useCallback(() => { load(); }, []));

  return (
    <View style={styles.container}>
      <ScreenHeader navigation={navigation} title={t('chats')} subtitle={t('numberHiddenShort')} />
      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={colors.orange} />
        </View>
      ) : (
        <FlatList
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 14, paddingBottom: 20 }}
          data={chats}
          keyExtractor={c => c.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(true); }} colors={[colors.orange]} />}
          renderItem={({ item, index }) => {
            const tone = toneAt(index);
            const last = item.messages?.[0];
            const preview = last ? (last.content || (last.type === 'PHOTO' ? '📷 ' + t('photoLabel') : t('noData'))) : t('noChats');
            const name = isOwner
              ? (item.customer?.name || t('customerLabel'))
              : (item.shop?.name || 'Shop');
            return (
              <Reveal delay={Math.min(index, 7) * 60} from="up">
              <PressScale style={styles.card} activeScale={0.98} onPress={() => navigation.navigate('Chat', { chatId: item.id, title: name })}>
                <Avatar name={name} size={46} bg={tone.circleBg} color={tone.ico} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.title} numberOfLines={1}>{name}</Text>
                  <Text style={styles.meta} numberOfLines={1}>{preview}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#B4BDB6" />
              </PressScale>
              </Reveal>
            );
          }}
          ListEmptyComponent={
            <Reveal from="zoom">
            <View style={styles.emptyCard}>
              <View style={styles.emptyIco}>
                <Ionicons name="chatbubbles-outline" size={28} color={colors.orange} />
              </View>
              <Text style={styles.emptyTitle}>{t('noChats')}</Text>
            </View>
            </Reveal>
          }
        />
      )}
      <BottomNav navigation={navigation} active="chats" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.cream },
  loadingBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: '#fff', padding: 13,
    borderRadius: 16, marginBottom: 10, borderWidth: 1, borderColor: colors.line,
    shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 5, elevation: 1,
  },
  title: { fontSize: 15, fontWeight: '900', color: colors.ink },
  meta: { fontSize: 12, color: colors.muted, marginTop: 2 },
  emptyCard: { backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 26, alignItems: 'center', marginTop: 10 },
  emptyIco: { width: 58, height: 58, borderRadius: 29, backgroundColor: colors.orangeSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  emptyTitle: { fontSize: 14.5, fontWeight: '900', color: colors.ink },
});
