import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { AppText, FONT_FILES } from './src/AppText';
import { RecordingDetail } from './src/RecordingDetail';
import { formatDuration, formatStartedAt } from './src/format';
import {
  deleteExpiredRecordings,
  deleteRecordings,
  listRecordings,
  type Recording,
} from './src/recordings';
import { showError } from './src/showError';
import { RED, useColors } from './src/theme';
import { useRecorder } from './src/useRecorder';

export default function App() {
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  // 글꼴을 읽지 못하면 기본 글꼴로라도 쓸 수 있게 한다.
  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <RecorderScreen />
    </SafeAreaProvider>
  );
}

function statusText(recorder: ReturnType<typeof useRecorder>): string {
  switch (recorder.phase) {
    case 'recording':
      if (recorder.activity === 'interrupted') return '잠시 멈췄어요. 버튼을 누르면 끝나요';
      return recorder.activity === 'sound' ? '소리를 녹음하고 있어요' : '소리를 기다리고 있어요';
    case 'saving':
      return '저장 중';
    default:
      if (recorder.lastResult === 'silent') return '소리가 없어서 저장하지 않았어요';
      return recorder.lastResult === 'saved' ? '저장했어요' : '버튼을 눌러 녹음하세요';
  }
}

function RecorderScreen() {
  const colors = useColors();
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [selected, setSelected] = useState<Recording | null>(null);
  // 삭제할 녹음을 고르는 중이면 체크한 녹음의 id, 아니면 null
  const [checkedIds, setCheckedIds] = useState<ReadonlySet<string> | null>(null);

  const refresh = useCallback(() => {
    try {
      deleteExpiredRecordings();
      setRecordings(listRecordings());
    } catch (error) {
      showError('녹음 목록을 불러오지 못했어요', '앱을 닫았다가 다시 열어 주세요.', error);
    }
  }, []);
  useEffect(() => {
    refresh();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  const recorder = useRecorder(refresh);
  const busy = recorder.phase !== 'idle';
  const recording = recorder.phase === 'recording';

  const toggleRecording = () => {
    if (recording) {
      void recorder.stop();
    } else {
      void recorder.start();
    }
  };

  const status = statusText(recorder);

  const choosing = checkedIds !== null;
  const targets = recordings.filter((item) => checkedIds?.has(item.id));
  const allChecked = targets.length === recordings.length;

  const toggleChecked = (id: string) => {
    const next = new Set(checkedIds);
    if (!next.delete(id)) next.add(id);
    setCheckedIds(next);
  };

  const confirmDelete = () => {
    Alert.alert(
      `녹음 ${targets.length}개를 삭제할까요?`,
      '소리와 텍스트가 모두 지워지고 되돌릴 수 없어요.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '삭제',
          style: 'destructive',
          onPress: () => {
            try {
              deleteRecordings(targets.map((item) => item.id));
            } catch (error) {
              showError('녹음을 삭제하지 못했어요', '잠시 뒤에 다시 시도해 주세요.', error);
            }
            setCheckedIds(null);
            refresh();
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      <StatusBar style="auto" />
      <View style={styles.header}>
        <AppText
          weight="bold"
          accessibilityRole="header"
          style={[styles.title, { color: colors.text }]}>
          {choosing ? `${targets.length}개 선택` : '일상녹음기'}
        </AppText>
        {choosing && (
          <PillButton
            label={allChecked ? '전체 해제' : '전체 선택'}
            onPress={() => setCheckedIds(new Set(allChecked ? [] : recordings.map((r) => r.id)))}
          />
        )}
        {(choosing || recordings.length > 0) && (
          <PillButton
            label={choosing ? '취소' : '선택'}
            disabled={busy}
            onPress={() => setCheckedIds(choosing ? null : new Set())}
          />
        )}
      </View>

      <AppText style={[styles.notice, { color: colors.muted }]}>
        소리가 날 때만 저장하고, 7일이 지나면 자동으로 지워요
      </AppText>

      <FlatList
        style={styles.list}
        contentContainerStyle={styles.listContent}
        data={recordings}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={
          <AppText style={[styles.empty, { color: colors.muted }]}>아직 녹음이 없어요</AppText>
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole={choosing ? 'checkbox' : 'button'}
            accessibilityState={choosing ? { checked: checkedIds.has(item.id) } : undefined}
            disabled={busy}
            onPress={() => (choosing ? toggleChecked(item.id) : setSelected(item))}
            style={({ pressed }) => [
              styles.row,
              { backgroundColor: colors.card, opacity: busy ? 0.5 : pressed ? 0.7 : 1 },
            ]}>
            {choosing && <CheckMark checked={checkedIds.has(item.id)} />}
            <AppText weight="semibold" style={[styles.rowTitle, { color: colors.text }]}>
              {formatStartedAt(item.startedAt)}
            </AppText>
            <AppText style={[styles.rowMeta, { color: colors.muted }]}>
              {formatDuration(item.durationMs)}
            </AppText>
          </Pressable>
        )}
      />

      {choosing ? (
        <View style={styles.controls}>
          <Pressable
            accessibilityRole="button"
            disabled={targets.length === 0}
            onPress={confirmDelete}
            style={({ pressed }) => [
              styles.deleteButton,
              { opacity: targets.length === 0 ? 0.4 : pressed ? 0.7 : 1 },
            ]}>
            <AppText weight="semibold" style={styles.deleteText}>
              {targets.length > 0 ? `${targets.length}개 삭제` : '삭제할 녹음을 고르세요'}
            </AppText>
          </Pressable>
        </View>
      ) : (
        <View style={styles.controls}>
          <AppText style={[styles.timer, { color: colors.text }]}>
            {formatDuration(recording ? recorder.elapsedMs : 0)}
          </AppText>
          <AppText style={[styles.status, { color: colors.muted }]}>{status}</AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={recording ? '녹음 끝내기' : '녹음 시작'}
            disabled={busy && !recording}
            onPress={toggleRecording}
            style={({ pressed }) => [
              styles.recordButton,
              { borderColor: colors.muted, opacity: pressed || (busy && !recording) ? 0.6 : 1 },
            ]}>
            <View style={recording ? styles.stopIcon : styles.recordIcon} />
          </Pressable>
        </View>
      )}

      <Modal
        visible={selected !== null}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setSelected(null)}>
        {selected && <RecordingDetail recording={selected} onClose={() => setSelected(null)} />}
      </Modal>
    </SafeAreaView>
  );
}

type PillButtonProps = { label: string; disabled?: boolean; onPress: () => void };

function PillButton({ label, disabled = false, onPress }: PillButtonProps) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.pill,
        { backgroundColor: colors.card, opacity: disabled ? 0.5 : pressed ? 0.7 : 1 },
      ]}>
      <AppText weight="semibold" style={[styles.pillText, { color: colors.text }]}>
        {label}
      </AppText>
    </Pressable>
  );
}

function CheckMark({ checked }: { checked: boolean }) {
  const colors = useColors();
  return (
    <View
      style={[
        styles.check,
        checked
          ? { backgroundColor: RED, borderColor: RED }
          : { backgroundColor: 'transparent', borderColor: colors.muted },
      ]}>
      {checked && <View style={styles.checkTick} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  title: { flex: 1, fontSize: 28 },
  pill: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 22 },
  pillText: { fontSize: 16 },
  notice: { fontSize: 14, paddingHorizontal: 20, paddingTop: 4, paddingBottom: 14 },
  list: { flex: 1 },
  listContent: { paddingHorizontal: 20, paddingBottom: 16, gap: 10 },
  empty: { fontSize: 16, textAlign: 'center', marginTop: 80 },
  row: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, padding: 16, gap: 12 },
  rowTitle: { flex: 1, fontSize: 17 },
  rowMeta: { fontSize: 15, fontVariant: ['tabular-nums'] },
  check: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkTick: {
    width: 6,
    height: 11,
    marginTop: -3,
    borderRightWidth: 2.5,
    borderBottomWidth: 2.5,
    borderColor: '#FFFFFF',
    transform: [{ rotate: '45deg' }],
  },
  deleteButton: {
    alignSelf: 'stretch',
    minHeight: 54,
    marginHorizontal: 20,
    borderRadius: 27,
    backgroundColor: RED,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteText: { fontSize: 17, color: '#FFFFFF' },
  controls: { alignItems: 'center', paddingTop: 12, paddingBottom: 20, gap: 8 },
  timer: { fontSize: 44, fontVariant: ['tabular-nums'] },
  status: { fontSize: 15 },
  recordButton: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  recordIcon: { width: 58, height: 58, borderRadius: 29, backgroundColor: RED },
  stopIcon: { width: 30, height: 30, borderRadius: 6, backgroundColor: RED },
});
