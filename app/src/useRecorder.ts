import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  type RecordingOptions,
} from 'expo-audio';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking } from 'react-native';

import { discardClip, saveClip } from './recordings';
import { showError } from './showError';
import { SoundGate } from './soundGate';
import { transcribeAhead } from './transcribe';

type Phase = 'idle' | 'starting' | 'recording' | 'saving';
/** listening: 소리를 기다림, sound: 소리를 저장하는 중, interrupted: 전화 등으로 멈춤 */
type Activity = 'listening' | 'sound' | 'interrupted';

const KEEP_AWAKE_TAG = 'recording';
const CHECK_INTERVAL_MS = 100;

// 말소리를 알아듣기에 충분하면서 용량이 작은 설정. 소리 1시간에 약 14MB.
const RECORDING_OPTIONS: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  sampleRate: 22_050,
  numberOfChannels: 1,
  bitRate: 32_000,
  isMeteringEnabled: true,
};

export function useRecorder(onFinished: () => void) {
  const recorder = useAudioRecorder(RECORDING_OPTIONS);
  const [phase, setPhaseState] = useState<Phase>('idle');
  const [activity, setActivity] = useState<Activity>('listening');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [lastResult, setLastResult] = useState<'saved' | 'silent' | null>(null);

  // 버튼을 연달아 누르거나 앱이 동시에 내려가도 한 번만 처리하도록 ref로도 들고 있는다.
  const phaseRef = useRef<Phase>('idle');
  const gate = useRef(new SoundGate());
  const startedAt = useRef(new Date());
  const clipStartedAt = useRef<Date | null>(null);
  const savedAny = useRef(false);
  const rotation = useRef<Promise<void> | null>(null);

  const setPhase = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhaseState(next);
  }, []);

  const openClip = useCallback(async () => {
    await recorder.prepareToRecordAsync();
    recorder.record();
    gate.current.startClip();
    clipStartedAt.current = new Date();
  }, [recorder]);

  /** 지금 조각을 닫고, 파일을 저장하거나 버리는 함수를 돌려준다. */
  const closeClip = useCallback(async () => {
    const clipStart = clipStartedAt.current;
    if (!clipStart) return async () => {};
    clipStartedAt.current = null;
    const { durationMillis } = recorder.getStatus();
    const keep = gate.current.hasSound;
    await recorder.stop();
    const uri = recorder.uri;
    return async () => {
      if (!uri) {
        if (keep) throw new Error('녹음 파일을 찾을 수 없습니다.');
        return;
      }
      if (!keep) return discardClip(uri);
      const clip = await saveClip(startedAt.current, uri, clipStart, durationMillis);
      savedAny.current = true;
      void transcribeAhead(clip);
    };
  }, [recorder]);

  const stop = useCallback(async () => {
    if (phaseRef.current !== 'recording') return;
    setPhase('saving');
    try {
      await rotation.current;
      const finishClip = await closeClip();
      await finishClip();
    } catch (error) {
      showError('녹음을 저장하지 못했어요', '아이폰의 저장 공간이 부족하지 않은지 확인해 주세요.', error);
    } finally {
      setLastResult(savedAny.current ? 'saved' : 'silent');
      setPhase('idle');
      onFinished();
      await deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
      // 녹음 모드가 켜져 있으면 재생 소리가 작아지므로 되돌린다.
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
    }
  }, [closeClip, onFinished, setPhase]);

  /** 조각을 닫고 곧바로 다음 조각을 시작한다. 파일 정리는 다시 녹음을 켠 뒤에 한다. */
  const rotate = useCallback(async () => {
    let finishClip = async () => {};
    try {
      finishClip = await closeClip();
      if (phaseRef.current === 'recording') await openClip();
    } catch (error) {
      showError('녹음이 중단됐어요', '중단되기 전까지의 녹음은 저장돼요. 다시 시작해 주세요.', error);
      // 이 함수가 끝난 뒤에 실행되어야 stop()이 rotation을 기다리다 멈추지 않는다.
      setTimeout(() => void stop(), 0);
    }
    try {
      await finishClip();
    } catch (error) {
      showError('녹음을 저장하지 못했어요', '아이폰의 저장 공간이 부족하지 않은지 확인해 주세요.', error);
    }
  }, [closeClip, openClip, stop]);

  const check = useCallback(() => {
    if (phaseRef.current !== 'recording') return;
    setElapsedMs(Math.floor((Date.now() - startedAt.current.getTime()) / 1000) * 1000);
    if (rotation.current || !clipStartedAt.current) return;

    const status = recorder.getStatus();
    if (!status.isRecording) {
      setActivity('interrupted');
      return;
    }
    const decision = gate.current.update(status.metering ?? -160, status.durationMillis);
    setActivity(gate.current.hasSound ? 'sound' : 'listening');
    if (decision !== 'continue') {
      rotation.current = rotate().finally(() => {
        rotation.current = null;
      });
    }
  }, [recorder, rotate]);

  useEffect(() => {
    if (phase !== 'recording') return;
    const timer = setInterval(check, CHECK_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [check, phase]);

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
      gate.current = new SoundGate();
      savedAny.current = false;
      startedAt.current = new Date();
      await openClip();
      setElapsedMs(0);
      setActivity('listening');
      setPhase('recording');
      // 화면이 자동으로 잠기면 녹음이 멈추므로 녹음하는 동안 화면을 켜 둔다.
      await activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    } catch (error) {
      setPhase('idle');
      showError(
        '녹음을 시작하지 못했어요',
        '통화 중이거나 다른 앱이 마이크를 쓰고 있지 않은지 확인해 주세요.',
        error
      );
    }
  }, [openClip, setPhase]);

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
    activity,
    elapsedMs,
    /** 마지막 녹음의 결과. 앱을 켠 뒤 녹음한 적이 없으면 null */
    lastResult,
    start,
    stop,
  };
}
