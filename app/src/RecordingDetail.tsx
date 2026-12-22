import { useAudioPlaylist, useAudioPlaylistStatus } from 'expo-audio';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from './AppText';
import { formatClock, formatDuration, formatStartedAt } from './format';
import type { Recording } from './recordings';
import { RED, useColors } from './theme';
import { useTranscript } from './useTranscript';

type Props = {
  recording: Recording;
  onClose: () => void;
};

export function RecordingDetail({ recording, onClose }: Props) {
  const colors = useColors();
  const playlist = useAudioPlaylist({
    sources: recording.clips.map((clip) => ({ uri: clip.uri })),
    updateInterval: 250,
  });
  const status = useAudioPlaylistStatus(playlist);
  const [ended, setEnded] = useState(false);

  useEffect(() => {
    if (status.didJustFinish) setEnded(true);
  }, [status.didJustFinish]);

  const togglePlayback = () => {
    if (status.playing) {
      playlist.pause();
      return;
    }
    if (ended) {
      setEnded(false);
      playlist.skipTo(0);
    }
    playlist.play();
  };

  // 조각들을 이어 붙인 하나의 녹음처럼 보이도록 앞선 조각의 길이를 더한다.
  const previousMs = recording.clips
    .slice(0, status.currentIndex)
    .reduce((sum, clip) => sum + clip.durationMs, 0);
  const positionMs = ended
    ? recording.durationMs
    : Math.min(previousMs + status.currentTime * 1000, recording.durationMs);
  const progress = recording.durationMs > 0 ? positionMs / recording.durationMs : 0;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          onPress={onClose}
          style={({ pressed }) => [
            styles.back,
            { backgroundColor: colors.card, opacity: pressed ? 0.7 : 1 },
          ]}>
          <View style={[styles.backArrow, { borderColor: colors.text }]} />
          <AppText weight="semibold" style={[styles.backText, { color: colors.text }]}>
            목록으로
          </AppText>
        </Pressable>
        <AppText weight="bold" accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
          {formatStartedAt(recording.startedAt)}
        </AppText>
      </View>

      <ScrollView style={styles.transcript} contentContainerStyle={styles.transcriptContent}>
        <Transcript recording={recording} />
      </ScrollView>

      <View style={[styles.player, { backgroundColor: colors.card }]}>
        <View style={[styles.track, { backgroundColor: colors.track }]}>
          <View style={[styles.fill, { width: `${progress * 100}%` }]} />
        </View>
        <View style={styles.times}>
          <AppText style={[styles.time, { color: colors.muted }]}>{formatDuration(positionMs)}</AppText>
          <AppText style={[styles.time, { color: colors.muted }]}>
            {formatDuration(recording.durationMs)}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={status.playing ? '일시정지' : '재생'}
          onPress={togglePlayback}
          style={({ pressed }) => [styles.playButton, { opacity: pressed ? 0.7 : 1 }]}>
          {status.playing ? (
            <View style={styles.pauseIcon}>
              <View style={styles.pauseBar} />
              <View style={styles.pauseBar} />
            </View>
          ) : (
            <View style={styles.playIcon} />
          )}
        </Pressable>
      </View>
    </View>
  );
}

function Transcript({ recording }: { recording: Recording }) {
  const colors = useColors();
  const { texts, state, retry } = useTranscript(recording);
  const doneCount = texts.filter((text) => text !== null).length;
  const hasText = texts.some((text) => text);

  return (
    <>
      {recording.clips.map((clip, index) =>
        texts[index] ? (
          <View key={clip.uri} style={styles.paragraph}>
            <AppText style={[styles.time, { color: colors.muted }]}>
              {formatClock(clip.startedAt)}
            </AppText>
            <AppText selectable style={[styles.text, { color: colors.text }]}>
              {texts[index]}
            </AppText>
          </View>
        ) : null
      )}

      {state === 'working' && (
        <AppText style={[styles.placeholder, { color: colors.muted }]}>
          {`텍스트로 바꾸는 중 (${doneCount}/${texts.length})`}
        </AppText>
      )}
      {state === 'done' && !hasText && (
        <AppText style={[styles.placeholder, { color: colors.muted }]}>
          알아들을 수 있는 말이 없었어요
        </AppText>
      )}
      {state === 'failed' && (
        <>
          <AppText style={[styles.placeholder, { color: colors.muted }]}>
            텍스트로 바꾸지 못했어요. PC의 변환 프로그램이 켜져 있고 같은 와이파이인지 확인해
            주세요.
          </AppText>
          <Pressable accessibilityRole="button" hitSlop={12} onPress={retry}>
            <AppText weight="semibold" style={styles.retry}>다시 시도</AppText>
          </Pressable>
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { padding: 20, gap: 18 },
  back: {
    alignSelf: 'flex-start',
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 18,
    paddingRight: 20,
    borderRadius: 24,
  },
  backArrow: {
    width: 11,
    height: 11,
    borderLeftWidth: 2.5,
    borderBottomWidth: 2.5,
    transform: [{ rotate: '45deg' }],
  },
  backText: { fontSize: 17 },
  title: { fontSize: 22 },
  transcript: { flex: 1 },
  transcriptContent: { paddingHorizontal: 20, paddingBottom: 20, gap: 16 },
  paragraph: { gap: 4 },
  text: { fontSize: 17, lineHeight: 26 },
  retry: { fontSize: 16, color: RED },
  placeholder: { fontSize: 16, lineHeight: 24 },
  player: { padding: 20, paddingBottom: 40, alignItems: 'center', gap: 8 },
  track: { alignSelf: 'stretch', height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4, backgroundColor: RED },
  times: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between' },
  time: { fontSize: 14, fontVariant: ['tabular-nums'] },
  playButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: RED,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playIcon: {
    marginLeft: 5,
    borderTopWidth: 12,
    borderBottomWidth: 12,
    borderLeftWidth: 20,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: '#FFFFFF',
  },
  pauseIcon: { flexDirection: 'row', gap: 6 },
  pauseBar: { width: 6, height: 22, borderRadius: 2, backgroundColor: '#FFFFFF' },
});
