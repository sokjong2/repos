import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { formatDuration, formatStartedAt } from './src/format';
import { listRecordings, type Recording } from './src/recordings';
import { useRecorder } from './src/useRecorder';

const light = { background: '#F6F5F2', card: '#FFFFFF', text: '#1D1C1A', muted: '#6B6862' };
const dark = { background: '#141312', card: '#22201E', text: '#F3F1EC', muted: '#A09B93' };
const RED = '#D93A2B';

export default function App() {
  return (
    <SafeAreaProvider>
      <RecorderScreen />
    </SafeAreaProvider>
  );
}

function RecorderScreen() {
  const colors = useColorScheme() === 'dark' ? dark : light;
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [selectedUri, setSelectedUri] = useState<string | null>(null);

  const refresh = useCallback(() => {
    try {
      setRecordings(listRecordings());
    } catch (error) {
      Alert.alert('녹음 목록을 불러오지 못했어요', String(error));
    }
  }, []);
  useEffect(refresh, [refresh]);

  const recorder = useRecorder(refresh);
  const player = useAudioPlayer(null, { updateInterval: 250 });
  const playback = useAudioPlayerStatus(player);
  const busy = recorder.phase !== 'idle';
  const recording = recorder.phase === 'recording';

  const toggleRecording = () => {
    if (recording) {
      void recorder.stop();
    } else {
      player.pause();
      void recorder.start();
    }
  };

  const togglePlayback = async (item: Recording) => {
    if (item.uri !== selectedUri) {
      setSelectedUri(item.uri);
      player.replace({ uri: item.uri });
      player.play();
    } else if (playback.playing) {
      player.pause();
    } else {
      // 끝까지 들은 녹음은 처음부터 다시 재생한다.
      if (playback.duration > 0 && playback.currentTime >= playback.duration - 0.1) {
        await player.seekTo(0);
      }
      player.play();
    }
  };

  const status = recorder.interrupted
    ? '잠시 멈췄어요. 버튼을 누르면 저장돼요'
    : recording
      ? '녹음 중'
      : recorder.phase === 'saving'
        ? '저장 중'
        : '버튼을 눌러 녹음하세요';

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      <StatusBar style="auto" />
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
        일상녹음기
      </Text>

      <FlatList
        style={styles.list}
        contentContainerStyle={styles.listContent}
        data={recordings}
        keyExtractor={(item) => item.uri}
        ListEmptyComponent={
          <Text style={[styles.empty, { color: colors.muted }]}>아직 녹음이 없어요</Text>
        }
        renderItem={({ item }) => {
          const selected = item.uri === selectedUri;
          const playing = selected && playback.playing;
          const length = formatDuration(item.durationMs);
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${formatStartedAt(item.startedAt)} 녹음 ${playing ? '일시정지' : '재생'}`}
              disabled={busy}
              onPress={() => void togglePlayback(item)}
              style={({ pressed }) => [
                styles.row,
                { backgroundColor: colors.card, opacity: busy ? 0.5 : pressed ? 0.7 : 1 },
              ]}>
              <View style={styles.rowText}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>
                  {formatStartedAt(item.startedAt)}
                </Text>
                <Text style={[styles.rowMeta, { color: colors.muted }]}>
                  {selected ? `${formatDuration(playback.currentTime * 1000)} / ${length}` : length}
                </Text>
              </View>
              <Text style={[styles.rowAction, { color: playing ? RED : colors.text }]}>
                {playing ? '일시정지' : '재생'}
              </Text>
            </Pressable>
          );
        }}
      />

      <View style={styles.controls}>
        <Text style={[styles.timer, { color: colors.text }]}>
          {formatDuration(recording ? recorder.durationMs : 0)}
        </Text>
        <Text style={[styles.status, { color: colors.muted }]}>{status}</Text>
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  title: { fontSize: 28, fontWeight: '700', paddingHorizontal: 20, paddingVertical: 12 },
  list: { flex: 1 },
  listContent: { paddingHorizontal: 20, paddingBottom: 16, gap: 10 },
  empty: { fontSize: 16, textAlign: 'center', marginTop: 80 },
  row: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, padding: 16, gap: 12 },
  rowText: { flex: 1, gap: 4 },
  rowTitle: { fontSize: 17, fontWeight: '600' },
  rowMeta: { fontSize: 15, fontVariant: ['tabular-nums'] },
  rowAction: { fontSize: 16, fontWeight: '600' },
  controls: { alignItems: 'center', paddingTop: 12, paddingBottom: 20, gap: 8 },
  timer: { fontSize: 44, fontWeight: '300', fontVariant: ['tabular-nums'] },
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
