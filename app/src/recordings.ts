import { Directory, File, Paths } from 'expo-file-system';

export type Recording = {
  uri: string;
  startedAt: Date;
  durationMs: number;
};

// 녹음 시각과 길이를 파일 이름(시작시각-길이.m4a)에 담아, 파일만으로 목록을 만든다.
const FILE_NAME = /^(\d+)-(\d+)\.m4a$/;

function recordingsDirectory(): Directory {
  const directory = new Directory(Paths.document, 'recordings');
  directory.create({ intermediates: true, idempotent: true });
  return directory;
}

/** 녹음이 끝난 임시 파일을 보관 폴더로 옮긴다. */
export async function saveRecording(
  sourceUri: string,
  startedAt: Date,
  durationMs: number
): Promise<void> {
  const name = `${startedAt.getTime()}-${Math.round(durationMs)}.m4a`;
  await new File(sourceUri).move(new File(recordingsDirectory(), name));
}

/** 보관된 녹음을 최신순으로 돌려준다. */
export function listRecordings(): Recording[] {
  return recordingsDirectory()
    .list()
    .flatMap((entry) => {
      const match = FILE_NAME.exec(entry.name);
      if (!match) return [];
      return [
        { uri: entry.uri, startedAt: new Date(Number(match[1])), durationMs: Number(match[2]) },
      ];
    })
    .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
}
