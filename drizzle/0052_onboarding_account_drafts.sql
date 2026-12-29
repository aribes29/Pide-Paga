CREATE TABLE onboarding_account_drafts (
  subject TEXT PRIMARY KEY NOT NULL,
  revision INTEGER NOT NULL CHECK(revision>0),
  attempt TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE onboarding_account_draft_parts (
  subject TEXT NOT NULL REFERENCES onboarding_account_drafts(subject) ON DELETE CASCADE,
  ordinal INTEGER NOT NULL CHECK(ordinal>=0 AND ordinal<64),
  payload TEXT NOT NULL CHECK(length(payload)<=250001),
  PRIMARY KEY(subject,ordinal)
);
