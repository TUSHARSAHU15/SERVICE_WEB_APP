import React, { useCallback, useState } from 'react';
import { showAlert } from '../../alert';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, TextInput, ScrollView, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api';
import { useLang } from '../../i18n';
import { colors, greenGradient, orangeGradient } from '../../theme';
import ScreenHeader from '../../components/ScreenHeader';
import { GradientButton } from '../../components/UI';
import { Reveal, PressScale } from '../../components/Anim';

function shortTime(str) {
  if (!str) return '';
  const [hStr, mStr = '00'] = String(str).split(':');
  const h = parseInt(hStr, 10);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}${mStr === '00' ? '' : ':' + mStr} ${ampm}`;
}

const EMPTY_FORM = { name: '', phone: '', startTime: '10:00', endTime: '19:00', breakStart: '', breakEnd: '', bufferMin: '30' };

export default function OwnerMistrisScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const { t } = useLang();
  const { shopId, shopName } = route.params || {};
  const [mistris, setMistris] = useState([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [holidayDraft, setHolidayDraft] = useState({});
  const [slotDate, setSlotDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [slots, setSlots] = useState([]);
  const [slotsOpen, setSlotsOpen] = useState(false);

  async function loadSlots(d = slotDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.trim())) return;
    try {
      setSlots(await api(`/mistris/shop/${shopId}/slots?date=${d.trim()}`));
    } catch (e) { /* ignore */ }
  }

  async function load() {
    try {
      setMistris(await api('/mistris/shop/' + shopId));
      if (slotsOpen) await loadSlots();
    }
    catch (e) { showAlert('Error', e.message); }
    finally { setLoading(false); }
  }

  useFocusEffect(useCallback(() => { load(); }, [shopId]));

  function setField(k, v) { setForm(prev => ({ ...prev, [k]: v })); }

  function openAdd() {
    setEditId(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  }

  function openEdit(m) {
    setEditId(m.id);
    setForm({
      name: m.name || '',
      phone: m.phone || '',
      startTime: m.startTime || '10:00',
      endTime: m.endTime || '19:00',
      breakStart: m.breakStart || '',
      breakEnd: m.breakEnd || '',
      bufferMin: String(m.bufferMin ?? 30),
    });
    setFormOpen(true);
  }

  async function save() {
    if (!form.name.trim()) return showAlert('', t('nameRequired'));
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim() || null,
        startTime: form.startTime.trim(),
        endTime: form.endTime.trim(),
        breakStart: form.breakStart.trim() || null,
        breakEnd: form.breakEnd.trim() || null,
        bufferMin: Number(form.bufferMin) || 0,
      };
      if (editId) await api('/mistris/' + editId, { method: 'PUT', body: JSON.stringify(payload) });
      else await api('/mistris/shop/' + shopId, { method: 'POST', body: JSON.stringify(payload) });
      setFormOpen(false);
      setEditId(null);
      await load();
      showAlert('', t('mistriSaved'));
    } catch (e) { showAlert('Error', e.message); }
    finally { setSaving(false); }
  }

  async function toggleBlock(m) {
    try {
      await api('/mistris/' + m.id + '/block', { method: 'POST', body: JSON.stringify({ blocked: !m.isBlocked }) });
      await load();
    } catch (e) { showAlert('Error', e.message); }
  }

  function removeMistri(m) {
    showAlert(t('remove'), t('mistriRemoveConfirm'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('remove'),
        style: 'destructive',
        onPress: async () => {
          try {
            await api('/mistris/' + m.id, { method: 'DELETE' });
            await load();
            showAlert('', t('mistriRemoved'));
          } catch (e) { showAlert('Error', e.message); }
        },
      },
    ]);
  }

  async function addHoliday(m) {
    const d = holidayDraft[m.id] || '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.trim())) return showAlert('', t('dateLabel'));
    try {
      await api('/mistris/' + m.id + '/holiday', { method: 'POST', body: JSON.stringify({ date: d.trim() }) });
      setHolidayDraft(prev => ({ ...prev, [m.id]: '' }));
      await load();
      showAlert('', t('holidayAdded'));
    } catch (e) { showAlert('Error', e.message); }
  }

  async function removeHoliday(m, h) {
    const d = String(h.date).slice(0, 10);
    try {
      await api('/mistris/' + m.id + '/holiday?date=' + d, { method: 'DELETE' });
      await load();
    } catch (e) { showAlert('Error', e.message); }
  }

  return (
    <View style={styles.container}>
      <ScreenHeader navigation={navigation} title={t('mistris')} subtitle={shopName} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14, paddingBottom: Platform.OS !== 'web' ? Math.max(insets.bottom + 20, 30) : 30 }} showsVerticalScrollIndicator={false}>
        <GradientButton
          label={formOpen ? t('cancel') : t('addMistri')}
          icon={formOpen ? 'close' : 'add'}
          gradient={formOpen ? orangeGradient : greenGradient}
          onPress={() => { if (formOpen) { setFormOpen(false); setEditId(null); } else openAdd(); }}
          style={{ marginBottom: 12 }}
        />

        <TouchableOpacity
          style={styles.slotToggle}
          onPress={() => {
            const next = !slotsOpen;
            setSlotsOpen(next);
            if (next) loadSlots();
          }}
        >
          <Ionicons name="time-outline" size={16} color={colors.orangeDeep} />
          <Text style={styles.slotToggleText}>{slotsOpen ? 'Hide Shop Slots' : 'View Shop Slots (Booked / Free)'}</Text>
          <Ionicons name={slotsOpen ? 'chevron-up' : 'chevron-down'} size={16} color={colors.orangeDeep} />
        </TouchableOpacity>

        {slotsOpen ? (
          <View style={styles.slotsBox}>
            <View style={styles.slotDateRow}>
              <TextInput
                style={[styles.input, { flex: 1, marginBottom: 0 }]}
                value={slotDate}
                onChangeText={setSlotDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#9AA69D"
              />
              <TouchableOpacity style={styles.slotRefreshBtn} onPress={() => loadSlots(slotDate)}>
                <Ionicons name="refresh" size={16} color="#fff" />
              </TouchableOpacity>
            </View>
            <View style={styles.slotGrid}>
              {slots.length === 0 ? <Text style={styles.hint}>No slots for this date</Text> : slots.map(sl => {
                const free = sl.freeCount ?? (sl.status === 'FULL' ? 0 : 1);
                const total = sl.totalCount ?? Math.max(free, 1);
                const isFull = sl.status === 'FULL' || free === 0;
                const isLow = !isFull && total > 1 && free / total <= 0.5;
                return (
                  <View
                    key={sl.startTime}
                    style={[
                      styles.slotChip,
                      isLow && styles.slotChipLow,
                      isFull && styles.slotChipFull,
                    ]}
                  >
                    <Text style={[styles.slotTime, isLow && { color: '#8A6400' }, isFull && { color: colors.red }]}>
                      {shortTime(sl.startTime)}
                    </Text>
                    <Text style={[styles.slotCount, isLow && { color: '#8A6400' }, isFull && { color: colors.red }]}>
                      {isFull ? 'FULL' : `${free}/${total} free`}
                    </Text>
                  </View>
                );
              })}
            </View>
            {slots.length > 0 ? (
              <View style={styles.slotLegend}>
                <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: colors.greenSoft, borderColor: '#C4E0BE' }]} /><Text style={styles.legendText}>Available</Text></View>
                <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: '#FFF8E1', borderColor: '#F3DF9A' }]} /><Text style={styles.legendText}>Limited</Text></View>
                <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: '#FDECEC', borderColor: '#F3C4C2' }]} /><Text style={styles.legendText}>Full</Text></View>
              </View>
            ) : null}
          </View>
        ) : null}

        {formOpen ? (
          <Reveal from="up" duration={360} style={styles.form}>
            <Text style={styles.formTitle}>{editId ? t('editMistri') : t('addMistri')}</Text>
            <Text style={styles.label}>{t('mistriName')}</Text>
            <TextInput style={styles.input} value={form.name} onChangeText={v => setField('name', v)} placeholder={t('mistriNamePh')} placeholderTextColor="#9AA69D" />
            <Text style={styles.label}>{t('mistriPhone')}</Text>
            <TextInput style={styles.input} value={form.phone} onChangeText={v => setField('phone', v)} placeholder="9876543210" placeholderTextColor="#9AA69D" keyboardType="phone-pad" />

            <Text style={styles.hint}>{t('timeFormatHint')}</Text>
            <View style={styles.twoCol}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>{t('startTime')}</Text>
                <TextInput style={styles.input} value={form.startTime} onChangeText={v => setField('startTime', v)} placeholder="10:00" placeholderTextColor="#9AA69D" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>{t('endTime')}</Text>
                <TextInput style={styles.input} value={form.endTime} onChangeText={v => setField('endTime', v)} placeholder="19:00" placeholderTextColor="#9AA69D" />
              </View>
            </View>

            <Text style={styles.label}>{t('breakLabel')}</Text>
            <View style={styles.twoCol}>
              <View style={{ flex: 1 }}>
                <TextInput style={styles.input} value={form.breakStart} onChangeText={v => setField('breakStart', v)} placeholder={t('breakStart')} placeholderTextColor="#9AA69D" />
              </View>
              <View style={{ flex: 1 }}>
                <TextInput style={styles.input} value={form.breakEnd} onChangeText={v => setField('breakEnd', v)} placeholder={t('breakEnd')} placeholderTextColor="#9AA69D" />
              </View>
            </View>

            <Text style={styles.label}>{t('bufferMin')}</Text>
            <TextInput style={styles.input} value={form.bufferMin} onChangeText={v => setField('bufferMin', v)} placeholder="30" placeholderTextColor="#9AA69D" keyboardType="numeric" />
            <Text style={styles.hint}>{t('bufferHint')}</Text>

            <GradientButton label={t('save')} icon="checkmark" gradient={orangeGradient} loading={saving} onPress={save} style={{ marginTop: 10 }} />
          </Reveal>
        ) : null}

        {loading ? <ActivityIndicator style={{ marginTop: 24 }} color={colors.orange} /> : null}
        {!loading && mistris.length === 0 ? (
          <View style={styles.emptyCard}><Text style={styles.emptyText}>{t('noMistris')}</Text></View>
        ) : null}

        {!loading && mistris.map((m, index) => (
          <Reveal key={m.id} delay={Math.min(index, 6) * 55} from="up">
          <View style={[styles.card, (!m.isActive || m.isBlocked) && styles.cardDim]}>
            <View style={styles.headRow}>
              <View style={[styles.avatar, { backgroundColor: m.isBlocked ? '#FBE3E3' : colors.greenSoft }]}>
                <Ionicons name="person" size={18} color={m.isBlocked ? colors.red : colors.greenDeep} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={1}>{m.name}</Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {shortTime(m.startTime)} – {shortTime(m.endTime)}
                  {m.breakStart && m.breakEnd ? ` · ${t('breakLabel')}: ${shortTime(m.breakStart)}–${shortTime(m.breakEnd)}` : ''}
                </Text>
                <Text style={styles.meta}>{t('bufferMin')}: {m.bufferMin ?? 30} {t('min')}</Text>
              </View>
              {m.isBlocked ? <View style={styles.blockedPill}><Text style={styles.blockedText}>{t('blocked')}</Text></View> : null}
              {!m.isActive ? <View style={styles.blockedPill}><Text style={styles.blockedText}>{t('deactivate')}</Text></View> : null}
            </View>

            <View style={styles.actionRow}>
              <TouchableOpacity style={[styles.btn, { backgroundColor: colors.orangeSoft }]} onPress={() => openEdit(m)}>
                <Ionicons name="create-outline" size={14} color={colors.orangeDeep} />
                <Text style={[styles.btnText, { color: colors.orangeDeep }]}>{t('edit')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btn, { backgroundColor: m.isBlocked ? colors.greenSoft : '#FFF6F6' }]} onPress={() => toggleBlock(m)}>
                <Ionicons name={m.isBlocked ? 'lock-open-outline' : 'ban-outline'} size={14} color={m.isBlocked ? colors.greenDeep : colors.red} />
                <Text style={[styles.btnText, { color: m.isBlocked ? colors.greenDeep : colors.red }]}>{m.isBlocked ? t('unblock') : t('block')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btn, { backgroundColor: '#FFF6F6' }]} onPress={() => removeMistri(m)}>
                <Ionicons name="trash-outline" size={14} color={colors.red} />
                <Text style={[styles.btnText, { color: colors.red }]}>{t('remove')}</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.holidayBox}>
              <Text style={styles.holidayTitle}>{t('holidays')}</Text>
              {(m.holidays || []).length === 0 ? (
                <Text style={styles.holidayEmpty}>{t('noHolidays')}</Text>
              ) : (m.holidays || []).map(h => {
                const d = String(h.date).slice(0, 10);
                return (
                  <View key={h.id} style={styles.holidayRow}>
                    <Ionicons name="calendar-clear-outline" size={13} color={colors.red} />
                    <Text style={styles.holidayDate}>{d}{h.reason ? ' · ' + h.reason : ''}</Text>
                    <TouchableOpacity onPress={() => removeHoliday(m, h)} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                      <Ionicons name="close-circle" size={17} color="#C98A8A" />
                    </TouchableOpacity>
                  </View>
                );
              })}
              <View style={styles.holidayAddRow}>
                <TextInput
                  style={[styles.input, { flex: 1, marginBottom: 0 }]}
                  value={holidayDraft[m.id] || ''}
                  onChangeText={v => setHolidayDraft(prev => ({ ...prev, [m.id]: v }))}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor="#9AA69D"
                />
                <TouchableOpacity style={styles.addHolidayBtn} onPress={() => addHoliday(m)}>
                  <Ionicons name="add" size={16} color="#fff" />
                  <Text style={styles.addHolidayText}>{t('add')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
          </Reveal>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.cream },
  form: { backgroundColor: '#fff', padding: 14, borderRadius: 16, marginBottom: 12, borderWidth: 1, borderColor: colors.line },
  formTitle: { fontSize: 15, fontWeight: '900', color: colors.ink, marginBottom: 4 },
  label: { fontWeight: '800', marginTop: 8, marginBottom: 5, color: colors.muted, fontSize: 10.5, textTransform: 'uppercase', letterSpacing: 0.4 },
  hint: { fontSize: 10.5, color: colors.muted, marginTop: 2, marginBottom: 2 },
  input: { borderWidth: 1.4, borderColor: colors.line, borderRadius: 12, padding: 10, marginBottom: 4, backgroundColor: '#fff', color: colors.ink, fontSize: 13.5 },
  twoCol: { flexDirection: 'row', gap: 8 },
  emptyCard: { backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 22, alignItems: 'center' },
  emptyText: { color: colors.muted, fontSize: 12.5, fontWeight: '600' },
  card: { backgroundColor: '#fff', padding: 13, borderRadius: 16, marginBottom: 10, borderWidth: 1, borderColor: colors.line, elevation: 1 },
  cardDim: { opacity: 0.78 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 15, fontWeight: '900', color: colors.ink },
  meta: { color: colors.muted, fontSize: 11.5, marginTop: 2, fontWeight: '600' },
  blockedPill: { backgroundColor: '#FBE3E3', borderRadius: 99, paddingHorizontal: 8, paddingVertical: 3 },
  blockedText: { color: colors.red, fontSize: 9.5, fontWeight: '900' },
  actionRow: { flexDirection: 'row', gap: 7, marginTop: 10 },
  btn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 8, borderRadius: 10 },
  btnText: { fontSize: 11, fontWeight: '800' },
  holidayBox: { marginTop: 11, backgroundColor: '#FAFBF7', borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 10 },
  holidayTitle: { fontSize: 10.5, fontWeight: '900', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 4 },
  holidayEmpty: { fontSize: 11.5, color: colors.muted, fontWeight: '600' },
  holidayRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 3 },
  holidayDate: { flex: 1, fontSize: 12, fontWeight: '800', color: colors.ink },
  holidayAddRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  addHolidayBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: colors.green, paddingHorizontal: 10, paddingVertical: 9, borderRadius: 10 },
  addHolidayText: { color: '#fff', fontSize: 11.5, fontWeight: '900' },
  slotToggle: {
    flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.orangeSoft,
    borderWidth: 1, borderColor: '#F5CE9F', borderRadius: 12, padding: 11, marginBottom: 12,
  },
  slotToggleText: { flex: 1, fontSize: 12.5, fontWeight: '800', color: colors.orangeDeep },
  slotsBox: {
    backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: colors.line,
    padding: 12, marginBottom: 12,
  },
  slotDateRow: { flexDirection: 'row', gap: 8, alignItems: 'center', marginBottom: 10 },
  slotRefreshBtn: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center' },
  slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  slotChip: {
    minWidth: '31%', flexGrow: 1, backgroundColor: colors.greenSoft, borderWidth: 1,
    borderColor: '#C4E0BE', borderRadius: 10, paddingVertical: 7, paddingHorizontal: 8, alignItems: 'center',
  },
  slotChipLow: { backgroundColor: '#FFF8E1', borderColor: '#F3DF9A' },
  slotChipFull: { backgroundColor: '#FDECEC', borderColor: '#F3C4C2' },
  slotTime: { fontSize: 11.5, fontWeight: '900', color: colors.greenDeep },
  slotCount: { fontSize: 10, fontWeight: '700', color: colors.green, marginTop: 1 },
  slotLegend: { flexDirection: 'row', gap: 14, marginTop: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 11, height: 11, borderRadius: 4, borderWidth: 1 },
  legendText: { fontSize: 10.5, fontWeight: '700', color: colors.muted },
});
