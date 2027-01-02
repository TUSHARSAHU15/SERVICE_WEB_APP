import React, { useCallback, useState } from 'react';
import { showAlert } from '../../alert';
import { View, Text, StyleSheet, ActivityIndicator, ScrollView } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api';
import { useLang } from '../../i18n';
import { colors, greenGradient } from '../../theme';
import ScreenHeader from '../../components/ScreenHeader';
import BottomNav from '../../components/BottomNav';
import { StatusPill } from '../../components/UI';
import { Reveal, Pulse } from '../../components/Anim';

export default function OwnerEarningsScreen({ navigation }) {
  const { t } = useLang();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try { setData(await api('/payments/earnings')); }
    catch (e) { showAlert('Error', e.message); }
    finally { setLoading(false); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <View style={styles.container}>
      <ScreenHeader navigation={navigation} title={t('earnings')} />
      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={colors.orange} />
        </View>
      ) : (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14, paddingBottom: 20 }} showsVerticalScrollIndicator={false}>
          <Reveal from="zoom" duration={500}>
          <LinearGradient colors={greenGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.heroCard}>
            <View style={styles.heroTop}>
              <Text style={styles.heroLabel}>{t('earnings')} (Net)</Text>
              <Pulse min={0.94} max={1.06} duration={1400}>
                <View style={styles.heroIco}><Ionicons name="wallet" size={18} color="#fff" /></View>
              </Pulse>
            </View>
            <Text style={styles.heroAmount}>₹{data?.totalEarnings ?? 0}</Text>
            <View style={styles.heroBottom}>
              <Text style={styles.heroSub}>Gross: ₹{data?.grossEarnings ?? 0}</Text>
              <Text style={styles.heroSub}>Fee (10%): ₹{data?.totalCommission ?? 0}</Text>
              <Text style={styles.heroSub}>{t('bookings')}: {data?.totalBookings ?? 0}</Text>
            </View>
          </LinearGradient>
          </Reveal>

          <Reveal delay={120} from="up" style={styles.stats}>
            <View style={styles.stat}>
              <View style={[styles.statIco, { backgroundColor: colors.orangeSoft }]}><Ionicons name="calendar" size={17} color={colors.orange} /></View>
              <Text style={styles.statVal}>{data?.todayBookings ?? 0}</Text>
              <Text style={styles.statLabel}>{t('today')} {t('bookings')}</Text>
            </View>
            <View style={styles.stat}>
              <View style={[styles.statIco, { backgroundColor: colors.greenSoft }]}><Ionicons name="cash" size={17} color={colors.green} /></View>
              <Text style={styles.statVal}>₹{data?.todayEarnings ?? 0}</Text>
              <Text style={styles.statLabel}>{t('today')} {t('earnings')}</Text>
            </View>
          </Reveal>

          <Reveal delay={200} from="up"><Text style={styles.section}>{t('recent')}</Text></Reveal>
          {(data?.bookingWise || []).length === 0 ? (
            <Reveal from="zoom"><View style={styles.emptyCard}><Text style={styles.emptyText}>{t('noData')}</Text></View></Reveal>
          ) : (data?.bookingWise || []).map((b, i) => (
            <Reveal key={b.id} delay={240 + Math.min(i, 7) * 55} from="up">
            <View style={styles.row}>
              <View style={[styles.rowIco, { backgroundColor: colors.orangeSoft }]}>
                <Ionicons name="receipt-outline" size={17} color={colors.orange} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowDate}>{new Date(b.date).toLocaleDateString()}</Text>
                <Text style={styles.rowMeta}>Gross ₹{b.grossAmount ?? b.amount} · Fee ₹{b.commission ?? 0}</Text>
                <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
                  <StatusPill status={b.status} />
                  {b.paymentStatus ? <StatusPill status={b.paymentStatus} /> : null}
                </View>
              </View>
              <Text style={styles.amount}>₹{b.amount}</Text>
            </View>
            </Reveal>
          ))}
        </ScrollView>
      )}
      <BottomNav navigation={navigation} active="earnings" owner />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.cream },
  loadingBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  heroCard: { borderRadius: 20, padding: 16, marginBottom: 12 },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroLabel: { color: 'rgba(255,255,255,0.9)', fontSize: 12.5, fontWeight: '800' },
  heroIco: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  heroAmount: { color: '#fff', fontSize: 34, fontWeight: '900', marginTop: 6 },
  heroBottom: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
  heroSub: { color: '#fff', fontSize: 11, fontWeight: '800' },
  stats: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  stat: { flex: 1, backgroundColor: '#fff', padding: 13, borderRadius: 16, alignItems: 'center', borderWidth: 1, borderColor: colors.line },
  statIco: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 5 },
  statVal: { fontSize: 18, fontWeight: '900', color: colors.ink },
  statLabel: { color: colors.muted, fontSize: 10.5, fontWeight: '700', marginTop: 1 },
  section: { fontSize: 16, fontWeight: '900', marginBottom: 9, color: colors.ink },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 10, padding: 11, backgroundColor: '#fff',
    borderRadius: 14, marginBottom: 8, borderWidth: 1, borderColor: colors.line,
  },
  rowIco: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowDate: { fontSize: 13, fontWeight: '800', color: colors.ink },
  rowMeta: { fontSize: 11, color: colors.muted, marginTop: 2, fontWeight: '600' },
  amount: { fontWeight: '900', color: colors.greenDeep, fontSize: 15 },
  emptyCard: { backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: colors.line, padding: 20, alignItems: 'center' },
  emptyText: { color: colors.muted, fontSize: 12.5, fontWeight: '600' },
});
