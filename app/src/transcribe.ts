import Constants from 'expo-constants';
import { File } from 'expo-file-system';

import { saveTranscript, type Clip } from './recordings';

const PORT = 8300;
const POLL_INTERVAL_MS = 1_500;

type Job = { status: 'pending' | 'done' | 'error'; text?: string };

/** 앱을 띄워 준 PC에서 변환 프로그램도 함께 돌고 있으므로 같은 주소를 쓴다. */
function serverUrl(): string {
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (!host) throw new Error('PC 주소를 찾을 수 없습니다.');
  return `http://${host}:${PORT}/transcripts`;
}

/**
 * 조각이 저장되자마자 미리 변환해, 녹음을 열었을 때 기다리는 시간을 줄인다.
 * PC가 꺼져 있으면 그냥 넘어가고, 녹음을 열 때 다시 변환한다.
 */
export async function transcribeAhead(clip: Clip): Promise<void> {
  try {
    await saveTranscript(clip, await transcribe(clip.uri, new AbortController().signal));
  } catch (error) {
    console.log('미리 변환하지 못했습니다.', error);
  }
}

/** 소리 파일을 PC로 보내 텍스트로 바꾼다. 말이 없으면 빈 문자열을 돌려준다. */
export async function transcribe(uri: string, signal: AbortSignal): Promise<string> {
  const url = serverUrl();
  const upload = await new File(uri).upload(url, { mimeType: 'audio/mp4', signal });
  if (upload.status !== 202) throw new Error(`PC가 녹음을 받지 못했습니다. (${upload.status})`);
  const { id } = JSON.parse(upload.body) as { id: string };

  while (true) {
    if (signal.aborted) throw new Error('취소했습니다.');
    const response = await fetch(`${url}/${id}`, { signal });
    if (!response.ok) throw new Error(`변환 결과를 받지 못했습니다. (${response.status})`);
    const job = (await response.json()) as Job;
    if (job.status === 'done') return job.text ?? '';
    if (job.status === 'error') throw new Error('PC에서 변환하지 못했습니다.');
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}
