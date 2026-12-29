import type { Database } from './d1.js';
import {
  voiceConfig,
  VOICE_DAY_MS,
  VOICE_DAILY_CAP,
  VOICE_RESERVE_NEURONS,
  type VoiceTranscriptionEnv,
} from './voice-transcription.js';
import { browserRunConfig, type BrowserRenderEnv } from './adapters/cloudflare-browser-renderer.js';
import {
  catalogTranslationIsConfigured,
  type TranslationEnv,
} from './adapters/google-catalog-translator.js';
import {
  BROWSER_RUN_DAILY_CAP_MS,
  BROWSER_RUN_DAY_MS,
  BROWSER_RUN_RESERVE_MS,
  browserRunDay,
} from './application/browser-run-budget.js';
import {
  CATALOG_TRANSLATION_GLOBAL_MONTHLY,
  CATALOG_TRANSLATION_STORE_MONTHLY,
  catalogTranslationPeriod,
  catalogTranslationNextPeriod,
} from './application/catalog-translation-budget.js';

type Env = BrowserRenderEnv &
  TranslationEnv &
  VoiceTranscriptionEnv & {
    GOOGLE_MAPS_BROWSER_KEY?: string;
    GOOGLE_MAPS_GEOCODING_KEY?: string;
    GOOGLE_CLIENT_ID?: string;
  };
const time = new Intl.DateTimeFormat('es-ES', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Europe/Madrid',
});
const num = new Intl.NumberFormat('es-ES');
const duration = (ms: number) => {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
};
const unknown = 'No medido';
export type ApiUsageRow = { id: string; cells: string[] };
export type ApiUsageReport = {
  rows: ApiUsageRow[];
  updatedAt: string;
  budgetCents: number | null;
  spendSummary: string;
};

/** Read-only snapshots of Pide-Paga ledgers. Never request providers or include credentials. */
export async function platformApiUsage(
  db: Database,
  env: Env,
  now: number,
): Promise<ApiUsageReport> {
  const day = browserRunDay(now);
  const nextDay = day + BROWSER_RUN_DAY_MS;
  const account = env.CLOUDFLARE_BROWSER_RUN_ACCOUNT_ID?.toLowerCase() ?? '';
  const browserEnabled = !!browserRunConfig(env);
  let browser: { total: number; blocked: number; pending: number } | null = null;
  if (/^[a-f0-9]{32}$/.test(account)) {
    try {
      browser = await db
        .prepare(
          `SELECT COALESCE(SUM(charged_ms),0) AS total,
        COALESCE(SUM(CASE WHEN settled=0 THEN charged_ms ELSE 0 END),0) AS pending,
        EXISTS(SELECT 1 FROM browser_run_daily_blocks WHERE account_id=? AND day_start=?) AS blocked
        FROM browser_run_reservations WHERE account_id=? AND day_start=?`,
        )
        .bind(account, day, account, day)
        .first<{ total: number; blocked: number; pending: number }>();
    } catch {
      /* Missing/unavailable ledger is unknown, never zero. */
    }
  }
  const remaining = browser ? Math.max(0, BROWSER_RUN_DAILY_CAP_MS - browser.total) : null;
  const browserStatus = !browserEnabled
    ? 'Desactivada / falta configurar Free'
    : !browser
      ? 'Contador no disponible'
      : browser.blocked ||
          remaining! < BROWSER_RUN_RESERVE_MS ||
          now >= nextDay - BROWSER_RUN_RESERVE_MS
        ? 'Bloqueada hasta el reinicio'
        : 'Disponible (según contador local)';
  const whisper = voiceConfig(env);
  const whisperAccount = env.CLOUDFLARE_WHISPER_ACCOUNT_ID?.toLowerCase() ?? '';
  let voice: { total: number; audio: number; calls: number; blocked: number } | null = null;
  if (/^[a-f0-9]{32}$/.test(whisperAccount)) {
    try {
      voice = await db
        .prepare(
          `SELECT COALESCE(SUM(reserved_neurons),0) AS total, COALESCE(SUM(audio_ms),0) AS audio, COUNT(*) AS calls,
         EXISTS(SELECT 1 FROM voice_transcription_daily_blocks WHERE account_id=? AND day_start=?) AS blocked
         FROM voice_transcription_reservations WHERE account_id=? AND day_start=?`,
        )
        .bind(whisperAccount, day, whisperAccount, day)
        .first<{ total: number; audio: number; calls: number; blocked: number }>();
    } catch {
      /* Missing ledger means unknown usage. */
    }
  }
  const voiceCap = whisper?.dailyCap ?? VOICE_DAILY_CAP;
  const voiceRemaining = voice ? Math.max(0, voiceCap - voice.total) : null;
  const month = catalogTranslationPeriod(now);
  const nextMonth = catalogTranslationNextPeriod(now);
  const translationEnabled = catalogTranslationIsConfigured(env);
  let translation: { total: number } | null = null;
  try {
    translation = await db
      .prepare(
        'SELECT COALESCE(SUM(characters),0) AS total FROM store_catalog_translation_usage WHERE period=?',
      )
      .bind(month)
      .first<{ total: number }>();
  } catch {
    /* Do not confuse an inaccessible ledger with unused quota. */
  }
  const translationRemaining = translation
    ? Math.max(0, CATALOG_TRANSLATION_GLOBAL_MONTHLY - translation.total)
    : null;
  let budgetCents: number | null = null,
    spend: Map<string, number> | null = null;
  try {
    const budget = await db
      .prepare('SELECT monthly_cents FROM platform_api_budget WHERE id=1')
      .bind()
      .first<{ monthly_cents: number }>();
    if (budget) {
      budgetCents = budget.monthly_cents;
      const result = await db
        .prepare(
          'SELECT service, SUM(reserved_micros) AS total FROM platform_api_spend WHERE period=? GROUP BY service',
        )
        .bind(month)
        .all<{ service: string; total: number }>();
      spend = new Map(result.results.map((r) => [r.service, r.total]));
    }
  } catch {
    budgetCents = null;
    spend = null;
  }
  const euros = (micros: number) =>
    new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(
      Math.ceil(micros / 10000) / 100,
    );
  const total = spend ? [...spend.values()].reduce((a, b) => a + b, 0) : null;
  const spendSummary =
    total === null || budgetCents === null
      ? 'Presupuesto no disponible; gasto no verificable.'
      : 'Presupuesto mensual: ' +
        euros(budgetCents * 10000) +
        ' · Reservado: ' +
        euros(total) +
        ' · Disponible: ' +
        euros(Math.max(0, budgetCents * 10000 - total)) +
        (total >= budgetCents * 10000
          ? ' · Gasto adicional bloqueado (las cuotas gratuitas conservan sus propios límites).'
          : '');
  const cost = (id: string) =>
    spend ? euros(spend.get(id) ?? 0) + ' reservados; factura no disponible' : 'No disponible';
  return {
    budgetCents,
    spendSummary,
    updatedAt: time.format(now),
    rows: [
      {
        id: 'browser',
        cells: [
          'Cloudflare Browser Run',
          browser
            ? duration(browser.total) +
              (browser.pending ? ' (incluye ' + duration(browser.pending) + ' reservados)' : '')
            : unknown,
          '10 min/día (Workers Free)',
          duration(BROWSER_RUN_DAILY_CAP_MS) + ' por día',
          remaining === null
            ? unknown
            : browser?.blocked
              ? '0 (bloqueo del proveedor)'
              : duration(remaining),
          time.format(nextDay) + ' (01:00/02:00 Madrid según horario)',
          browserStatus,
          cost('browser'),
        ],
      },
      {
        id: 'whisper',
        cells: [
          'Cloudflare Workers AI · Whisper',
          voice
            ? num.format(voice.total) +
              ' neuronas reservadas · ' +
              duration(voice.audio) +
              ' de audio · ' +
              num.format(voice.calls) +
              ' llamadas'
            : unknown,
          '10.000 neuronas/día compartidas (Workers Free)',
          num.format(voiceCap) +
            ' neuronas/día; ' +
            VOICE_RESERVE_NEURONS +
            ' por clip; ' +
            (whisper?.paid ? 'pago verificado y presupuesto global' : 'solo Free'),
          voiceRemaining === null
            ? unknown
            : voice?.blocked
              ? '0 (bloqueo del proveedor)'
              : num.format(voiceRemaining) +
                ' neuronas · ' +
                num.format(Math.floor(voiceRemaining / VOICE_RESERVE_NEURONS)) +
                ' clips (máx. 30 s)',
          time.format(day + VOICE_DAY_MS) + ' (UTC; contador local)',
          !whisper
            ? 'Desactivada / falta configurar Free'
            : whisper.paid &&
                (total === null ||
                  budgetCents === null ||
                  total + whisper.maxMicros > budgetCents * 10000)
              ? 'Bloqueada por presupuesto global'
              : !voice
                ? 'Contador no disponible'
                : voice.blocked || voiceRemaining! < VOICE_RESERVE_NEURONS || now >= nextDay - 31000
                  ? 'Bloqueada hasta el reinicio'
                  : 'Disponible (según contador local; cuota compartida no verificada en tiempo real)',
          cost('whisper'),
        ],
      },
      {
        id: 'translation',
        cells: [
          'Google Cloud Translation',
          translation ? num.format(translation.total) + ' caracteres' : unknown,
          '500.000 caracteres/mes (crédito NMT)',
          num.format(CATALOG_TRANSLATION_GLOBAL_MONTHLY) +
            ' global; ' +
            num.format(CATALOG_TRANSLATION_STORE_MONTHLY) +
            ' por tienda',
          translationRemaining === null
            ? unknown
            : num.format(translationRemaining) + ' caracteres',
          time.format(nextMonth) + ' (mes UTC, contador local)',
          !translationEnabled
            ? 'Desactivada / falta configurar'
            : !translation
              ? 'Contador no disponible'
              : translationRemaining === 0
                ? 'Límite local alcanzado'
                : 'Disponible (según contador local)',
          cost('translation'),
        ],
      },
      {
        id: 'maps',
        cells: [
          'Google Maps / geocodificación',
          unknown,
          'Depende del SKU y proyecto',
          'No verificado',
          unknown,
          'Consultar proveedor',
          env.GOOGLE_MAPS_BROWSER_KEY || env.GOOGLE_MAPS_GEOCODING_KEY
            ? 'Configurada; consumo externo no medido'
            : 'Sin configurar',
          cost('maps'),
        ],
      },
      {
        id: 'oauth',
        cells: [
          'Google Login (OAuth)',
          unknown,
          'Consultar proveedor',
          'No medido',
          unknown,
          'No medido',
          env.GOOGLE_CLIENT_ID ? 'Configurada' : 'Sin configurar',
          'Sin datos de facturación',
        ],
      },
    ],
  };
}
