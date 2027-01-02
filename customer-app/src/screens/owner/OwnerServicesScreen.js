import React, { useEffect, useState } from 'react';
import { showAlert } from '../../alert';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, TextInput, ScrollView, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api';
import { useLang } from '../../i18n';
import { colors, greenGradient, orangeGradient } from '../../theme';
import ScreenHeader from '../../components/ScreenHeader';
import { GradientButton } from '../../components/UI';
import { Reveal } from '../../components/Anim';

export default function OwnerServicesScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const { t } = useLang();
  const { shopId, shopName } = route.params;
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [name, setName] = useState('');
  const [nameHi, setNameHi] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [duration, setDuration] = useState('30');

  async function load() {
    setLoading(true);
    try { setServices(await api('/services/shop/' + shopId)); }
    catch (e) { showAlert('Error', e.message); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  function resetForm() {
    setEditId(null);
    setName('');
    setNameHi('');
    setDescription('');
    setPrice('');
    setDuration('30');
    setShowForm(false);
  }

  function openEdit(s) {
    setEditId(s.id);
    setName(s.name || '');
    setNameHi(s.nameHi || '');
    setDescription(s.description || '');
    setPrice(String(s.price ?? ''));
    setDuration(String(s.durationMin ?? 30));
    setShowForm(true);
  }

  async function saveService() {
    if (!name.trim() || price === '') return showAlert(t('namePriceRequired'));
    const payload = {
      name: name.trim(),
      nameHi: nameHi.trim() || null,
      description: description.trim() || null,
      price: parseFloat(price),
      durationMin: parseInt(duration, 10) || 30,
    };
    try {
      if (editId) {
        await api('/services/' + editId, { method: 'PUT', body: JSON.stringify(payload) });
      } else {
        await api('/services', { method: 'POST', body: JSON.stringify({ ...payload, shopId }) });
      }
      resetForm();
      load();
    } catch (e) { showAlert('Error', e.message); }
  }

  function remove(s) {
    showAlert(t('deactivate'), `Deactivate "${s.name}"?`, [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('deactivate'),
        style: 'destructive',
        onPress: async () => {
          try { await api('/services/' + s.id, { method: 'DELETE' }); load(); }
          catch (e) { showAlert('Error', e.message); }
        },
      },
    ]);
  }

  return (
    <View style={styles.container}>
      <ScreenHeader navigation={navigation} title={t('services')} subtitle={shopName} />
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: Platform.OS !== 'web' ? Math.max(insets.bottom + 20, 24) : 24 }} showsVerticalScrollIndicator={false}>
        <GradientButton
          label={showForm ? t('cancel') : t('addService')}
          icon={showForm ? 'close' : 'add'}
          gradient={greenGradient}
          onPress={() => { if (showForm) resetForm(); else setShowForm(true); }}
          style={{ marginBottom: 12 }}
        />
        {showForm && (
          <Reveal from="up" duration={380} style={styles.form}>
            <Text style={styles.label}>{t('serviceName')} *</Text>
            <TextInput style={styles.input} placeholder={t('serviceNamePh')} placeholderTextColor="#9AA69D" value={name} onChangeText={setName} />
            <Text style={styles.label}>Hindi Name (Optional)</Text>
            <TextInput style={styles.input} placeholder="e.g. फैन रिपेयर" placeholderTextColor="#9AA69D" value={nameHi} onChangeText={setNameHi} />
            <Text style={styles.label}>Description (Optional)</Text>
            <TextInput style={styles.input} placeholder="Short details" placeholderTextColor="#9AA69D" value={description} onChangeText={setDescription} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>{t('price')} *</Text>
                <TextInput style={styles.input} placeholder={t('pricePh')} placeholderTextColor="#9AA69D" keyboardType="numeric" value={price} onChangeText={setPrice} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>{t('duration')}</Text>
                <TextInput style={styles.input} placeholder={t('durationPh')} placeholderTextColor="#9AA69D" keyboardType="numeric" value={duration} onChangeText={setDuration} />
              </View>
            </View>
            <GradientButton label={editId ? t('save') : t('add')} icon={editId ? 'checkmark' : 'add'} gradient={orangeGradient} onPress={saveService} style={{ marginTop: 8 }} />
          </Reveal>
        )}
        {loading ? <ActivityIndicator style={{ marginTop: 20 }} color={colors.orange} /> : null}
        {!loading && services.length === 0 ? (
          <View style={styles.emptyCard}><Text style={styles.meta}>{t('noData')}</Text></View>
        ) : null}
        {!loading && services.map((s, index) => (
          <Reveal key={s.id} delay={Math.min(index, 6) * 65} from="up">
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sname}>{s.name}{s.nameHi ? ` (${s.nameHi})` : ''}</Text>
                <Text style={styles.meta}>₹{s.price} · {s.durationMin} {t('min')}</Text>
                {s.description ? <Text style={styles.meta} numberOfLines={2}>{s.description}</Text> : null}
              </View>
              <View style={styles.btnRow}>
                <TouchableOpacity style={styles.editBtn} onPress={() => openEdit(s)}>
                  <Ionicons name="create-outline" size={14} color={colors.orangeDeep} />
                  <Text style={styles.editText}>{t('edit') || 'Edit'}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.dangerBtn} onPress={() => remove(s)}>
                  <Ionicons name="trash-outline" size={14} color={colors.red} />
                  <Text style={styles.btnText}>{t('deactivate')}</Text>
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
  input: { borderWidth: 1.4, borderColor: colors.line, borderRadius: 12, padding: 11, backgroundColor: '#fff', color: colors.ink, fontSize: 13.5 },
  label: { fontWeight: '800', marginTop: 8, marginBottom: 5, color: colors.muted, fontSize: 10.5, textTransform: 'uppercase', letterSpacing: 0.4 },
  card: { backgroundColor: '#fff', padding: 13, borderRadius: 16, marginBottom: 10, borderWidth: 1, borderColor: colors.line, elevation: 1 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sname: { fontSize: 15, fontWeight: '900', color: colors.ink },
  meta: { color: colors.muted, marginTop: 2, fontSize: 11.5, fontWeight: '600' },
  btnRow: { flexDirection: 'row', gap: 6 },
  editBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.orangeSoft, borderWidth: 1.2, borderColor: '#F5CE9F', paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10 },
  editText: { color: colors.orangeDeep, fontSize: 11.5, fontWeight: '800' },
  dangerBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FFF6F6', borderWidth: 1.2, borderColor: '#F0C3C1', paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10 },
  btnText: { color: colors.red, fontSize: 11.5, fontWeight: '800' },
  emptyCard: { backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 20, alignItems: 'center' },
});
