import React, { useEffect, useState } from 'react';
import { showAlert } from '../../alert';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, TextInput, ScrollView, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api';
import { useLang } from '../../i18n';
import { colors, greenGradient, orangeGradient } from '../../theme';
import ScreenHeader from '../../components/ScreenHeader';
import { GradientButton } from '../../components/UI';
import { Reveal, PressScale } from '../../components/Anim';

export default function OwnerSlotsScreen({ route, navigation }) {
  const { t } = useLang();
  const { shopId, shopName } = route.params;
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(false);

  async function load() {
    setLoading(true);
    try { setSlots(await api('/slots?shopId=' + shopId + '&date=' + date)); }
    catch (e) { showAlert('Error', e.message); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [date]);

  async function toggle(slot) {
    try {
      await api('/slots/toggle', { method: 'POST', body: JSON.stringify({ slotId: slot.id, isAvailable: !slot.isAvailable }) });
      load();
    } catch (e) { showAlert('Error', e.message); }
  }

  async function setHoliday(isHoliday) {
    try {
      await api('/slots/holiday', { method: 'POST', body: JSON.stringify({ shopId, date, isHoliday }) });
      load();
    } catch (e) { showAlert('Error', e.message); }
  }

  return (
    <View style={styles.container}>
      <ScreenHeader navigation={navigation} title={t('slots')} subtitle={shopName} />
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        <Reveal from="up" style={styles.card}>
          <Text style={styles.label}>{t('dateLabel')}</Text>
          <View style={styles.dateRow}>
            <Ionicons name="calendar" size={17} color={colors.orange} />
            <TextInput style={styles.dateInput} value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" placeholderTextColor="#9AA69D" />
          </View>
          <View style={styles.row}>
            <TouchableOpacity style={styles.holidayBtn} onPress={() => setHoliday(true)}>
              <Ionicons name="close-circle-outline" size={15} color={colors.red} />
              <Text style={[styles.holidayText, { color: colors.red }]}>{t('markHoliday')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.holidayBtn, { backgroundColor: colors.greenSoft, borderColor: '#CDE5C5' }]} onPress={() => setHoliday(false)}>
              <Ionicons name="checkmark-circle-outline" size={15} color={colors.greenDeep} />
              <Text style={[styles.holidayText, { color: colors.greenDeep }]}>{t('clearHoliday')}</Text>
            </TouchableOpacity>
          </View>
        </Reveal>

        {loading ? <ActivityIndicator style={{ marginTop: 20 }} color={colors.orange} /> : (
          <View style={styles.grid}>
            {slots.map((s, i) => (
              <Reveal key={s.id} delay={Math.min(i, 12) * 35} from="zoom" style={styles.slotWrap}>
              <PressScale
                style={[styles.slot, !s.isAvailable && styles.slotOff, s.isBooked && styles.slotBooked]}
                activeScale={0.93}
                onPress={() => !s.isBooked && toggle(s)}
              >
                <Text style={styles.slotText}>{s.startTime}</Text>
                <Text style={[styles.slotSub, s.isBooked && { color: colors.greenDeep }, !s.isAvailable && { color: colors.red }]}>
                  {s.isBooked ? t('booked') : s.isAvailable ? t('open') : t('closed')}
                </Text>
              </PressScale>
              </Reveal>
            ))}
          </View>
        )}
        {!loading && slots.length === 0 ? (
          <View style={styles.emptyCard}><Text style={styles.emptyText}>{t('noData')}</Text></View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.cream },
  card: { backgroundColor: '#fff', padding: 13, borderRadius: 16, borderWidth: 1, borderColor: colors.line, marginBottom: 12 },
  label: { fontWeight: '800', marginBottom: 5, color: colors.muted, fontSize: 10.5, textTransform: 'uppercase', letterSpacing: 0.4 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.4, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, height: 44 },
  dateInput: { flex: 1, fontSize: 13.5, color: colors.ink },
  row: { flexDirection: 'row', gap: 8, marginTop: 10 },
  holidayBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: '#FFF6F6', borderWidth: 1.2, borderColor: '#F0C3C1', paddingVertical: 9, borderRadius: 10 },
  holidayText: { fontSize: 11.5, fontWeight: '800' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slotWrap: { width: '31.5%' },
  slot: { width: '100%', paddingVertical: 10, borderWidth: 1.4, borderColor: colors.line, borderRadius: 12, alignItems: 'center', backgroundColor: '#fff' },
  slotOff: { backgroundColor: '#FFF3F3', borderColor: '#F0C3C1' },
  slotBooked: { backgroundColor: '#EAF6EA', borderColor: '#C4E0BE' },
  slotText: { fontWeight: '800', color: colors.ink, fontSize: 12.5 },
  slotSub: { fontSize: 10, color: colors.muted, fontWeight: '700', marginTop: 1 },
  emptyCard: { backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: colors.line, padding: 20, alignItems: 'center' },
  emptyText: { color: colors.muted, fontSize: 12.5, fontWeight: '600' },
});
