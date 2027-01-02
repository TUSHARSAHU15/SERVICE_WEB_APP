import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import appConfig from '../app.json';
import { api } from './api';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

export async function registerForPushNotifications() {
  if (Platform.OS === 'web' || !Device.isDevice) return null;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
      });
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') return null;

    const projectId = appConfig?.expo?.extra?.eas?.projectId;
    const tokenRes = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    const pushToken = tokenRes?.data;
    if (pushToken) {
      await api('/notifications/register-token', {
        method: 'POST',
        body: JSON.stringify({ pushToken }),
      });
    }
    return pushToken || null;
  } catch (e) {
    // Gracefully ignore in Expo Go or when FCM is not configured yet.
    return null;
  }
}

export async function clearPushToken() {
  if (Platform.OS === 'web') return;
  try {
    await api('/notifications/register-token', {
      method: 'POST',
      body: JSON.stringify({ pushToken: null }),
    });
  } catch (e) { /* ignore */ }
}
