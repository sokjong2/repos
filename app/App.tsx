import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { AppState, FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { AppText, FONT_FILES } from './src/AppText';
import { RecordingDetail } from './src/RecordingDetail';
import { formatDuration, formatStartedAt } from './src/format';
import { deleteExpiredRecordings, listRecordings, type Recording } from './src/recordings';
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

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      <StatusBar style="auto" />
      <AppText weight="bold" accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
        일상녹음기
      </AppText>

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
            accessibilityRole="button"
            disabled={busy}
            onPress={() => setSelected(item)}
            style={({ pressed }) => [
              styles.row,
              { backgroundColor: colors.card, opacity: busy ? 0.5 : pressed ? 0.7 : 1 },
            ]}>
            <AppText weight="semibold" style={[styles.rowTitle, { color: colors.text }]}>
              {formatStartedAt(item.startedAt)}
            </AppText>
            <AppText style={[styles.rowMeta, { color: colors.muted }]}>
              {formatDuration(item.durationMs)}
            </AppText>
          </Pressable>
        )}
      />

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

const styles = StyleSheet.create({
  screen: { flex: 1 },
  title: { fontSize: 28, paddingHorizontal: 20, paddingTop: 12 },
  notice: { fontSize: 14, paddingHorizontal: 20, paddingTop: 4, paddingBottom: 14 },
  list: { flex: 1 },
  listContent: { paddingHorizontal: 20, paddingBottom: 16, gap: 10 },
  empty: { fontSize: 16, textAlign: 'center', marginTop: 80 },
  row: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, padding: 16, gap: 12 },
  rowTitle: { flex: 1, fontSize: 17 },
  rowMeta: { fontSize: 15, fontVariant: ['tabular-nums'] },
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
