import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Easing, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { useLang } from '../i18n';
import { useAuth } from '../../App';
import { PressScale, Reveal } from './Anim';

const NATIVE = Platform.OS !== 'web';

function NavItem({ item, isActive, onPress }) {
  const bounce = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isActive) {
      bounce.setValue(0);
      Animated.spring(bounce, { toValue: 1, speed: 18, bounciness: 12, useNativeDriver: NATIVE }).start();
    }
  }, [isActive]);

  const scale = bounce.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] });
  const lift = bounce.interpolate({ inputRange: [0, 1], outputRange: [0, -3] });

  return (
    <PressScale style={styles.item} onPress={onPress} activeScale={0.9}>
      <Animated.View style={{ alignItems: 'center', transform: [{ scale }, { translateY: lift }] }}>
        <Ionicons name={isActive ? item.icon : item.icon + '-outline'} size={22} color={isActive ? colors.orange : '#8A948D'} />
      </Animated.View>
      <Text style={[styles.label, isActive && styles.labelActive]}>{item.label}</Text>
      <Animated.View style={[styles.dot, { opacity: isActive ? bounce : 0, transform: [{ scale: bounce }] }]} />
    </PressScale>
  );
}

export default function BottomNav({ navigation, active, owner = false }) {
  const insets = useSafeAreaInsets();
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

  function go(item) {
    if (item.key === active) return;
    const homeName = isOwner ? 'OwnerHome' : 'Home';
    if (item.key === 'home') {
      navigation.popToTop();
      return;
    }
    // Keep one clean stack: Home below, selected tab on top.
    const routes = navigation.getState()?.routes || [];
    const homeRoute = routes.find(r => r.name === homeName);
    navigation.reset({
      index: 1,
      routes: [
        homeRoute ? { key: homeRoute.key, name: homeName } : { name: homeName },
        { name: item.screen },
      ],
    });
  }

  return (
    <Reveal from="down" delay={60} duration={360} style={[styles.wrap, Platform.OS !== 'web' && { paddingBottom: Math.max(insets.bottom + 6, 12) }]}>
      <View style={styles.bar}>
        {items.map(item => (
          <NavItem
            key={item.key}
            item={item}
            isActive={active === item.key}
            onPress={() => go(item)}
          />
        ))}
      </View>
    </Reveal>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: 10,
    paddingBottom: 8,
    paddingTop: 4,
    backgroundColor: 'transparent',
    ...(Platform.OS === 'web' ? { maxWidth: 540, width: '100%', alignSelf: 'center' } : {}),
  },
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
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, height: '100%' },
  label: { fontSize: 10.5, fontWeight: '700', color: '#8A948D' },
  labelActive: { color: colors.orange, fontWeight: '900' },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.orange, position: 'absolute', bottom: 6 },
});
