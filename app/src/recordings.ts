import { Directory, File, Paths } from 'expo-file-system';

export type Clip = {
  uri: string;
  startedAt: Date;
  durationMs: number;
};

/** 시작 버튼부터 종료 버튼까지의 녹음 하나. 소리가 난 부분만 조각으로 들어 있다. */
export type Recording = {
  id: string;
  startedAt: Date;
  /** 조각 길이의 합 */
  durationMs: number;
  clips: Clip[];
};

/** 보관 기간. 이보다 오래된 녹음은 자동으로 지운다. */
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

// 파일 이름만으로 목록을 만든다.
// recordings/<녹음 시작 시각>/<조각 시작 시각>-<길이>.m4a (단위는 모두 ms)
const FOLDER_NAME = /^\d+$/;
const CLIP_NAME = /^(\d+)-(\d+)\.m4a$/;

function openDirectory(...path: string[]): Directory {
  const directory = new Directory(Paths.document, 'recordings', ...path);
  directory.create({ intermediates: true, idempotent: true });
  return directory;
}

/** 소리가 담긴 임시 파일을 녹음 폴더로 옮긴다. */
export async function saveClip(
  recordingStartedAt: Date,
  sourceUri: string,
  startedAt: Date,
  durationMs: number
): Promise<Clip> {
  const folder = openDirectory(String(recordingStartedAt.getTime()));
  const name = `${startedAt.getTime()}-${Math.round(durationMs)}.m4a`;
  const target = new File(folder, name);
  await new File(sourceUri).move(target);
  return { uri: target.uri, startedAt, durationMs };
}

/** 소리가 없던 임시 파일을 지운다. */
export function discardClip(sourceUri: string): void {
  const file = new File(sourceUri);
  if (file.exists) file.delete();
}

/** 보관된 녹음을 최신순으로 돌려준다. */
export function listRecordings(): Recording[] {
  return openDirectory()
    .list()
    .flatMap((entry) => {
      if (!(entry instanceof Directory) || !FOLDER_NAME.test(entry.name)) return [];
      const clips = listClips(entry);
      if (clips.length === 0) return [];
      return [
        {
          id: entry.name,
          startedAt: new Date(Number(entry.name)),
          durationMs: clips.reduce((sum, clip) => sum + clip.durationMs, 0),
          clips,
        },
      ];
    })
    .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
}

function listClips(folder: Directory): Clip[] {
  return folder
    .list()
    .flatMap((entry) => {
      const match = CLIP_NAME.exec(entry.name);
      if (!match) return [];
      return [
        { uri: entry.uri, startedAt: new Date(Number(match[1])), durationMs: Number(match[2]) },
      ];
    })
    .sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());
}

// 조각의 텍스트는 소리 파일 옆에 같은 이름의 .txt로 둔다. 녹음이 지워질 때 함께 지워진다.
function transcriptFile(clip: Clip): File {
  return new File(clip.uri.replace(/\.m4a$/, '.txt'));
}

/** 저장해 둔 텍스트를 읽는다. 아직 바꾸지 않았으면 null */
export async function readTranscript(clip: Clip): Promise<string | null> {
  const file = transcriptFile(clip);
  return file.exists ? file.text() : null;
}

export async function saveTranscript(clip: Clip, text: string): Promise<void> {
  await transcriptFile(clip).write(text);
}

/** 고른 녹음을 소리와 텍스트까지 모두 지운다. 되돌릴 수 없다. */
export function deleteRecordings(ids: string[]): void {
  for (const id of ids) {
    const folder = openDirectory(id);
    folder.delete();
  }
}

/** 보관 기간이 지난 녹음을 지운다. */
export function deleteExpiredRecordings(now = Date.now()): void {
  for (const entry of openDirectory().list()) {
    if (!(entry instanceof Directory) || !FOLDER_NAME.test(entry.name)) continue;
    if (now - Number(entry.name) > KEEP_MS) entry.delete();
  }
}
