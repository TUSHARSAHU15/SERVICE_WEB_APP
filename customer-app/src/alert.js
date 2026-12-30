import { Alert, Platform } from 'react-native';

// React Native Web has no Alert.alert (it is a no-op). Use window.alert/window.confirm on web
// so validation/error messages show and button callbacks run.
export function showAlert(title, message, buttons) {
  if (Platform.OS === 'web') {
    const text = [title, message].filter((x) => x != null && String(x).trim() !== '').join('\n\n');
    const list = Array.isArray(buttons) ? buttons : [];
    const cancelBtn = list.find((b) => b && b.style === 'cancel');
    if (window.confirm && cancelBtn && list.length > 1) {
      // Confirmation dialog: run the action only when the user confirms.
      const actionBtn = list.filter((b) => b !== cancelBtn).pop();
      const ok = window.confirm(text || ' ');
      if (ok && actionBtn && typeof actionBtn.onPress === 'function') actionBtn.onPress();
      return;
    }
    if (typeof window !== 'undefined' && typeof window.alert === 'function') {
      window.alert(text || ' ');
    }
    const okBtn = list.length ? list[list.length - 1] : null;
    if (okBtn && typeof okBtn.onPress === 'function') okBtn.onPress();
    return;
  }
  Alert.alert(title || '', message || '', buttons);
}
