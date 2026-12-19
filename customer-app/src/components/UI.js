import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { colors, greenGradient } from '../theme';

export function GradientButton({ label, onPress, gradient = greenGradient, icon, disabled, style, loading, iconRight }) {
  return (
    <TouchableOpacity
      style={[{ opacity: disabled ? 0.5 : 1 }, style]}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.85}
    >
      <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.gradBtn}>
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <>
            {icon ? <Ionicons name={icon} size={18} color="#fff" /> : null}
            <Text style={styles.gradBtnText}>{label}</Text>
            {iconRight ? <Ionicons name={iconRight} size={18} color="#fff" /> : null}
          </>
        )}
      </LinearGradient>
    </TouchableOpacity>
  );
}

export function OutlineButton({ label, onPress, icon, color = colors.navy, style, disabled }) {
  return (
    <TouchableOpacity style={[styles.outlineBtn, { borderColor: color }, style]} onPress={onPress} disabled={disabled}>
      {icon ? <Ionicons name={icon} size={17} color={color} /> : null}
      <Text style={[styles.outlineText, { color }]}>{label}</Text>
    </TouchableOpacity>
  );
}

export function Avatar({ name, size = 42, bg = colors.orange, color = '#fff' }) {
  const initials = (name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0])
    .join('')
    .toUpperCase();
  return (
    <View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }, styles.avatarShadow]}>
      <Text style={{ color, fontWeight: '900', fontSize: size * 0.36 }}>{initials}</Text>
    </View>
  );
}

export function InfoStrip({ icon = 'information-circle', text, tone = 'green', style }) {
  const pal = tone === 'blue'
    ? { bg: '#E7F3FB', border: '#C6E3F2', color: '#245D7A' }
    : tone === 'orange'
      ? { bg: '#FFF3E6', border: '#F4D3B3', color: '#8A4E12' }
      : { bg: '#EAF6EA', border: '#CDE5C5', color: '#2C6A3A' };
  return (
    <View style={[styles.infoStrip, { backgroundColor: pal.bg, borderColor: pal.border }, style]}>
      <Ionicons name={icon} size={16} color={pal.color} style={{ marginTop: 1 }} />
      <Text style={[styles.infoText, { color: pal.color }]}>{text}</Text>
    </View>
  );
}

export function SectionTitle({ title, right, style }) {
  return (
    <View style={[styles.secRow, style]}>
      <Text style={styles.secTitle}>{title}</Text>
      {right ? <Text style={styles.secRight}>{right}</Text> : null}
    </View>
  );
}

export function StatusPill({ status, label }) {
  const pal = {
    PENDING: { bg: '#FFF1DF', text: '#C96A10' },
    ACCEPTED: { bg: '#E8F3FB', text: '#1F6EA0' },
    CONFIRMED: { bg: '#EAF6EA', text: '#1F7A3B' },
    COMPLETED: { bg: '#E6F4E6', text: '#1B6B34' },
    REJECTED: { bg: '#FDECEC', text: '#B53A36' },
    CANCELLED: { bg: '#FDECEC', text: '#B53A36' },
    NO_SHOW: { bg: '#F1F1F1', text: '#666' },
  }[status] || { bg: '#F1F1F1', text: '#666' };
  return (
    <View style={{ backgroundColor: pal.bg, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 99 }}>
      <Text style={{ color: pal.text, fontSize: 10, fontWeight: '900', letterSpacing: 0.3 }}>{label || status}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  gradBtn: {
    height: 50,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  gradBtnText: { color: '#fff', fontWeight: '900', fontSize: 15.5 },
  outlineBtn: {
    height: 46,
    borderRadius: 13,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
    backgroundColor: '#fff',
  },
  outlineText: { fontWeight: '800', fontSize: 13.5 },
  avatarShadow: { shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 4, elevation: 1 },
  infoStrip: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  infoText: { flex: 1, fontSize: 11.5, lineHeight: 16, fontWeight: '600' },
  secRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  secTitle: { fontSize: 17, fontWeight: '900', color: colors.ink },
  secRight: { fontSize: 12, fontWeight: '800', color: colors.green },
});
