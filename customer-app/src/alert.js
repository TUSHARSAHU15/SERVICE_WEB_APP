import { Alert, Platform } from 'react-native';

// React Native Web has no Alert.alert (it is a no-op). Use window.alert on web
// so validation/error messages show and button callbacks run.
export function showAlert(title, message, buttons) {
  if (Platform.OS === 'web') {
    const text = [title, message].filter((x) => x != null && String(x).trim() !== '').join('\n\n');
    if (typeof window !== 'undefined' && typeof window.alert === 'function') {
      window.alert(text || ' ');
    }
    const ok = Array.isArray(buttons) && buttons.length ? buttons[buttons.length - 1] : null;
    if (ok && typeof ok.onPress === 'function') ok.onPress();
    return;
  }
  Alert.alert(title || '', message || '', buttons);
}
