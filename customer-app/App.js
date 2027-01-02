import React, { useEffect, useState } from 'react';
import { AuthContext, useAuth } from './src/auth';
import { LanguageProvider } from './src/i18n';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { View, Text, Platform, useWindowDimensions } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { loadToken, getToken, setToken, setOnAuthError, api } from './src/api';
import { registerForPushNotifications, clearPushToken } from './src/push';
import { saveLocation } from './src/location';
import { colors } from './src/theme';
import { BrandMark, Wordmark } from './src/components/BrandLogo';
import { Pulse, Reveal } from './src/components/Anim';

import LoginScreen from './src/screens/LoginScreen';
import HomeScreen from './src/screens/HomeScreen';
import ShopDetailScreen from './src/screens/ShopDetailScreen';
import BookingScreen from './src/screens/BookingScreen';
import MyBookingsScreen from './src/screens/MyBookingsScreen';
import ChatListScreen from './src/screens/ChatListScreen';
import ChatScreen from './src/screens/ChatScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import NotificationsScreen from './src/screens/NotificationsScreen';

import OwnerHomeScreen from './src/screens/owner/OwnerHomeScreen';
import OwnerShopsScreen from './src/screens/owner/OwnerShopsScreen';
import OwnerServicesScreen from './src/screens/owner/OwnerServicesScreen';
import OwnerBookingsScreen from './src/screens/owner/OwnerBookingsScreen';
import OwnerEarningsScreen from './src/screens/owner/OwnerEarningsScreen';
import OwnerMistrisScreen from './src/screens/owner/OwnerMistrisScreen';
import OwnerNotifyScreen from './src/screens/owner/OwnerNotifyScreen';
import KycScreen from './src/screens/KycScreen';

export { AuthContext, useAuth };

const Stack = createNativeStackNavigator();

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const { width } = useWindowDimensions();
  const isWideWeb = Platform.OS === 'web' && width >= 768;

  useEffect(() => {
    setOnAuthError(() => setUser(null));
    (async () => {
      await loadToken();
      if (getToken()) {
        try {
          const u = await api('/auth/me');
          setUser(u);
          if (u && u.latitude != null && u.longitude != null) {
            saveLocation({
              label: u.locationLabel || 'Nearby area',
              lat: u.latitude,
              lng: u.longitude,
              radiusKm: u.radiusKm ?? 20,
            }).catch(() => {});
          }
        } catch (e) {
          setUser(null);
        }
      }
      setLoading(false);
    })();
  }, []);

  useEffect(() => {
    if (user?.id) {
      registerForPushNotifications();
    }
  }, [user?.id]);

  const auth = {
    user,
    setUser,
    signOut: async () => {
      await clearPushToken();
      setToken(null);
      setUser(null);
    },
  };

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.cream }}>
        <Reveal from="zoom" duration={520}>
          <Pulse min={0.95} max={1.05}>
            <BrandMark size={96} style={{ borderRadius: 24, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 14, elevation: 5 }} />
          </Pulse>
        </Reveal>
        <Reveal delay={180} from="up" style={{ marginTop: 16 }}>
          <Wordmark size={28} />
        </Reveal>
        <Reveal delay={320} from="up">
          <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700', marginTop: 6, letterSpacing: 0.4 }}>Loading…</Text>
        </Reveal>
      </View>
    );
  }

  return (
    <SafeAreaProvider>
    <LanguageProvider>
      <AuthContext.Provider value={auth}>
        <View style={isWideWeb ? { flex: 1, backgroundColor: '#ECECE6', alignItems: 'center' } : { flex: 1 }}>
          <View style={isWideWeb ? { flex: 1, width: '100%', maxWidth: 920, backgroundColor: colors.cream, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 24, borderLeftWidth: 1, borderRightWidth: 1, borderColor: '#E2E4DC', overflow: 'hidden' } : { flex: 1 }}>
            <NavigationContainer>
          <Stack.Navigator
            screenOptions={{
              headerShown: false,
              animation: 'slide_from_right',
              animationDuration: 300,
              gestureEnabled: true,
              contentStyle: { backgroundColor: colors.cream },
            }}
          >
            {user ? (user.role === 'OWNER' ? (
              user.kyc?.status === 'APPROVED' ? (
                <>
                  <Stack.Screen name="OwnerHome" component={OwnerHomeScreen} />
                  <Stack.Screen name="OwnerShops" component={OwnerShopsScreen} />
                  <Stack.Screen name="OwnerServices" component={OwnerServicesScreen} />
                  <Stack.Screen name="OwnerMistris" component={OwnerMistrisScreen} />
                  <Stack.Screen name="OwnerNotify" component={OwnerNotifyScreen} />
                  <Stack.Screen name="OwnerBookings" component={OwnerBookingsScreen} />
                  <Stack.Screen name="OwnerEarnings" component={OwnerEarningsScreen} />
                  <Stack.Screen name="Notifications" component={NotificationsScreen} />
                  <Stack.Screen name="ChatList" component={ChatListScreen} />
                  <Stack.Screen name="Chat" component={ChatScreen} />
                  <Stack.Screen name="Profile" component={ProfileScreen} />
                </>
              ) : (
                <Stack.Screen name="Kyc" component={KycScreen} />
              )
            ) : (
              <>
                <Stack.Screen name="Home" component={HomeScreen} />
                <Stack.Screen name="ShopDetail" component={ShopDetailScreen} />
                <Stack.Screen name="Booking" component={BookingScreen} />
                <Stack.Screen name="MyBookings" component={MyBookingsScreen} />
                <Stack.Screen name="Notifications" component={NotificationsScreen} />
                <Stack.Screen name="ChatList" component={ChatListScreen} />
                <Stack.Screen name="Chat" component={ChatScreen} />
                <Stack.Screen name="Profile" component={ProfileScreen} />
              </>
            )) : (
              <Stack.Screen name="Login" component={LoginScreen} options={{ animation: 'fade', animationDuration: 420 }} />
            )}
          </Stack.Navigator>
        </NavigationContainer>
          </View>
        </View>
      </AuthContext.Provider>
    </LanguageProvider>
    </SafeAreaProvider>
  );
}
