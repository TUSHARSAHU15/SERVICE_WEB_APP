import React, { useEffect, useState } from 'react';
import { showAlert } from '../../alert';
import { View, Text, TouchableOpacity, StyleSheet, Alert, ActivityIndicator, TextInput, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api';
import { useLang } from '../../i18n';
import { colors, greenGradient, orangeGradient } from '../../theme';
import ScreenHeader from '../../components/ScreenHeader';
import { GradientButton, StatusPill } from '../../components/UI';
import { Reveal, PressScale } from '../../components/Anim';

export default function OwnerShopsScreen({ navigation }) {
  const { t } = useLang();
  const [shops, setShops] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [address, setAddress] = useState('');

  async function load() {
    setLoading(true);
    try {
      const [s, c] = await Promise.all([api('/shops/owner/mine'), api('/shops/categories')]);
      setShops(s); setCategories(c);
      if (!categoryId && c.length) setCategoryId(c[0].id);
    } catch (e) { showAlert('Error', e.message); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  async function createShop() {
    if (!name) return showAlert(t('nameRequired'));
    try {
      await api('/shops', { method: 'POST', body: JSON.stringify({ name, categoryId, address }) });
      setName(''); setAddress(''); setShowForm(false);
      load();
    } catch (e) { showAlert('Error', e.message); }
  }

  return (
    <View style={styles.container}>
      <ScreenHeader navigation={navigation} title={t('myShops')} />
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        <GradientButton
          label={showForm ? t('cancel') : t('addShop')}
          icon={showForm ? 'close' : 'add'}
          gradient={greenGradient}
          onPress={() => setShowForm(!showForm)}
          style={{ marginBottom: 12 }}
        />
        {showForm && (
          <Reveal from="up" duration={380} style={styles.form}>
            <Text style={styles.label}>{t('shopName')}</Text>
            <TextInput style={styles.input} placeholder={t('shopName')} placeholderTextColor="#9AA69D" value={name} onChangeText={setName} />
            <Text style={styles.label}>{t('category')}</Text>
            <View style={styles.catRow}>
              {categories.map(c => (
                <TouchableOpacity key={c.id} style={[styles.chip, categoryId === c.id && styles.chipActive]} onPress={() => setCategoryId(c.id)}>
                  <Text style={[styles.chipText, categoryId === c.id && styles.chipTextActive]}>{c.name}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.label}>{t('address')}</Text>
            <TextInput style={styles.input} placeholder={t('address')} placeholderTextColor="#9AA69D" value={address} onChangeText={setAddress} />
            <GradientButton label={t('create')} icon="checkmark" gradient={orangeGradient} onPress={createShop} style={{ marginTop: 6 }} />
          </Reveal>
        )}
        {loading ? <ActivityIndicator style={{ marginTop: 20 }} color={colors.orange} /> : null}
        {!loading && shops.map((shop, index) => (
          <Reveal key={shop.id} delay={Math.min(index, 6) * 65} from="up">
          <View style={styles.card}>
            <View style={styles.cardHead}>
              <View style={styles.shopIco}><Ionicons name="storefront" size={19} color={colors.orange} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title} numberOfLines={1}>{shop.name}</Text>
                <Text style={styles.meta} numberOfLines={1}>{[shop.category?.name, shop.address].filter(Boolean).join(' · ')}</Text>
              </View>
              <StatusPill status={shop.isApproved ? 'CONFIRMED' : 'PENDING'} label={shop.isApproved ? t('approved') : t('pendingApproval')} />
            </View>
            <View style={styles.row}>
              <TouchableOpacity style={[styles.btn, { backgroundColor: colors.orangeSoft }]} onPress={() => navigation.navigate('OwnerServices', { shopId: shop.id, shopName: shop.name })}>
                <Ionicons name="construct-outline" size={14} color={colors.orangeDeep} />
                <Text style={[styles.btnText, { color: colors.orangeDeep }]}>{t('services')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btn, { backgroundColor: colors.greenSoft }]} onPress={() => navigation.navigate('OwnerMistris', { shopId: shop.id, shopName: shop.name })}>
                <Ionicons name="people-outline" size={14} color={colors.greenDeep} />
                <Text style={[styles.btnText, { color: colors.greenDeep }]}>{t('mistris')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btn, { backgroundColor: colors.greenSoft }]} onPress={() => navigation.navigate('OwnerBookings', { shopId: shop.id })}>
                <Ionicons name="calendar-outline" size={14} color="#1F6EA0" />
                <Text style={[styles.btnText, { color: '#1F6EA0' }]}>{t('bookings')}</Text>
              </TouchableOpacity>
            </View>
            <View style={[styles.row, { marginTop: 7 }]}>
              <TouchableOpacity style={[styles.btn, { backgroundColor: '#FFF1D2' }]} onPress={() => navigation.navigate('OwnerNotify', { shopId: shop.id, shopName: shop.name })}>
                <Ionicons name="notifications-outline" size={14} color="#C98A10" />
                <Text style={[styles.btnText, { color: '#C98A10' }]}>{t('templates')}</Text>
              </TouchableOpacity>
            </View>
          </View>
          </Reveal>
        ))}
        {!loading && shops.length === 0 && (
          <Reveal from="zoom"><View style={styles.emptyCard}><Text style={styles.meta}>{t('noShopsYet')}</Text></View></Reveal>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.cream },
  form: { backgroundColor: '#fff', padding: 14, borderRadius: 16, marginBottom: 12, borderWidth: 1, borderColor: colors.line },
  input: { borderWidth: 1.4, borderColor: colors.line, borderRadius: 12, padding: 11, marginBottom: 6, backgroundColor: '#fff', color: colors.ink, fontSize: 13.5 },
  label: { fontWeight: '800', marginTop: 8, marginBottom: 5, color: colors.muted, fontSize: 10.5, textTransform: 'uppercase', letterSpacing: 0.4 },
  catRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 4 },
  chip: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 10, backgroundColor: '#F4F6F1', borderWidth: 1, borderColor: colors.line },
  chipActive: { backgroundColor: colors.orange, borderColor: colors.orange },
  chipText: { color: colors.ink, fontSize: 11.5, fontWeight: '700' },
  chipTextActive: { color: '#fff', fontWeight: '900' },
  card: { backgroundColor: '#fff', padding: 13, borderRadius: 16, marginBottom: 10, borderWidth: 1, borderColor: colors.line, elevation: 1 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  shopIco: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.orangeSoft, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15, fontWeight: '900', color: colors.ink },
  meta: { color: colors.muted, marginTop: 2, fontSize: 11.5, fontWeight: '600' },
  row: { flexDirection: 'row', gap: 7, marginTop: 11 },
  btn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 9, borderRadius: 10 },
  btnText: { fontSize: 11.5, fontWeight: '800' },
  emptyCard: { backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 20, alignItems: 'center' },
});
