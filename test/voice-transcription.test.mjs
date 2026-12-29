import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './shop-fixture.mjs';
import { transcribeVoice, voiceAudioMs } from '../dist/server/index.js';

// 44-byte WAV header, 30 seconds, 16 kHz, 16-bit mono.
const VOICE_MAX_BYTES = 44 + 30 * 16000 * 2;

const now = Date.UTC(2026, 11, 24, 12);
const account = 'a'.repeat(32);
const config = {
  CLOUDFLARE_WHISPER_FREE_VERIFIED: '1',
  CLOUDFLARE_WHISPER_ACCOUNT_ID: account,
  CLOUDFLARE_WHISPER_TOKEN: 'synthetic_whisper_token_123456',
};

function wav(size = VOICE_MAX_BYTES) {
  const b = Buffer.alloc(size);
  b.write('RIFF', 0);
  b.writeUInt32LE(size - 8, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(16000, 24);
  b.writeUInt32LE(32000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(size - 44, 40);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
}
const ok = () => Response.json({ success: true, result: { text: 'Texto de prueba' } });
test('audio validado byte a byte; sin Free verificado o cabecera falsa no hay llamada', async () => {
  const { raw, env } = setup();
  let calls = 0;
  try {
    assert.equal(voiceAudioMs(wav()), 30_000);
    assert.equal(voiceAudioMs(wav(46)), 1);
    assert.equal(voiceAudioMs(wav(VOICE_MAX_BYTES + 2)), null);
    const bad = wav();
    new DataView(bad).setUint32(40, 2, true);
    assert.equal(voiceAudioMs(bad), null);
    const fetcher = async () => {
      calls++;
      return ok();
    };
    assert.deepEqual(await transcribeVoice(env.DB, config, bad, 'actor', now, fetcher), {
      ok: false,
      code: 'invalid-audio',
    });
    assert.deepEqual(await transcribeVoice(env.DB, {}, wav(), 'actor', now, fetcher), {
      ok: false,
      code: 'not-configured',
    });
    assert.deepEqual(
      await transcribeVoice(
        env.DB,
        { ...config, CLOUDFLARE_WHISPER_FREE_VERIFIED: '0' },
        wav(),
        'actor',
        now,
        fetcher,
      ),
      { ok: false, code: 'not-configured' },
    );
    assert.equal(calls, 0);
    assert.equal(raw.prepare('SELECT COUNT(*) n FROM voice_transcription_reservations').get().n, 0);
  } finally {
    raw.close();
  }
});

test('URL fija, payload mínimo, cuota atómica por actor y cuenta, sin guardar datos privados', async () => {
  const { raw, env } = setup();
  let calls = 0;
  const fetcher = async (url, init) => {
    calls++;
    assert.equal(
      url,
      'https://api.cloudflare.com/client/v4/accounts/' +
        account +
        '/ai/run/@cf/openai/whisper-large-v3-turbo',
    );
    assert.equal(init.redirect, 'manual');
    assert.equal(init.headers.Authorization, 'Bearer ' + config.CLOUDFLARE_WHISPER_TOKEN);
    const body = JSON.parse(init.body);
    assert.equal(body.task, 'transcribe');
    assert.equal(Buffer.from(body.audio, 'base64').length, 46);
    assert.equal(body.actor, undefined);
    return ok();
  };
  try {
    const run = (actor, at = now) => transcribeVoice(env.DB, config, wav(46), actor, at, fetcher);
    const group = await Promise.all(Array.from({ length: 10 }, () => run('actor')));
    assert.equal(group.filter((r) => r.ok).length, 1);
    assert.equal(group.filter((r) => r.code === 'rate-limit').length, 9);
    for (let i = 1; i < 10; i++) assert.equal((await run('actor', now + i * 10000)).ok, true);
    assert.equal((await run('actor', now + 100000)).code, 'rate-limit');
    const saved = raw.prepare('SELECT * FROM voice_transcription_reservations LIMIT 1').get();
    assert.equal(saved.actor_hash.length, 64);
    assert.equal(saved.reserved_neurons, 47);
    assert.equal(saved.audio_ms, 1);
    assert.ok(!JSON.stringify(saved).includes('Texto de prueba'));
    assert.notEqual(saved.actor_hash, 'actor');
    const day = Date.UTC(2026, 11, 24);
    const insert = raw.prepare(
      'INSERT INTO voice_transcription_reservations VALUES(?,?,?,?,?,?,?)',
    );
    for (let i = 0; i < 180; i++) insert.run('synthetic-' + i, account, day, 'other', now, 1, 47);
    const concurrent = await Promise.all(Array.from({ length: 10 }, (_, i) => run('actor-' + i)));
    assert.equal(concurrent.filter((r) => r.ok).length, 1);
    assert.equal(concurrent.filter((r) => r.code === 'quota').length, 9);
    assert.equal(calls, 11);
    assert.equal((await run('actor', day + 86400000 - 1000)).code, 'quota');
    assert.equal((await run('actor', day + 86400000)).ok, true);
  } finally {
    raw.close();
  }
});

test('cuota proveedor congela el día; error y timeout no reembolsados ni abren gasto', async () => {
  const { raw, env } = setup();
  let calls = 0;
  try {
    raw.prepare('UPDATE platform_api_budget SET monthly_cents=5000').run();
    const run = (id, at, provider) =>
      transcribeVoice(env.DB, config, wav(46), id, at, async () => {
        calls++;
        return provider();
      });
    assert.equal((await run('one', now, () => Response.json({}, { status: 429 }))).code, 'quota');
    assert.equal((await run('two', now + 20000, ok)).code, 'quota');
    assert.equal(calls, 1);
    const next = now + 86400000;
    assert.equal(
      (await run('one', next, () => Response.json({ success: true, result: { text: 42 } }))).code,
      'provider-error',
    );
    assert.equal(
      (
        await run('two', next, () => {
          throw Error('timeout');
        })
      ).code,
      'provider-error',
    );
    assert.equal((await run('three', next, ok)).ok, true);
    assert.equal(raw.prepare('SELECT COUNT(*) n FROM voice_transcription_reservations').get().n, 4);
    assert.equal(raw.prepare('SELECT COUNT(*) n FROM platform_api_spend').get().n, 0);
  } finally {
    raw.close();
  }
});

test('paid transcription requires explicit tariff verification and reserves global spend before any request', async () => {
  const { raw, env } = setup();
  let calls = 0;
  const paid = {
    ...config,
    CLOUDFLARE_WHISPER_FREE_VERIFIED: '0',
    CLOUDFLARE_WHISPER_PAID_VERIFIED: '1',
    CLOUDFLARE_WHISPER_PAID_MICROS_PER_CLIP: '1500',
  };
  const fetcher = async () => {
    calls++;
    assert.equal(
      raw
        .prepare("SELECT SUM(reserved_micros) AS n FROM platform_api_spend WHERE service='whisper'")
        .get().n,
      1500,
    );
    return ok();
  };
  try {
    assert.equal(
      (await transcribeVoice(env.DB, paid, wav(46), 'actor', now, fetcher)).code,
      'quota',
    );
    assert.equal(calls, 0);
    assert.equal(raw.prepare('SELECT COUNT(*) n FROM voice_transcription_reservations').get().n, 0);
    raw.prepare('UPDATE platform_api_budget SET monthly_cents=1').run();
    // Date period representation follows the existing reservation ledger.
    const { D1ApiSpend } = await import('../dist/server/index.js');
    assert.ok(D1ApiSpend);
    const budget = new D1ApiSpend(env.DB);
    assert.equal(await budget.reserve('maps', 8500, now), true);
    assert.equal(
      (
        await transcribeVoice(
          env.DB,
          { ...paid, CLOUDFLARE_WHISPER_FREE_VERIFIED: '1' },
          wav(46),
          'actor',
          now,
          fetcher,
        )
      ).code,
      'not-configured',
    );
    assert.equal((await transcribeVoice(env.DB, paid, wav(46), 'actor', now, fetcher)).ok, true);
    assert.equal(calls, 1);
    assert.equal(
      (await transcribeVoice(env.DB, paid, wav(46), 'another', now + 10000, fetcher)).code,
      'quota',
    );
    assert.equal(calls, 1);
    assert.equal(
      raw.prepare('SELECT SUM(reserved_micros) n FROM platform_api_spend').get().n,
      10000,
    );
  } finally {
    raw.close();
  }
});

test('voice quota does not contact the provider across a reserved day boundary', async () => {
  const { raw, env } = setup();
  const boundary = Date.UTC(2027, 0, 1);
  let calls = 0,
    clocks = 0;
  try {
    const paid = {
      ...config,
      CLOUDFLARE_WHISPER_FREE_VERIFIED: '0',
      CLOUDFLARE_WHISPER_PAID_VERIFIED: '1',
      CLOUDFLARE_WHISPER_PAID_MICROS_PER_CLIP: '1000',
    };
    raw.prepare('UPDATE platform_api_budget SET monthly_cents=100 WHERE id=1').run();
    const result = await transcribeVoice(
      env.DB,
      paid,
      wav(46),
      'actor',
      boundary - 60000,
      async () => {
        calls++;
        return ok();
      },
      () => (clocks++ === 0 ? boundary - 60000 : boundary),
    );
    assert.deepEqual(result, { ok: false, code: 'quota' });
    assert.equal(calls, 0);
    assert.equal(raw.prepare('SELECT COUNT(*) n FROM voice_transcription_reservations').get().n, 0);
    assert.equal(raw.prepare('SELECT COUNT(*) n FROM platform_api_spend').get().n, 0);
  } finally {
    raw.close();
  }
});

test('unused voice spend is released even when deleting voice quota fails', async () => {
  const { raw, env } = setup();
  const boundary = Date.UTC(2026, 11, 25);
  let calls = 0;
  let clockReads = 0;
  let failedDelete = false;
  const paid = {
    ...config,
    CLOUDFLARE_WHISPER_FREE_VERIFIED: '0',
    CLOUDFLARE_WHISPER_PAID_VERIFIED: '1',
    CLOUDFLARE_WHISPER_PAID_MICROS_PER_CLIP: '10000',
  };
  const fetcher = async () => {
    calls++;
    return ok();
  };
  const db = {
    ...env.DB,
    prepare(sql) {
      if (!failedDelete && sql.startsWith('DELETE FROM voice_transcription_reservations')) {
        failedDelete = true;
        throw Error('Injected delete failure');
      }
      return env.DB.prepare(sql);
    },
  };
  try {
    raw.prepare('UPDATE platform_api_budget SET monthly_cents=1').run();
    const result = await transcribeVoice(
      db,
      paid,
      wav(46),
      'actor',
      boundary - 60000,
      fetcher,
      () => (clockReads++ === 0 ? boundary - 60000 : boundary),
    );
    assert.deepEqual(result, { ok: false, code: 'unavailable' });
    assert.equal(failedDelete, true);
    assert.equal(calls, 0);
    assert.equal(raw.prepare('SELECT COUNT(*) n FROM platform_api_spend').get().n, 0);
    assert.equal((await transcribeVoice(db, paid, wav(46), 'actor', boundary, fetcher)).ok, true);
    assert.equal(calls, 1);
  } finally {
    raw.close();
  }
});
