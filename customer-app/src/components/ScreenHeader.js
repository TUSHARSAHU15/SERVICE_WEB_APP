import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { headerGradient } from '../theme';
import { BrandMark, Wordmark } from './BrandLogo';

export default function ScreenHeader({
  navigation,
  title,
  subtitle,
  brand = false,
  right,
  gradient = headerGradient,
  showBack,
  onBack,
  children,
  titleSize = 19,
}) {
  const insets = useSafeAreaInsets();
  const canGoBack = showBack !== undefined ? showBack : !!(onBack || (navigation && navigation.canGoBack && navigation.canGoBack()));
  const topPad = Platform.OS === 'web' ? 16 : Math.max(insets.top + 8, 44);
  return (
    <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.wrap, { paddingTop: topPad }]}>
      <View style={styles.row}>
        {canGoBack ? (
          <TouchableOpacity style={styles.iconBtn} onPress={() => (onBack ? onBack() : navigation.goBack())} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="arrow-back" size={22} color="#fff" />
          </TouchableOpacity>
        ) : brand ? <View style={styles.spacer} /> : null}

        {brand ? (
          <View style={styles.brandRow}>
            <BrandMark size={30} />
            <Text style={styles.brandText}>MR. MISTRI</Text>
          </View>
        ) : (
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { fontSize: titleSize }]} numberOfLines={1}>{title}</Text>
            {subtitle ? <Text style={styles.subtitle} numberOfLines={1}>{subtitle}</Text> : null}
          </View>
        )}

        {brand ? (right || <View style={styles.spacer} />) : (
          <View style={styles.rightRow}>
            <BrandMark size={30} />
            {right}
          </View>
        )}
      </View>
      {children}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingTop: Platform.OS === 'web' ? 16 : 44,
    paddingBottom: 14,
    paddingHorizontal: 14,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36 },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  spacer: { width: 34, height: 34 },
  brandRow: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  rightRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandText: { color: '#fff', fontSize: 20, fontWeight: '900', letterSpacing: 0.2 },
  title: { color: '#fff', fontWeight: '900' },
  subtitle: { color: 'rgba(255,255,255,0.9)', fontSize: 12, marginTop: 2 },
});
