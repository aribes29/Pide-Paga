import { D1ApiSpend } from './adapters/d1-api-spending.js';
import type { Database } from './d1.js';
import { readBody } from './read-body.js';

export const VOICE_MAX_BYTES = 960_044;
export const VOICE_DAY_MS = 86_400_000;
export const VOICE_DAILY_CAP = 9_000;
export const VOICE_PAID_DAILY_CAP = 47_000;
export const VOICE_RESERVE_NEURONS = 47;
export const VOICE_ACTOR_DAILY_CAP = 10;
const COOLDOWN_MS = 10_000;
const REQUEST_TIMEOUT_MS = 30_000;

export type VoiceTranscriptionEnv = {
  CLOUDFLARE_WHISPER_FREE_VERIFIED?: string;
  CLOUDFLARE_WHISPER_PAID_VERIFIED?: string;
  CLOUDFLARE_WHISPER_PAID_MICROS_PER_CLIP?: string;
  CLOUDFLARE_WHISPER_ACCOUNT_ID?: string;
  CLOUDFLARE_WHISPER_TOKEN?: string;
};

export type VoiceTranscriptionResult =
  | { ok: true; text: string }
  | {
      ok: false;
      code:
        | 'invalid-audio'
        | 'not-configured'
        | 'quota'
        | 'unavailable'
        | 'rate-limit'
        | 'provider-error';
    };

export function voiceConfig(env: VoiceTranscriptionEnv) {
  const account = env.CLOUDFLARE_WHISPER_ACCOUNT_ID ?? '';
  const token = env.CLOUDFLARE_WHISPER_TOKEN ?? '';
  const free = env.CLOUDFLARE_WHISPER_FREE_VERIFIED === '1';
  const paid = env.CLOUDFLARE_WHISPER_PAID_VERIFIED === '1';
  const upperBound = Number(env.CLOUDFLARE_WHISPER_PAID_MICROS_PER_CLIP);
  if (
    free === paid ||
    (paid && (!Number.isSafeInteger(upperBound) || upperBound < 1000 || upperBound > 1000000)) ||
    !/^[a-f0-9]{32}$/i.test(account) ||
    !/^[A-Za-z0-9_-]{20,200}$/.test(token)
  )
    return null;
  return {
    account: account.toLowerCase(),
    token,
    paid,
    maxMicros: paid ? upperBound : 0,
    dailyCap: paid ? VOICE_PAID_DAILY_CAP : VOICE_DAILY_CAP,
  };
}

/** Accept only canonical WAV emitted by our recorder (no arbitrary extra chunks). */
export function voiceAudioMs(audio: ArrayBuffer): number | null {
  if (audio.byteLength < 46 || audio.byteLength > VOICE_MAX_BYTES || audio.byteLength % 2 !== 0)
    return null;
  const header = new DataView(audio);
  if (
    header.getUint32(0) !== 0x52494646 ||
    header.getUint32(4, true) !== audio.byteLength - 8 ||
    header.getUint32(8) !== 0x57415645 ||
    header.getUint32(12) !== 0x666d7420 ||
    header.getUint32(16, true) !== 16 ||
    header.getUint16(20, true) !== 1 ||
    header.getUint16(22, true) !== 1 ||
    header.getUint32(24, true) !== 16000 ||
    header.getUint32(28, true) !== 32000 ||
    header.getUint16(32, true) !== 2 ||
    header.getUint16(34, true) !== 16 ||
    header.getUint32(36) !== 0x64617461 ||
    header.getUint32(40, true) !== audio.byteLength - 44
  )
    return null;
  return Math.ceil((audio.byteLength - 44) / 32);
}

export function voiceDay(now: number) {
  if (!Number.isSafeInteger(now) || now < 0 || now > Number.MAX_SAFE_INTEGER - VOICE_DAY_MS)
    throw Error('Invalid quota clock');
  return now - (now % VOICE_DAY_MS);
}

async function actorHash(actorId: string, day: number) {
  const value = new TextEncoder().encode('voice-quota:' + day + ':' + actorId);
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', value)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}

function base64(audio: ArrayBuffer) {
  const bytes = new Uint8Array(audio);
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 8192)
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  return btoa(binary);
}

/** Free mode requires verified free account. Paid mode is separately verified and
 * reserves the conservative euro bound against the global budget before calling.
 * A reservation cannot be refunded when provider accounting or outcome is uncertain.
 * Caller must authenticate, require consent and cap body size before invoking.
 */
export async function transcribeVoice(
  db: Database,
  env: VoiceTranscriptionEnv,
  audio: ArrayBuffer,
  actorId: string,
  now: number,
  fetcher: typeof fetch = fetch,
  clock: () => number = () => now,
): Promise<VoiceTranscriptionResult> {
  const audioMs = voiceAudioMs(audio);
  if (audioMs === null) return { ok: false, code: 'invalid-audio' };
  const config = voiceConfig(env);
  if (!config) return { ok: false, code: 'not-configured' };
  if (!actorId || !actorId.trim() || actorId.length > 320)
    return { ok: false, code: 'unavailable' };
  let day: number;
  try {
    now = clock();
    day = voiceDay(now);
    // Avoid requests crossing quota accounting window.
    if (now >= day + VOICE_DAY_MS - REQUEST_TIMEOUT_MS - 1000) return { ok: false, code: 'quota' };
    const actor = await actorHash(actorId, day);
    const reservation = await db
      .prepare(
        `INSERT INTO voice_transcription_reservations
        (id,account_id,day_start,actor_hash,created_at,audio_ms,reserved_neurons)
      SELECT ?,?,?,?,?,?,?
      WHERE NOT EXISTS(SELECT 1 FROM voice_transcription_daily_blocks WHERE account_id=? AND day_start=?)
      AND (SELECT COALESCE(SUM(reserved_neurons),0) FROM voice_transcription_reservations WHERE account_id=? AND day_start=?) + ? <= ?
      AND (SELECT COUNT(*) FROM voice_transcription_reservations WHERE account_id=? AND day_start=? AND actor_hash=?) < ?
      AND NOT EXISTS(SELECT 1 FROM voice_transcription_reservations WHERE account_id=? AND day_start=? AND actor_hash=? AND created_at>?)
      RETURNING id`,
      )
      .bind(
        crypto.randomUUID(),
        config.account,
        day,
        actor,
        now,
        audioMs,
        VOICE_RESERVE_NEURONS,
        config.account,
        day,
        config.account,
        day,
        VOICE_RESERVE_NEURONS,
        config.dailyCap,
        config.account,
        day,
        actor,
        VOICE_ACTOR_DAILY_CAP,
        config.account,
        day,
        actor,
        now - COOLDOWN_MS,
      )
      .first<{ id: string }>();
    if (!reservation) {
      const accountQuota = await db
        .prepare(
          `SELECT COALESCE(SUM(reserved_neurons),0) AS reserved,
         EXISTS(SELECT 1 FROM voice_transcription_daily_blocks WHERE account_id=? AND day_start=?) AS blocked
         FROM voice_transcription_reservations WHERE account_id=? AND day_start=?`,
        )
        .bind(config.account, day, config.account, day)
        .first<{ reserved: number; blocked: number }>();
      return {
        ok: false,
        code:
          !accountQuota ||
          accountQuota.blocked ||
          accountQuota.reserved + VOICE_RESERVE_NEURONS > config.dailyCap
            ? 'quota'
            : 'rate-limit',
      };
    }
    // A positive platform budget is not authorization for paid mode. The verified
    // paid configuration supplies a conservative, tax/FX-inclusive euro bound.
    // Unknown free balance on a paid account is treated as fully chargeable.
    const spending = new D1ApiSpend(db);
    const spendId = config.paid
      ? await spending.reserveTracked('whisper', config.maxMicros, now)
      : null;
    if (config.paid && !spendId) {
      // This attempt never reached the provider, so its voice quota can be released.
      await db
        .prepare('DELETE FROM voice_transcription_reservations WHERE id=? RETURNING id')
        .bind(reservation.id)
        .first();
      return { ok: false, code: 'quota' };
    }
    // Recheck immediately before the provider call; no request may consume an expired quota window.
    if (clock() >= day + VOICE_DAY_MS - REQUEST_TIMEOUT_MS - 1000) {
      try {
        await db
          .prepare('DELETE FROM voice_transcription_reservations WHERE id=? RETURNING id')
          .bind(reservation.id)
          .first();
      } finally {
        // No provider call occurred. Release the independent monetary reservation
        // even if the quota reservation could not be removed.
        if (spendId) await spending.release(spendId);
      }
      return { ok: false, code: 'quota' };
    }
  } catch {
    return { ok: false, code: 'unavailable' };
  }
  try {
    const response = await fetcher(
      'https://api.cloudflare.com/client/v4/accounts/' +
        config.account +
        '/ai/run/@cf/openai/whisper-large-v3-turbo',
      {
        method: 'POST',
        redirect: 'manual',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        headers: {
          Authorization: 'Bearer ' + config.token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          audio: base64(audio),
          task: 'transcribe',
          condition_on_previous_text: false,
        }),
      },
    );
    if ([401, 402, 403, 429].includes(response.status)) {
      // Never repeatedly retry an exhausted or misconfigured account.
      await db
        .prepare('INSERT OR IGNORE INTO voice_transcription_daily_blocks VALUES(?,?)')
        .bind(config.account, day)
        .first();
      return { ok: false, code: 'quota' };
    }
    if (
      !response.ok ||
      response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !==
        'application/json'
    )
      return { ok: false, code: 'provider-error' };
    const body = await readBody(response, 256 * 1024);
    if (typeof body === 'number') return { ok: false, code: 'provider-error' };
    const value = JSON.parse(await body.text());
    if (value.success !== true || typeof value.result?.text !== 'string')
      return { ok: false, code: 'provider-error' };
    const text = value.result.text.trim();
    if (text.length > 8000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(text))
      return { ok: false, code: 'provider-error' };
    return { ok: true, text };
  } catch {
    return { ok: false, code: 'provider-error' };
  }
}
