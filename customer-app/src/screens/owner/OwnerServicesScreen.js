import React, { useEffect, useState } from 'react';
import { showAlert } from '../../alert';
import { View, Text, TouchableOpacity, StyleSheet, Alert, ActivityIndicator, TextInput, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api';
import { useLang } from '../../i18n';
import { colors, greenGradient, orangeGradient } from '../../theme';
import ScreenHeader from '../../components/ScreenHeader';
import { GradientButton } from '../../components/UI';
import { Reveal } from '../../components/Anim';

export default function OwnerServicesScreen({ route, navigation }) {
  const { t } = useLang();
  const { shopId, shopName } = route.params;
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [duration, setDuration] = useState('30');

  async function load() {
    setLoading(true);
    try { setServices(await api('/services/shop/' + shopId)); }
    catch (e) { showAlert('Error', e.message); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  async function addService() {
    if (!name || !price) return showAlert(t('namePriceRequired'));
    try {
      await api('/services', { method: 'POST', body: JSON.stringify({ shopId, name, price: parseFloat(price), durationMin: parseInt(duration) }) });
      setName(''); setPrice(''); setDuration('30'); setShowForm(false);
      load();
    } catch (e) { showAlert('Error', e.message); }
  }

  async function remove(id) {
    try { await api('/services/' + id, { method: 'DELETE' }); load(); }
    catch (e) { showAlert('Error', e.message); }
  }

  return (
    <View style={styles.container}>
      <ScreenHeader navigation={navigation} title={t('services')} subtitle={shopName} />
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        <GradientButton
          label={showForm ? t('cancel') : t('addService')}
          icon={showForm ? 'close' : 'add'}
          gradient={greenGradient}
          onPress={() => setShowForm(!showForm)}
          style={{ marginBottom: 12 }}
        />
        {showForm && (
          <Reveal from="up" duration={380} style={styles.form}>
            <Text style={styles.label}>{t('serviceName')}</Text>
            <TextInput style={styles.input} placeholder={t('serviceNamePh')} placeholderTextColor="#9AA69D" value={name} onChangeText={setName} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>{t('price')}</Text>
                <TextInput style={styles.input} placeholder={t('pricePh')} placeholderTextColor="#9AA69D" keyboardType="numeric" value={price} onChangeText={setPrice} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>{t('duration')}</Text>
                <TextInput style={styles.input} placeholder={t('durationPh')} placeholderTextColor="#9AA69D" keyboardType="numeric" value={duration} onChangeText={setDuration} />
              </View>
            </View>
            <GradientButton label={t('add')} icon="add" gradient={orangeGradient} onPress={addService} style={{ marginTop: 8 }} />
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
                <Text style={styles.sname}>{s.name}</Text>
                <Text style={styles.meta}>₹{s.price} · {s.durationMin} {t('min')}</Text>
              </View>
              <TouchableOpacity style={styles.dangerBtn} onPress={() => remove(s.id)}>
                <Ionicons name="trash-outline" size={14} color={colors.red} />
                <Text style={styles.btnText}>{t('deactivate')}</Text>
              </TouchableOpacity>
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
  dangerBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FFF6F6', borderWidth: 1.2, borderColor: '#F0C3C1', paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10 },
  btnText: { color: colors.red, fontSize: 11.5, fontWeight: '800' },
  emptyCard: { backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 20, alignItems: 'center' },
});
