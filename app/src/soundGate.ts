// 녹음은 짧은 조각으로 이어서 하고, 소리가 없던 조각은 버린다.
// 이 파일은 마이크 음량(dB)만 보고 지금 조각을 어떻게 할지 정한다.

/** 소리가 이만큼 끊기면 조각을 저장한다. */
const TRAILING_SILENCE_MS = 5_000;
/** 소리 없이 이만큼 지나면 조각을 버리고 새로 듣는다. 소리 앞에 남는 침묵의 최대 길이이기도 하다. */
const LISTEN_LIMIT_MS = 10_000;
/** 앱이 갑자기 꺼져도 잃는 양을 줄이려고 긴 소리는 나누어 저장한다. */
const MAX_CLIP_MS = 10 * 60_000;
/** 마이크가 켜진 직후의 불안정한 값은 무시한다. */
const WARM_UP_MS = 300;

/** 주변 소음보다 이만큼 커야 소리로 본다. */
const ABOVE_NOISE_DB = 10;
const MIN_NOISE_DB = -60;
/** 소음 기준의 상한. 계속 이어지는 큰 소리를 소음으로 오해하지 않게 한다. */
const MAX_NOISE_DB = -40;
const NOISE_RISE_DB_PER_SECOND = 0.5;

export type ClipDecision = 'continue' | 'save' | 'discard';

export class SoundGate {
  private noiseDb = -50;
  private lastSoundMs: number | null = null;
  private lastUpdateMs = 0;

  /** 새 조각을 시작한다. 주변 소음 기준은 이어서 쓴다. */
  startClip(): void {
    this.lastSoundMs = null;
    this.lastUpdateMs = 0;
  }

  get hasSound(): boolean {
    return this.lastSoundMs !== null;
  }

  update(levelDb: number, clipMs: number): ClipDecision {
    const seconds = Math.max(0, clipMs - this.lastUpdateMs) / 1000;
    this.lastUpdateMs = clipMs;

    if (clipMs >= WARM_UP_MS) {
      if (levelDb >= this.noiseDb + ABOVE_NOISE_DB) this.lastSoundMs = clipMs;
      // 조용해지면 바로 내려가고, 시끄러워지면 천천히 올라간다.
      const noise = Math.min(levelDb, this.noiseDb + NOISE_RISE_DB_PER_SECOND * seconds);
      this.noiseDb = Math.min(MAX_NOISE_DB, Math.max(MIN_NOISE_DB, noise));
    }

    if (this.lastSoundMs === null) return clipMs >= LISTEN_LIMIT_MS ? 'discard' : 'continue';
    if (clipMs - this.lastSoundMs >= TRAILING_SILENCE_MS) return 'save';
    return clipMs >= MAX_CLIP_MS ? 'save' : 'continue';
  }
}
