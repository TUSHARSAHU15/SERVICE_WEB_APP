import React, { useEffect, useState } from 'react';
import { showAlert } from '../alert';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator, Image, Alert, Share, Platform, Linking } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { api, UPLOADS_BASE } from '../api';
import { colors, brandGradient, orangeGradient } from '../theme';
import { useLang } from '../i18n';
import { serviceIcon, toneAt } from '../icons';
import ScreenHeader from '../components/ScreenHeader';
import { GradientButton, Avatar } from '../components/UI';
import { Reveal, PressScale, Pulse } from '../components/Anim';

function formatClock(str) {
  if (!str) return '';
  const [hStr, mStr = '00'] = String(str).split(':');
  const h = parseInt(hStr, 10);
  if (isNaN(h)) return str;
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}:${mStr} ${ampm}`;
}

export default function ShopDetailScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const { t, lang } = useLang();
  const { shopId } = route.params;
  const [shop, setShop] = useState(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const s = await api('/shops/' + shopId);
      setShop(s);
    } catch (e) { showAlert('Error', e.message); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  async function startChat() {
    try {
      const chat = await api('/chat/start', { method: 'POST', body: JSON.stringify({ shopId }) });
      navigation.navigate('Chat', { chatId: chat.id, title: shop?.name });
    } catch (e) { showAlert('Error', e.message); }
  }

  async function shareShop() {
    try {
      await Share.share({ message: `${shop?.name} on MR. MISTRI` });
    } catch (e) { /* share cancelled */ }
  }

  if (loading || !shop) {
    return (
      <View style={styles.container}>
        <ScreenHeader navigation={navigation} brand />
        <ActivityIndicator style={{ marginTop: 50 }} color={colors.orange} />
      </View>
    );
  }

  const services = shop.services || [];
  const reviews = shop.reviews || [];
  const cat = shop.category;
  const open = shop.isActive && !shop.temporarilyClosed;
  const tone = toneAt(0);
  const photo = shop.photoUrl
    ? (/^https?:/.test(shop.photoUrl) ? shop.photoUrl : UPLOADS_BASE + shop.photoUrl)
    : null;

  return (
    <View style={styles.container}>
      <ScreenHeader
        navigation={navigation}
        brand
        gradient={brandGradient}
        right={
          <TouchableOpacity style={styles.headBtn} onPress={shareShop}>
            <Ionicons name="share-social-outline" size={20} color="#fff" />
          </TouchableOpacity>
        }
      />
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 28 }} showsVerticalScrollIndicator={false}>
        <Reveal from="zoom" duration={500}>
        {photo ? (
          <Image source={{ uri: photo }} style={styles.heroImg} />
        ) : (
          <LinearGradient colors={['#F7941D', '#F58220', '#6FA83A', '#2E9B4F']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.heroImg}>
            <Pulse min={0.96} max={1.04} duration={1400}>
              <View style={styles.heroCircle}>
                <Ionicons name={serviceIcon(cat)} size={44} color="#fff" />
              </View>
            </Pulse>
            <Text style={styles.heroCat}>{cat?.name || t('services')}</Text>
          </LinearGradient>
        )}
        </Reveal>

        <Reveal delay={100} from="up" style={styles.titleCard}>
          <View style={styles.titleRow}>
            <Text style={styles.shopName}>{shop.name}</Text>
            <View style={[styles.openPill, { backgroundColor: open ? colors.green : colors.red }]}>
              <View style={styles.openDot} />
              <Text style={styles.openPillText}>{open ? t('openNow') : t('closedNow')}</Text>
            </View>
          </View>
          <View style={styles.metaLine}>
            <Ionicons name="star" size={14} color={colors.yellow} />
            <Text style={styles.ratingText}>{Number(shop.rating || 0).toFixed(1)}</Text>
            <Text style={styles.metaText}>({t('reviewsCount', { count: shop.reviewCount || reviews.length })})</Text>
            <Text style={styles.dot}>•</Text>
            <Ionicons name="location" size={13} color={colors.orange} />
            <Text style={styles.metaText} numberOfLines={2}> {shop.address || cat?.name || ''}</Text>
          </View>
          {(shop.openTime && shop.closeTime) || shop.ownerName ? (
            <View style={[styles.metaLine, { marginTop: 6, justifyContent: 'space-between' }]}>
              {shop.openTime && shop.closeTime ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons name="time-outline" size={13} color={colors.green} />
                  <Text style={styles.metaText}>{formatClock(shop.openTime)} – {formatClock(shop.closeTime)}</Text>
                </View>
              ) : <View />}
              {shop.ownerName ? (
                <Text style={styles.metaText}>By {shop.ownerName}</Text>
              ) : null}
            </View>
          ) : null}
          {shop.latitude != null && shop.longitude != null ? (
            <TouchableOpacity
              style={styles.mapLinkBtn}
              onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${shop.latitude},${shop.longitude}`)}
            >
              <Ionicons name="map-outline" size={14} color={colors.greenDeep} />
              <Text style={styles.mapLinkText}>View Location on Map</Text>
            </TouchableOpacity>
          ) : null}
        </Reveal>

        <Reveal delay={170} from="up" style={styles.secHead}>
          <Text style={styles.secTitle}>{t('servicesPrices')}</Text>
          <View style={styles.secUnderline} />
        </Reveal>

        {services.length === 0 ? (
          <Reveal delay={200} from="up"><View style={styles.emptyBox}><Text style={styles.emptyText}>{t('noServices')}</Text></View></Reveal>
        ) : services.map((s, i) => {
          const st = toneAt(i);
          return (
            <Reveal key={s.id} delay={200 + Math.min(i, 6) * 55} from="left">
            <View style={styles.serviceRow}>
              <View style={[styles.serviceIco, { backgroundColor: st.bg, borderColor: st.border }]}>
                <Ionicons name={serviceIcon(cat)} size={16} color={st.ico} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.serviceName}>{lang === 'hi' && s.nameHi ? s.nameHi : s.name}</Text>
                {s.description ? <Text style={styles.serviceDesc} numberOfLines={2}>{s.description}</Text> : null}
                <Text style={styles.serviceDur}>{s.durationMin || 30} {t('min')}</Text>
              </View>
              <Text style={styles.servicePrice}>₹{Number(s.price) % 1 === 0 ? Number(s.price) : Number(s.price).toFixed(2)}</Text>
            </View>
            </Reveal>
          );
        })}

        <Reveal delay={300} from="up" style={styles.actionRow}>
          <PressScale style={styles.greenBtn} onPress={startChat} activeScale={0.97}>
            <Ionicons name="chatbubble-ellipses" size={18} color="#fff" />
            <Text style={styles.greenBtnText}>{t('chatBtn')}</Text>
          </PressScale>
        </Reveal>

        <Reveal delay={340} from="up" style={styles.revHead}>
          <Text style={styles.secTitle}>{t('customerReviews')}</Text>
          <Text style={styles.revSummary}>{Number(shop.rating || 0).toFixed(1)} • {t('reviewsCount', { count: shop.reviewCount || reviews.length })}</Text>
        </Reveal>

        {reviews.length === 0 ? (
          <Reveal delay={360} from="up"><View style={styles.emptyBox}><Text style={styles.emptyText}>{t('noReviews')}</Text></View></Reveal>
        ) : reviews.map((r, i) => (
          <Reveal key={r.id} delay={360 + Math.min(i, 6) * 60} from="up">
          <View style={styles.reviewCard}>
            <Avatar name={r.customer?.name || 'Customer'} size={40} bg={toneAt(i).circleBg} color={toneAt(i).ico} />
            <View style={{ flex: 1 }}>
              <Text style={styles.revName}>{r.customer?.name || 'Customer'}</Text>
              <View style={styles.starsRow}>
                {[1, 2, 3, 4, 5].map(n => (
                  <Ionicons key={n} name={n <= r.rating ? 'star' : 'star-outline'} size={12} color={colors.yellow} />
                ))}
                <Text style={styles.revTime}> {new Date(r.createdAt).toLocaleDateString()}</Text>
              </View>
              {r.comment ? <Text style={styles.revComment}>{r.comment}</Text> : null}
            </View>
          </View>
          </Reveal>
        ))}
      </ScrollView>

      <Reveal from="down" delay={150} duration={420} style={[styles.footer, Platform.OS !== 'web' && { paddingBottom: Math.max(insets.bottom + 10, 16) }]}>
        <GradientButton
          label={open ? t('bookService') : t('closedNow')}
          icon={open ? 'construct' : 'lock-closed'}
          gradient={open ? orangeGradient : ['#9AA69D', '#7E8A81']}
          disabled={!open}
          onPress={() => { if (open) navigation.navigate('Booking', { shopId, shopName: shop.name }); }}
        />
      </Reveal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.cream },
  headBtn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' },
  heroImg: {
    height: 170, borderRadius: 18, marginBottom: 12, alignItems: 'center', justifyContent: 'center',
    overflow: 'hidden', borderWidth: 3, borderColor: '#fff',
  },
  heroCircle: { width: 74, height: 74, borderRadius: 37, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' },
  heroCat: { color: '#fff', fontSize: 14, fontWeight: '900', marginTop: 8, letterSpacing: 0.4 },
  titleCard: { backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 13, marginBottom: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  shopName: { flex: 1, fontSize: 18, fontWeight: '900', color: colors.ink },
  openPill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 99 },
  openDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#fff' },
  openPillText: { color: '#fff', fontSize: 9.5, fontWeight: '900' },
  metaLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginTop: 8, gap: 3 },
  ratingText: { fontSize: 12.5, fontWeight: '900', color: colors.ink, marginLeft: 3 },
  metaText: { fontSize: 11.5, color: colors.muted, fontWeight: '600' },
  dot: { color: '#B4BDB6', marginHorizontal: 3 },
  secHead: { marginTop: 6, marginBottom: 10 },
  secTitle: { fontSize: 16.5, fontWeight: '900', color: colors.ink },
  secUnderline: { width: 56, height: 3, borderRadius: 2, backgroundColor: colors.orange, marginTop: 4 },
  serviceRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff',
    borderRadius: 14, borderWidth: 1, borderColor: colors.line, padding: 10, marginBottom: 8,
  },
  serviceIco: { width: 36, height: 36, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  serviceName: { fontSize: 13.5, fontWeight: '800', color: colors.ink },
  serviceDesc: { fontSize: 11, color: colors.muted, marginTop: 2, lineHeight: 15 },
  serviceDur: { fontSize: 10.5, color: colors.muted, marginTop: 1 },
  mapLinkBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start',
    marginTop: 8, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8,
    backgroundColor: colors.greenSoft, borderWidth: 1, borderColor: '#CFE3C8',
  },
  mapLinkText: { fontSize: 11.5, fontWeight: '800', color: colors.greenDeep },
  servicePrice: { fontSize: 15, fontWeight: '900', color: colors.greenDeep },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 4, marginBottom: 16 },
  greenBtn: {
    flex: 1, height: 48, borderRadius: 14, backgroundColor: colors.green,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  greenBtnText: { color: '#fff', fontSize: 14, fontWeight: '900' },
  revHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  revSummary: { fontSize: 11.5, fontWeight: '800', color: colors.green },
  reviewCard: {
    flexDirection: 'row', gap: 10, backgroundColor: '#fff', borderRadius: 14, borderWidth: 1,
    borderColor: colors.line, padding: 12, marginBottom: 8,
  },
  revName: { fontSize: 13, fontWeight: '800', color: colors.ink },
  starsRow: { flexDirection: 'row', alignItems: 'center', marginTop: 3 },
  revTime: { fontSize: 10, color: colors.muted, marginLeft: 4 },
  revComment: { fontSize: 12, color: '#3C4A41', marginTop: 6, lineHeight: 17 },
  emptyBox: { backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: colors.line, padding: 18, alignItems: 'center', marginBottom: 10 },
  emptyText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  footer: { paddingHorizontal: 14, paddingTop: 8, paddingBottom: 14, backgroundColor: colors.cream, borderTopWidth: 1, borderTopColor: '#ECEFE8' },
});
