import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { defaultApiBaseUrl } from '../config';
import type { FeedbackControls } from '../hooks/useFeedbackPrefs';
import type { ServerSync } from '../hooks/useServerSync';
import { colors } from '../theme';

interface Props {
  visible: boolean;
  onClose: () => void;
  server: ServerSync;
  feedback: FeedbackControls;
  /** true = แมตช์ยังเดินอยู่ (เกมไม่หยุดระหว่างเปิดหน้านี้) */
  matchRunning: boolean;
}

const fmtTime = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString() : '—');

/** ตั้งค่าเล็ก ๆ: server URL, Guest Login, Sync คำศัพท์, เสียง/สั่น — เปิดจาก ⚙️ ใน StatusStrip */
export function SettingsSheet({ visible, onClose, server, feedback, matchRunning }: Props) {
  const [urlDraft, setUrlDraft] = useState(server.baseUrl);
  const [nameDraft, setNameDraft] = useState(server.nickname);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setUrlDraft(server.baseUrl);
    setNameDraft(server.nickname);
    setFormError(null);
  }, [visible, server.baseUrl, server.nickname]);

  const { auth, vocab } = server;

  const applyUrl = () => setFormError(server.setBaseUrl(urlDraft));
  const login = () => {
    if (nameDraft.trim() !== server.nickname) {
      const err = server.setNickname(nameDraft);
      setFormError(err);
      if (err) return;
    }
    server.signIn().catch(() => {});
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.dismiss} onPress={onClose} accessibilityLabel="ปิด" />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>การเชื่อมต่อ & เสียง</Text>
            <Pressable testID="close-settings" accessibilityRole="button" onPress={onClose} hitSlop={10}>
              <Text style={styles.close}>ปิด</Text>
            </Pressable>
          </View>
          {matchRunning && <Text style={styles.note}>แมตช์ยังเดินเวลาอยู่ระหว่างเปิดหน้านี้</Text>}

          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
            {/* Server */}
            <Text style={styles.section}>Server (apps/server)</Text>
            <View style={styles.inline}>
              <TextInput
                testID="api-url-input"
                value={urlDraft}
                onChangeText={setUrlDraft}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                placeholder={defaultApiBaseUrl()}
                placeholderTextColor={colors.disabled}
                style={[styles.input, styles.flex]}
                onSubmitEditing={applyUrl}
              />
              <SmallButton label="ใช้" onPress={applyUrl} />
            </View>
            <Pressable onPress={server.resetBaseUrl} hitSlop={6}>
              <Text style={styles.link}>คืนค่าเริ่มต้น ({defaultApiBaseUrl()})</Text>
            </Pressable>

            {/* Guest */}
            <Text style={styles.section}>Guest Login</Text>
            <View style={styles.inline}>
              <TextInput
                testID="nickname-input"
                value={nameDraft}
                onChangeText={setNameDraft}
                maxLength={24}
                placeholder="ชื่อเล่น"
                placeholderTextColor={colors.disabled}
                style={[styles.input, styles.flex]}
              />
              <SmallButton testID="guest-login" label={auth.pending ? '…' : 'Login'} onPress={login} disabled={auth.pending} />
            </View>
            <Text style={styles.status}>
              {auth.session ? `✅ ${auth.session.user.nickname} · id ${auth.session.user.id.slice(0, 10)}…` : '⚪ ยังไม่ได้ login'}
              {auth.error ? `\n⚠️ ${auth.error}` : ''}
            </Text>

            {/* Vocab */}
            <Text style={styles.section}>คลังคำศัพท์</Text>
            <View style={styles.inline}>
              <Text style={[styles.status, styles.flex]}>
                {vocab.origin === 'bundled' ? '📦 Bundled (ในแอป)' : vocab.origin === 'live' ? '🟢 Server (live)' : '🟡 Server (cached)'}
                {` · ${vocab.items.length} คำ`}
                {vocab.origin !== 'bundled' ? `\nversion ${vocab.version} · โหลดเมื่อ ${fmtTime(vocab.fetchedAt)}` : ''}
                {vocab.error ? `\n⚠️ ${vocab.error}` : ''}
              </Text>
              <SmallButton
                testID="sync-vocab"
                label={server.vocabPending ? '…' : 'Sync'}
                onPress={() => server.syncVocab().catch(() => {})}
                disabled={server.vocabPending}
              />
            </View>
            <Text style={styles.hint}>คลังคำใหม่จะใช้ตั้งแต่แมตช์ถัดไป</Text>

            {/* Feedback */}
            <Text style={styles.section}>เสียง & การสั่น</Text>
            <Row label={`เสียง SFX${feedback.soundAvailable ? '' : ' (ไม่มี native module)'}`}>
              <Switch testID="sound-switch" value={feedback.prefs.soundOn} onValueChange={(v) => feedback.setPrefs({ soundOn: v })} />
            </Row>
            <Row label={`สั่น (Haptics)${feedback.hapticsAvailable ? '' : ' (ไม่มี native module)'}`}>
              <Switch
                testID="haptics-switch"
                value={feedback.prefs.hapticsOn}
                onValueChange={(v) => feedback.setPrefs({ hapticsOn: v })}
              />
            </Row>

            {formError && <Text style={styles.error}>⚠️ {formError}</Text>}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function SmallButton({ label, onPress, disabled, testID }: { label: string; onPress: () => void; disabled?: boolean; testID?: string }) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.btn, (pressed || disabled) && styles.btnDim]}
    >
      <Text style={styles.btnText}>{label}</Text>
    </Pressable>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.status, styles.flex]}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(5,6,15,0.6)' },
  dismiss: { flex: 1 },
  sheet: {
    maxHeight: '85%',
    backgroundColor: colors.panel,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 28,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: colors.text, fontSize: 18, fontWeight: '900' },
  close: { color: colors.p1, fontSize: 15, fontWeight: '700' },
  note: { color: colors.hpMid, fontSize: 12, marginTop: 4 },
  body: { paddingTop: 4, paddingBottom: 12 },
  section: { color: colors.textDim, fontSize: 12, fontWeight: '800', marginTop: 16, marginBottom: 6, letterSpacing: 0.5 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  input: {
    color: colors.text,
    backgroundColor: colors.bg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
  },
  link: { color: colors.p1, fontSize: 12, marginTop: 6 },
  status: { color: colors.text, fontSize: 13, lineHeight: 19 },
  hint: { color: colors.textDim, fontSize: 11, marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
  btn: { backgroundColor: colors.p1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 9, minWidth: 64, alignItems: 'center' },
  btnDim: { opacity: 0.6 },
  btnText: { color: colors.bg, fontWeight: '900' },
  error: { color: colors.incorrect, fontSize: 13, marginTop: 12 },
});
