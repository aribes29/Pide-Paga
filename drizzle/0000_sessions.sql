CREATE TABLE demo_sessions (token_hash TEXT PRIMARY KEY NOT NULL, role TEXT NOT NULL CHECK (role IN ('client','store')), remembered INTEGER NOT NULL CHECK (remembered IN (0,1)), idle INTEGER NOT NULL, absolute INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX demo_sessions_idle ON demo_sessions(idle);
