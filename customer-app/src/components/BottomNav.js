import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { useLang } from '../i18n';
import { useAuth } from '../../App';

export default function BottomNav({ navigation, active, owner = false }) {
  const { t } = useLang();
  const { user } = useAuth();
  const isOwner = owner || user?.role === 'OWNER';
  const items = isOwner
    ? [
        { key: 'home', label: t('home'), icon: 'home', screen: 'OwnerHome' },
        { key: 'bookings', label: t('bookings'), icon: 'calendar', screen: 'OwnerBookings' },
        { key: 'earnings', label: t('earnings'), icon: 'wallet', screen: 'OwnerEarnings' },
        { key: 'profile', label: t('profile'), icon: 'person', screen: 'Profile' },
      ]
    : [
        { key: 'home', label: t('home'), icon: 'home', screen: 'Home' },
        { key: 'bookings', label: t('bookings'), icon: 'calendar', screen: 'MyBookings' },
        { key: 'chats', label: t('chats'), icon: 'chatbubble-ellipses', screen: 'ChatList' },
        { key: 'profile', label: t('profile'), icon: 'person', screen: 'Profile' },
      ];

  return (
    <View style={styles.wrap}>
      <View style={styles.bar}>
        {items.map(item => {
          const isActive = active === item.key;
          return (
            <TouchableOpacity
              key={item.key}
              style={styles.item}
              onPress={() => navigation.navigate(item.screen, item.key === 'bookings' && isOwner ? {} : undefined)}
            >
              <Ionicons name={isActive ? item.icon : item.icon + '-outline'} size={22} color={isActive ? colors.orange : '#8A948D'} />
              <Text style={[styles.label, isActive && styles.labelActive]}>{item.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 10, paddingBottom: 8, paddingTop: 4, backgroundColor: 'transparent' },
  bar: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 20,
    height: 62,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ECEFE8',
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  label: { fontSize: 10.5, fontWeight: '700', color: '#8A948D' },
  labelActive: { color: colors.orange },
});
