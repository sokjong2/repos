import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking } from 'react-native';

import { saveRecording } from './recordings';

type Phase = 'idle' | 'starting' | 'recording' | 'saving';

const KEEP_AWAKE_TAG = 'recording';

export function useRecorder(onSaved: () => void) {
  // 저장 공간이 부족해도 iOS가 지우지 않도록 캐시가 아닌 문서 폴더에 녹음한다.
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, directory: 'document' });
  const state = useAudioRecorderState(recorder, 250);
  const [phase, setPhaseState] = useState<Phase>('idle');
  const phaseRef = useRef<Phase>('idle');
  const startedAt = useRef(new Date());

  // 버튼을 연달아 누르거나 앱이 동시에 내려가도 한 번만 처리하도록 ref로도 들고 있는다.
  const setPhase = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhaseState(next);
  }, []);

  const start = useCallback(async () => {
    if (phaseRef.current !== 'idle') return;
    setPhase('starting');
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setPhase('idle');
        Alert.alert('마이크 권한이 필요해요', '설정에서 마이크 사용을 허용해 주세요.', [
          { text: '닫기', style: 'cancel' },
          { text: '설정 열기', onPress: () => void Linking.openSettings() },
        ]);
        return;
      }
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
        interruptionMode: 'doNotMix',
      });
      await recorder.prepareToRecordAsync();
      recorder.record();
      startedAt.current = new Date();
      setPhase('recording');
      // 화면이 자동으로 잠기면 녹음이 멈추므로 녹음하는 동안 화면을 켜 둔다.
      await activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    } catch (error) {
      setPhase('idle');
      Alert.alert('녹음을 시작하지 못했어요', String(error));
    }
  }, [recorder, setPhase]);

  const stop = useCallback(async () => {
    if (phaseRef.current !== 'recording') return;
    setPhase('saving');
    try {
      const { durationMillis } = recorder.getStatus();
      await recorder.stop();
      if (!recorder.uri) throw new Error('녹음 파일을 찾을 수 없습니다.');
      await saveRecording(recorder.uri, startedAt.current, durationMillis);
      onSaved();
    } catch (error) {
      Alert.alert('녹음을 저장하지 못했어요', String(error));
    } finally {
      setPhase('idle');
      await deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
      // 녹음 모드가 켜져 있으면 재생 소리가 작아지므로 되돌린다.
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
    }
  }, [onSaved, recorder, setPhase]);

  // Expo Go에서는 백그라운드 녹음이 안 된다. 앱이 내려간 채 종료되면
  // 파일이 깨지므로, 화면을 벗어나는 순간 그때까지의 녹음을 저장한다.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'background') void stop();
    });
    return () => subscription.remove();
  }, [stop]);

  return {
    phase,
    durationMs: state.durationMillis,
    /** 전화 등으로 시스템이 녹음을 잠시 멈춘 상태 */
    interrupted: phase === 'recording' && !state.isRecording && state.durationMillis > 0,
    start,
    stop,
  };
}
