import React, { createContext, useContext, useEffect, useState } from 'react';
import { LanguageProvider } from './src/i18n';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ActivityIndicator, View } from 'react-native';
import { loadToken, getToken, setToken, api } from './src/api';
import { saveLocation } from './src/location';
import { colors } from './src/theme';

import LoginScreen from './src/screens/LoginScreen';
import HomeScreen from './src/screens/HomeScreen';
import ShopDetailScreen from './src/screens/ShopDetailScreen';
import BookingScreen from './src/screens/BookingScreen';
import MyBookingsScreen from './src/screens/MyBookingsScreen';
import ChatListScreen from './src/screens/ChatListScreen';
import ChatScreen from './src/screens/ChatScreen';
import ProfileScreen from './src/screens/ProfileScreen';

import OwnerHomeScreen from './src/screens/owner/OwnerHomeScreen';
import OwnerShopsScreen from './src/screens/owner/OwnerShopsScreen';
import OwnerServicesScreen from './src/screens/owner/OwnerServicesScreen';
import OwnerBookingsScreen from './src/screens/owner/OwnerBookingsScreen';
import OwnerEarningsScreen from './src/screens/owner/OwnerEarningsScreen';
import OwnerSlotsScreen from './src/screens/owner/OwnerSlotsScreen';
import KycScreen from './src/screens/KycScreen';

export const AuthContext = createContext(null);
export function useAuth() { return useContext(AuthContext); }

const Stack = createNativeStackNavigator();

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      await loadToken();
      if (getToken()) {
        try {
          const u = await api('/auth/me');
          setUser(u);
          if (u && (u.latitude != null || u.longitude != null || u.locationLabel || u.radiusKm != null)) {
            saveLocation({ label: u.locationLabel || 'My area', lat: u.latitude ?? 21.209, lng: u.longitude ?? 81.378, radiusKm: u.radiusKm ?? 20 }).catch(() => {});
          }
        } catch (e) {
          setUser(null);
        }
      }
      setLoading(false);
    })();
  }, []);

  const auth = {
    user,
    setUser,
    signOut: async () => {
      setToken(null);
      setUser(null);
    },
  };

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.cream }}>
        <ActivityIndicator size="large" color={colors.orange} />
      </View>
    );
  }

  return (
    <LanguageProvider>
      <AuthContext.Provider value={auth}>
        <NavigationContainer>
          <Stack.Navigator screenOptions={{ headerShown: false }}>
            {user ? (user.role === 'OWNER' ? (
              user.kyc?.status === 'APPROVED' ? (
                <>
                  <Stack.Screen name="OwnerHome" component={OwnerHomeScreen} />
                  <Stack.Screen name="OwnerShops" component={OwnerShopsScreen} />
                  <Stack.Screen name="OwnerServices" component={OwnerServicesScreen} />
                  <Stack.Screen name="OwnerSlots" component={OwnerSlotsScreen} />
                  <Stack.Screen name="OwnerBookings" component={OwnerBookingsScreen} />
                  <Stack.Screen name="OwnerEarnings" component={OwnerEarningsScreen} />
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
                <Stack.Screen name="ChatList" component={ChatListScreen} />
                <Stack.Screen name="Chat" component={ChatScreen} />
                <Stack.Screen name="Profile" component={ProfileScreen} />
              </>
            )) : (
              <Stack.Screen name="Login" component={LoginScreen} />
            )}
          </Stack.Navigator>
        </NavigationContainer>
      </AuthContext.Provider>
    </LanguageProvider>
  );
}
