import React, { useEffect, useState, useRef } from 'react';
import { showAlert } from '../alert';
import { View, Text, FlatList, TextInput, TouchableOpacity, StyleSheet, Image, ActivityIndicator, Alert, Platform, KeyboardAvoidingView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { api, apiForm, fileUrl } from '../api';
import { useAuth } from '../auth';
import { useLang } from '../i18n';
import { colors } from '../theme';
import ScreenHeader from '../components/ScreenHeader';
import { Reveal, PressScale } from '../components/Anim';

export default function ChatScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const { chatId, title } = route.params;
  const { user } = useAuth();
  const { t } = useLang();
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const timer = useRef(null);
  const listRef = useRef(null);

  async function load() {
    try {
      const msgs = await api('/chat/' + chatId + '/messages');
      setMessages(msgs);
    } catch (e) { /* ignore polling errors */ }
    finally { setLoading(false); }
  }

  useEffect(() => {
    load();
    timer.current = setInterval(load, 5000);
    return () => clearInterval(timer.current);
  }, [chatId]);

  async function sendText() {
    if (!text.trim()) return;
    const t0 = text.trim();
    setText('');
    try {
      await api('/chat/' + chatId + '/messages', { method: 'POST', body: JSON.stringify({ content: t0 }) });
      load();
    } catch (e) { showAlert('Error', e.message); setText(t0); }
  }

  async function sendPhoto() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { showAlert('Permission needed'); return; }
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (res.canceled) return;
    const asset = res.assets[0];
    const form = new FormData();
    if (Platform.OS === 'web' && asset.file) {
      // Web: ImagePicker gives a File object.
      form.append('photo', asset.file, asset.file.name || asset.fileName || 'photo.jpg');
    } else {
      form.append('photo', {
        uri: String(asset.uri),
        name: String(asset.fileName || 'photo.jpg'),
        type: String(asset.mimeType || 'image/jpeg'),
      });
    }
    form.append('caption', text.trim());
    try {
      await apiForm('/chat/' + chatId + '/photo', form);
      setText('');
      load();
    } catch (e) { showAlert('Error', e.message); }
  }

  if (loading) {
    return (
      <View style={styles.container}>
        <ScreenHeader navigation={navigation} title={title || t('chat')} subtitle={t('numberHiddenShort')} />
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.orange} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScreenHeader
        navigation={navigation}
        title={title || t('chat')}
        subtitle={t('numberHiddenShort')}
      />
      <FlatList
        ref={listRef}
        contentContainerStyle={{ padding: 14, paddingBottom: 8, flexGrow: 1 }}
        data={messages}
        keyExtractor={m => m.id}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
        renderItem={({ item: m, index }) => {
          const mine = m.sender?.id === user?.id;
          return (
            <Reveal delay={Math.min(index, 4) * 30} duration={300} from={mine ? 'left' : 'right'}>
            <View style={[styles.msg, mine ? styles.mine : styles.theirs]}>
              {!mine ? <Text style={styles.sender}>{m.sender?.name || (m.sender?.role === 'OWNER' ? t('provider') : t('customer'))}</Text> : null}
              {m.type === 'PHOTO' && m.media && (
                <Image source={{ uri: fileUrl(m.media.url) }} style={styles.photo} resizeMode="cover" />
              )}
              {m.content ? <Text style={[styles.msgText, mine && { color: '#4A2C10' }]}>{m.content}</Text> : null}
              <Text style={styles.time}>{new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
            </View>
            </Reveal>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <View style={styles.emptyIco}><Ionicons name="chatbubbles-outline" size={30} color={colors.orange} /></View>
            <Text style={styles.emptyText}>{t('noChats')}</Text>
          </View>
        }
      />
      <Reveal from="down" duration={360} style={[styles.inputBar, Platform.OS !== 'web' && { paddingBottom: Math.max(insets.bottom + 8, 12) }]}>
        <PressScale style={styles.photoBtn} onPress={sendPhoto} activeScale={0.9}>
          <Ionicons name="camera" size={21} color={colors.orange} />
        </PressScale>
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={setText}
          placeholder={t('typeMessage')}
          placeholderTextColor="#8B978E"
          onSubmitEditing={sendText}
        />
        <PressScale style={styles.sendBtn} onPress={sendText} activeScale={0.9}>
          <Ionicons name="send" size={18} color="#fff" />
        </PressScale>
      </Reveal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.cream },
  msg: { paddingHorizontal: 11, paddingVertical: 8, borderRadius: 15, marginBottom: 8, maxWidth: '82%' },
  mine: { alignSelf: 'flex-end', backgroundColor: '#FFE7CC', borderBottomRightRadius: 4 },
  theirs: { alignSelf: 'flex-start', backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line, borderBottomLeftRadius: 4 },
  sender: { fontSize: 10, fontWeight: '900', color: colors.greenDeep, marginBottom: 2 },
  msgText: { fontSize: 13.5, color: colors.ink, lineHeight: 19 },
  time: { fontSize: 9, color: '#8B978E', marginTop: 3, alignSelf: 'flex-end' },
  photo: { width: 190, height: 190, borderRadius: 12, marginBottom: 5 },
  inputBar: {
    flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10,
    backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: colors.line,
  },
  photoBtn: {
    width: 42, height: 42, borderRadius: 21, backgroundColor: colors.orangeSoft,
    alignItems: 'center', justifyContent: 'center',
  },
  input: {
    flex: 1, borderWidth: 1.4, borderColor: colors.line, borderRadius: 21, paddingHorizontal: 14,
    height: 42, backgroundColor: colors.cream, color: colors.ink, fontSize: 13.5,
  },
  sendBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  emptyIco: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.orangeSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  emptyText: { fontSize: 13, fontWeight: '700', color: colors.muted },
});
