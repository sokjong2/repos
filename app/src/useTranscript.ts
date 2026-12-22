import { useCallback, useEffect, useState } from 'react';

import { readTranscript, saveTranscript, type Recording } from './recordings';
import { transcribe } from './transcribe';

type State = 'working' | 'done' | 'failed';

/** 녹음을 열면 조각을 차례로 텍스트로 바꾼다. 이미 바꾼 조각은 저장해 둔 것을 쓴다. */
export function useTranscript({ clips }: Recording) {
  // texts[i]는 clips[i]의 텍스트. 아직 바꾸지 않은 조각은 null이다.
  const [texts, setTexts] = useState<(string | null)[]>(() => clips.map(() => null));
  const [state, setState] = useState<State>('working');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    const run = async () => {
      const next = await Promise.all(clips.map((clip) => readTranscript(clip)));
      if (signal.aborted) return;
      setTexts([...next]);
      for (const [index, clip] of clips.entries()) {
        if (next[index] !== null) continue;
        const text = await transcribe(clip.uri, signal);
        await saveTranscript(clip, text);
        if (signal.aborted) return;
        next[index] = text;
        setTexts([...next]);
      }
      setState('done');
    };

    setState('working');
    run().catch((error) => {
      if (signal.aborted) return;
      console.warn('텍스트 변환 실패', error);
      setState('failed');
    });
    return () => controller.abort();
  }, [attempt, clips]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  return { texts, state, retry };
}
