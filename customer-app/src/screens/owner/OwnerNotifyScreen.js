import React, { useCallback, useEffect, useState } from 'react';
import { showAlert } from '../../alert';
import { View, Text, StyleSheet, ActivityIndicator, TextInput, ScrollView, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api';
import { useLang } from '../../i18n';
import { colors, orangeGradient } from '../../theme';
import ScreenHeader from '../../components/ScreenHeader';
import { GradientButton, InfoStrip } from '../../components/UI';
import { Reveal } from '../../components/Anim';

export default function OwnerNotifyScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const { t } = useLang();
  const { shopId, shopName } = route.params || {};
  const [booking, setBooking] = useState('');
  const [reminder, setReminder] = useState('');
  const [complete, setComplete] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const shops = await api('/shops/owner/mine');
      const shop = (shops || []).find(s => s.id === shopId);
      if (shop) {
        setBooking(shop.notifBookingTemplate || '');
        setReminder(shop.notifReminderTemplate || '');
        setComplete(shop.notifCompleteTemplate || '');
      }
    } catch (e) { showAlert('Error', e.message); }
    finally { setLoading(false); }
  }, [shopId]);

  useEffect(() => { load(); }, [load]);

  async function save() {
    setSaving(true);
    try {
      await api('/shops/' + shopId, {
        method: 'PUT',
        body: JSON.stringify({
          notifBookingTemplate: booking.trim() || null,
          notifReminderTemplate: reminder.trim() || null,
          notifCompleteTemplate: complete.trim() || null,
        }),
      });
      showAlert('', t('templatesSaved'));
    } catch (e) { showAlert('Error', e.message); }
    finally { setSaving(false); }
  }

  const fields = [
    { key: 'booking', label: t('tplBookingConfirm'), icon: 'checkmark-circle', value: booking, set: setBooking, hint: t('tplBookingDefault') },
    { key: 'reminder', label: t('tplReminder'), icon: 'alarm', value: reminder, set: setReminder, hint: t('tplReminderDefault') },
    { key: 'complete', label: t('tplWorkComplete'), icon: 'construct', value: complete, set: setComplete, hint: t('tplCompleteDefault') },
  ];

  return (
    <View style={styles.container}>
      <ScreenHeader navigation={navigation} title={t('notifyTemplates')} subtitle={shopName} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14, paddingBottom: Platform.OS !== 'web' ? Math.max(insets.bottom + 20, 30) : 30 }} showsVerticalScrollIndicator={false}>
        {loading ? <ActivityIndicator style={{ marginTop: 24 }} color={colors.orange} /> : (
          <>
            <InfoStrip icon="information-circle" text={t('notifyTemplatesSub')} tone="orange" style={{ marginBottom: 10 }} />
            {fields.map((f, i) => (
              <Reveal key={f.key} delay={i * 70} from="up" style={styles.card}>
                <View style={styles.headRow}>
                  <View style={styles.ico}><Ionicons name={f.icon} size={16} color={colors.orangeDeep} /></View>
                  <Text style={styles.label}>{f.label}</Text>
                </View>
                <TextInput
                  style={styles.input}
                  value={f.value}
                  onChangeText={f.set}
                  placeholder={f.hint}
                  placeholderTextColor="#9AA69D"
                  multiline
                  textAlignVertical="top"
                />
                <Text style={styles.example}>{f.hint}</Text>
              </Reveal>
            ))}
            <View style={styles.hintBox}>
              <Ionicons name="code-slash-outline" size={14} color={colors.muted} />
              <Text style={styles.hintText}>{t('tplHint')}</Text>
            </View>
            <GradientButton label={t('save')} icon="checkmark" gradient={orangeGradient} loading={saving} onPress={save} style={{ marginTop: 12 }} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.cream },
  card: { backgroundColor: '#fff', padding: 13, borderRadius: 16, marginBottom: 10, borderWidth: 1, borderColor: colors.line },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  ico: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.orangeSoft, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 14, fontWeight: '900', color: colors.ink },
  input: {
    borderWidth: 1.4, borderColor: colors.line, borderRadius: 12, padding: 10,
    backgroundColor: '#FAFBF7', color: colors.ink, fontSize: 13, minHeight: 76,
  },
  example: { fontSize: 10.5, color: colors.muted, marginTop: 6, lineHeight: 15 },
  hintBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 4 },
  hintText: { flex: 1, fontSize: 11, color: colors.muted, fontWeight: '600', lineHeight: 16 },
});
