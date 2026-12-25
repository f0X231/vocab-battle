import React, { useCallback, useEffect, type ReactNode } from 'react';
import { ActivityIndicator, Alert, BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BLOCK_WINDOW_MS } from '@vocab-battle/game-core';
import { ActionButton } from '../components/ActionButton';
import { BattleField } from '../components/BattleField';
import { CountdownOverlay } from '../components/CountdownOverlay';
import { FighterAvatar } from '../components/fighter';
import { ResultCard } from '../components/ResultCard';
import { noopFeedbackSink, useBattleFeedback, type FeedbackSink } from '../hooks/useBattleFeedback';
import { usePvpBattle } from '../hooks/usePvpBattle';
import type { ServerSync } from '../hooks/useServerSync';
import { getCharacterById, type CharacterId } from '../services/characters';
import type { CreatePvpSocket } from '../services/pvp';
import { ME, OPPONENT, isInMatch, type PvpBattleState, type PvpNotice } from '../store/pvpBattle';
import { colors } from '../theme';

export const NOTICE_TH: Record<PvpNotice, string> = {
  INVALID_PAYLOAD: 'ข้อมูลที่ส่งไม่ถูกต้อง — ลองเลือกตัวละครใหม่',
  ALREADY_IN_MATCH: 'คุณมีแมตช์ที่ยังไม่จบอยู่ — ลองใหม่อีกครั้ง',
  NOT_IN_MATCH: 'แมตช์นี้จบไปแล้ว',
  VOCAB_UNAVAILABLE: 'server ยังไม่มีคลังคำศัพท์ ลองใหม่ภายหลัง',
  INTERNAL_ERROR: 'server มีปัญหา ลองใหม่อีกครั้ง',
  READY_TIMEOUT: 'มีผู้เล่นไม่กดพร้อมทันเวลา — แมตช์ถูกยกเลิก',
  PLAYER_LEFT: 'มีผู้เล่นออกก่อนเริ่ม — แมตช์ถูกยกเลิก',
  UNAUTHORIZED: 'เซสชันใช้ไม่ได้แล้ว — กดเชื่อมต่อใหม่',
  SESSION_REPLACED: 'บัญชีนี้ถูกเปิดเล่นจากที่อื่น',
  MATCH_GONE: 'แมตช์จบไปแล้วระหว่างที่คุณหลุดการเชื่อมต่อ',
  LEFT_OFFLINE: 'ออกจากแมตช์แล้ว — นับเป็นแพ้',
};

const seconds = (ms: number) => Math.max(0, Math.ceil(ms / 1000));

interface Props {
  server: Pick<ServerSync, 'baseUrl' | 'auth' | 'signIn'>;
  /** token ปัจจุบันจาก storage */
  getToken: () => string | null;
  characterId: CharacterId;
  onChangeCharacter: () => void;
  feedbackSink?: FeedbackSink;
  /** แถบบน (สถานะ + เลือกโหมด) — ไม่แสดงระหว่างแมตช์ */
  renderHeader: () => ReactNode;
  /** เข้าแมตช์แล้ว: ปิดหน้าต่างที่เปิดค้าง */
  onEnterMatch?: () => void;
  /** ปุ่มกลับไปหน้า Setup / Lobby */
  onBackToSetup?: () => void;
  /** ปุ่มออกจากเกมบนหน้าผลแพ้ชนะ (แสดงเฉพาะ Android) */
  onExitApp?: () => void;
  createSocket?: CreatePvpSocket;
}

/** Online PvP 1v1 — แสดงตามข้อความของ server และส่งได้แค่ choiceIndex */
export function PvpScreen({
  server,
  getToken,
  characterId,
  onChangeCharacter,
  feedbackSink = noopFeedbackSink,
  renderHeader,
  onEnterMatch,
  onBackToSetup,
  onExitApp,
  createSocket,
}: Props) {
  const insets = useSafeAreaInsets();
  const { state, session, findMatch, serverNowMs } = usePvpBattle({
    baseUrl: server.baseUrl,
    signedIn: server.auth.session !== null,
    getToken,
    refreshToken: server.signIn,
    characterId,
    createSocket,
  });
  const feedback = useBattleFeedback(state.log, state.logKey, ME, feedbackSink);

  const inMatch = isInMatch(state);
  useEffect(() => {
    if (inMatch) onEnterMatch?.();
  }, [inMatch, onEnterMatch]);

  const inBattle = state.stage === 'BATTLE';
  const confirmLeave = useCallback(() => {
    if (!inBattle) {
      session?.leaveMatch(); // ยังไม่เริ่ม = ยกเลิก ไม่มีใครแพ้
      return;
    }
    Alert.alert('ออกจากแมตช์?', 'ออกตอนนี้จะนับเป็นแพ้ทันที', [
      { text: 'เล่นต่อ', style: 'cancel' },
      { text: 'ออก (แพ้)', style: 'destructive', onPress: () => session?.leaveMatch() },
    ]);
  }, [inBattle, session]);

  useEffect(() => {
    if (!inMatch) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      confirmLeave();
      return true;
    });
    return () => sub.remove();
  }, [inMatch, confirmLeave]);

  let body: ReactNode;
  if (state.stage === 'READY') {
    body = <ReadyRoom state={state} serverNowMs={serverNowMs} onReady={() => session?.ready()} />;
  } else if (state.room && (inBattle || state.stage === 'ENDED')) {
    body = <Battle state={state} serverNowMs={serverNowMs} feedback={feedback} onPick={(i) => session?.answer(i)} />;
  } else {
    body = (
      <Lobby
        state={state}
        server={server}
        characterId={characterId}
        onChangeCharacter={onChangeCharacter}
        onFind={findMatch}
        onCancel={() => session?.cancelQueue()}
        onReconnect={() => session?.connect()}
      />
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]}>
      {inMatch ? (
        <MatchBar state={state} serverNowMs={serverNowMs} onLeave={confirmLeave} />
      ) : (
        <>
          {renderHeader()}
          {onBackToSetup ? (
            <Pressable testID="pvp-back-setup" accessibilityRole="button" onPress={onBackToSetup} hitSlop={8}>
              <Text style={styles.backText}>← หน้าหลัก</Text>
            </Pressable>
          ) : null}
        </>
      )}
      {body}
      {state.stage === 'ENDED' && state.result && state.room && (
        <ResultCard
          result={state.result}
          viewer={ME}
          columns={[ME, OPPONENT].map((side) => ({
            side,
            stats: state.room![side],
            character: getCharacterById(state.room![side].characterId),
            label: state.room![side].nickname,
          }))}
          onExitApp={onExitApp}
        >
          <ActionButton testID="pvp-again" label="หาคู่ใหม่" onPress={findMatch} />
          <ActionButton testID="pvp-lobby" label="กลับ" variant="secondary" onPress={() => session?.backToLobby()} />
        </ResultCard>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------

interface LobbyProps {
  state: PvpBattleState;
  server: Props['server'];
  characterId: CharacterId;
  onChangeCharacter: () => void;
  onFind: () => void;
  onCancel: () => void;
  onReconnect: () => void;
}

function Lobby({ state, server, characterId, onChangeCharacter, onFind, onCancel, onReconnect }: LobbyProps) {
  const character = getCharacterById(characterId);
  const { auth } = server;
  const signedIn = auth.session !== null;
  const queued = state.stage === 'QUEUED';

  let status: string;
  if (!signedIn) status = auth.pending ? 'กำลัง login…' : `ต้องเชื่อมต่อ server ก่อน${auth.error ? ` — ${auth.error}` : ''}`;
  else if (state.connection === 'stopped') status = 'ไม่ได้เชื่อมต่อ';
  else if (state.connection === 'retrying') status = 'ต่อ server ไม่ได้ กำลังลองใหม่…';
  else if (state.connection === 'connecting') status = 'กำลังเชื่อมต่อ…';
  else status = queued ? 'กำลังหาคู่ต่อสู้…' : 'พร้อมหาคู่';

  return (
    <View style={styles.center}>
      <Pressable
        testID="pvp-character"
        accessibilityRole="button"
        accessibilityLabel={`เปลี่ยนตัวละคร (ตอนนี้: ${character.nameTh})`}
        onPress={onChangeCharacter}
        style={styles.lobbyFighter}
      >
        <FighterAvatar side={ME} animState="idle" size={200} characterId={character.id} />
        <Text style={styles.fighterName}>{character.nameTh}</Text>
        <Text style={styles.dim}>แตะเพื่อเปลี่ยนตัวละคร</Text>
      </Pressable>

      {state.notice && (
        <Text testID="pvp-notice" style={styles.notice}>
          {NOTICE_TH[state.notice]}
        </Text>
      )}
      <View style={styles.statusRow}>
        {(queued || auth.pending) && <ActivityIndicator color={colors.p1} />}
        <Text testID="pvp-status" style={styles.status}>
          {status}
        </Text>
      </View>
      <Text style={styles.dim}>{server.baseUrl}</Text>

      {!signedIn ? (
        <ActionButton
          testID="pvp-login"
          label="เชื่อมต่อ server"
          disabled={auth.pending}
          onPress={() => {
            server.signIn().catch(() => {});
          }}
        />
      ) : queued ? (
        <ActionButton testID="pvp-cancel" label="ยกเลิก" variant="secondary" onPress={onCancel} />
      ) : state.connection === 'stopped' ? (
        <ActionButton testID="pvp-reconnect" label="เชื่อมต่อใหม่" onPress={onReconnect} />
      ) : (
        <ActionButton testID="pvp-find" label="หาคู่" disabled={state.connection !== 'online'} onPress={onFind} />
      )}
    </View>
  );
}

function ReadyRoom({ state, serverNowMs, onReady }: { state: PvpBattleState; serverNowMs: number; onReady: () => void }) {
  const { room } = state;
  if (!room) return null;
  return (
    <View style={styles.center}>
      <Text style={styles.heading}>เจอคู่แล้ว!</Text>
      <View style={styles.versus}>
        {([ME, OPPONENT] as const).map((side) => (
          <View key={side} style={styles.versusSide}>
            <FighterAvatar side={side} animState="idle" size={150} characterId={getCharacterById(room[side].characterId).id} />
            <Text style={styles.fighterName} numberOfLines={1}>
              {room[side].nickname}
            </Text>
            <Text style={styles.dim}>{getCharacterById(room[side].characterId).nameTh}</Text>
          </View>
        ))}
      </View>
      <Text testID="ready-countdown" style={styles.countdown}>
        {seconds(state.readyDeadlineMs - serverNowMs)}
      </Text>
      <ActionButton
        testID="pvp-ready"
        label={state.readySent ? 'รอคู่ต่อสู้…' : 'พร้อม!'}
        disabled={state.readySent}
        onPress={onReady}
      />
    </View>
  );
}

interface BattleProps {
  state: PvpBattleState;
  serverNowMs: number;
  feedback: ReturnType<typeof useBattleFeedback>;
  onPick: (choiceIndex: number) => void;
}

function Battle({ state, serverNowMs: now, feedback, onPick }: BattleProps) {
  const { room, question } = state;
  if (!room) return null;
  const me = room[ME];
  const startsIn = (room.startsAtMs ?? 0) - now;
  // แสดงนับถอยหลังเฉพาะ phase === COUNTDOWN เท่านั้น เพื่อให้ match:resume ใน PLAYING ข้าม countdown ทันที
  const counting = state.stage === 'BATTLE' && room.phase === 'COUNTDOWN' && startsIn > 0;
  const attacking = room.pendingHit?.attacker === ME;
  const answer = question?.answer ?? null;
  const correctIndex = answer?.correctIndex ?? null;
  const wrong = answer !== null && correctIndex !== null && correctIndex !== answer.choiceIndex;

  let hint = 'เลือกความหมายภาษาไทย';
  if (counting) hint = 'เตรียมตัว…';
  else if (!question) hint = 'รอคำถามข้อต่อไป…';
  else if (wrong) {
    const locked = Math.max(0, me.lockoutUntil - now) / 1000;
    hint = `ผิด! ล็อก ${locked.toFixed(1)}s — คำตอบคือ “${question.question.choices[correctIndex!]}”`;
  } else if (attacking) hint = 'ตอบถูก! กำลังโจมตี…';
  else if (answer) hint = 'ส่งคำตอบแล้ว…';

  const fighter = (side: typeof ME | typeof OPPONENT) => {
    const character = getCharacterById(room[side].characterId);
    return { name: room[side].nickname, tag: character.nameTh, state: room[side], character };
  };

  return (
    <View style={styles.fieldWrap}>
      <BattleField
        fighters={{ p1: fighter(ME), p2: fighter(OPPONENT) }}
        now={now}
        remainingMs={(room.endsAtMs ?? now) - Math.max(now, room.startsAtMs ?? now)}
        // server ส่งแค่เวลาที่ hit จะลง — จุดเริ่มใช้วาดความยาวแถบเท่านั้น
        pendingHit={room.pendingHit && { ...room.pendingHit, startedAtMs: room.pendingHit.resolvesAtMs - BLOCK_WINDOW_MS }}
        result={state.result}
        feedback={feedback}
        question={question && { ...question.question, id: question.question.questionId }}
        hint={hint}
        canAnswer={state.stage === 'BATTLE' && state.connection === 'online' && !counting && question !== null && answer === null}
        onPick={onPick}
        reveal={answer && correctIndex !== null ? { correctIndex, pickedIndex: answer.choiceIndex } : null}
      />
      {counting && <CountdownOverlay labelTestID="start-countdown" label={String(seconds(startsIn))} sublabel="PvP 1v1" />}
    </View>
  );
}

function MatchBar({ state, serverNowMs, onLeave }: { state: PvpBattleState; serverNowMs: number; onLeave: () => void }) {
  const grace = state.opponentGraceEndsAtMs;
  const text =
    state.connection !== 'online'
      ? 'การเชื่อมต่อหลุด กำลังกลับเข้าห้อง…'
      : grace !== null
        ? `คู่ต่อสู้หลุด — รออีก ${seconds(grace - serverNowMs)}s`
        : 'PvP 1v1';
  return (
    <View style={styles.matchBar}>
      <Text testID="pvp-banner" style={[styles.banner, text !== 'PvP 1v1' && styles.bannerWarn]} numberOfLines={1}>
        {text}
      </Text>
      <Pressable testID="pvp-leave" accessibilityRole="button" onPress={onLeave} hitSlop={10}>
        <Text style={styles.leave}>ออก</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  lobbyFighter: { alignItems: 'center', marginBottom: 20 },
  fighterName: { color: colors.text, fontSize: 18, fontWeight: '900', marginTop: 6 },
  dim: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  notice: { color: colors.hpMid, fontSize: 14, fontWeight: '700', textAlign: 'center', marginBottom: 10 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  status: { color: colors.text, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  heading: { color: colors.text, fontSize: 28, fontWeight: '900', marginBottom: 12 },
  versus: { flexDirection: 'row', alignSelf: 'stretch' },
  versusSide: { flex: 1, alignItems: 'center' },
  countdown: { color: colors.hpMid, fontSize: 44, fontWeight: '900', marginVertical: 12, fontVariant: ['tabular-nums'] },
  matchBar: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8, minHeight: 28 },
  banner: { flex: 1, color: colors.textDim, fontSize: 13, fontWeight: '800' },
  bannerWarn: { color: colors.hpMid },
  leave: { color: colors.incorrect, fontSize: 14, fontWeight: '800' },
  backText: { color: colors.textDim, fontSize: 13, fontWeight: '700', marginBottom: 4 },
  fieldWrap: { flex: 1 },
});
