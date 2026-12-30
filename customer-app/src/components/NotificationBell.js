import React, { useCallback, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { api } from '../api';
import { colors } from '../theme';

// Bell icon with unread badge. Polls the unread count while the screen is focused.
export default function NotificationBell({ navigation, light = false }) {
  const [count, setCount] = useState(0);

  const load = useCallback(async () => {
    try {
      const r = await api('/notifications/unread-count');
      setCount(Number(r?.count || 0));
    } catch (e) { /* ignore */ }
  }, []);

  useFocusEffect(useCallback(() => {
    load();
    const timer = setInterval(load, 25000);
    return () => clearInterval(timer);
  }, [load]));

  return (
    <TouchableOpacity
      style={[styles.btn, light ? styles.btnLight : styles.btnSoft]}
      onPress={() => navigation.navigate('Notifications')}
      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
    >
      <Ionicons name="notifications-outline" size={20} color={light ? '#fff' : colors.ink} />
      {count > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{count > 9 ? '9+' : count}</Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  btnSoft: { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line },
  btnLight: { backgroundColor: 'rgba(255,255,255,0.2)' },
  badge: {
    position: 'absolute', top: -3, right: -3, minWidth: 17, height: 17, borderRadius: 9,
    backgroundColor: colors.red, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4,
    borderWidth: 1.5, borderColor: '#fff',
  },
  badgeText: { color: '#fff', fontSize: 9, fontWeight: '900' },
});
