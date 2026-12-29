-- Free-only Workers AI accounting. Audio and transcripts never enter this ledger.
CREATE TABLE IF NOT EXISTS voice_transcription_reservations (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  day_start INTEGER NOT NULL,
  actor_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  audio_ms INTEGER NOT NULL CHECK(audio_ms BETWEEN 1 AND 30000),
  reserved_neurons INTEGER NOT NULL CHECK(reserved_neurons = 47)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS voice_transcription_account_day
  ON voice_transcription_reservations(account_id, day_start);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS voice_transcription_actor_day
  ON voice_transcription_reservations(account_id, day_start, actor_hash, created_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS voice_transcription_daily_blocks (
  account_id TEXT NOT NULL,
  day_start INTEGER NOT NULL,
  PRIMARY KEY(account_id, day_start)
);
