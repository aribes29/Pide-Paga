export type VerifiedIdentity = Readonly<{ subject: string; email: string }>;
export type AuthorizedStore = Readonly<{
  slug: string;
  name: string;
  accessRole?: 'owner' | 'staff';
}>;
export type MerchantSessionWrite = Readonly<{
  invitedStore?: string;
  bootstrapCreator?: boolean;
  verifiedEmail?: string;
  subject: string;
  tokenHash: string;
  previousTokenHash?: string;
  now: number;
  idleExpiresAt: number;
  idleDurationMs: number;
  absoluteExpiresAt: number;
}>;

export interface MerchantSessions {
  openForMember(record: MerchantSessionWrite): Promise<boolean>;
  listBySession(tokenHash: string, now: number): Promise<readonly AuthorizedStore[] | null>;
  revoke(tokenHash: string): Promise<void>;
}

export type SessionTokenIssuer = Readonly<{
  issue(): Promise<Readonly<{ value: string; hash: string }>>;
  hashPrevious(): Promise<string | undefined>;
}>;

const minute = 60_000;

export async function openMerchantSession(
  input: Readonly<{
    identity: VerifiedIdentity;
    ownerEmail?: string;
    creatorEmail?: string;
    pilotStoreSlug: string;
    now: number;
    idleMinutes?: number;
    absoluteMinutes?: number;
  }>,
  deps: Readonly<{ sessions: Pick<MerchantSessions, 'openForMember'>; tokens: SessionTokenIssuer }>,
): Promise<Readonly<{ status: 'denied' }> | Readonly<{ status: 'opened'; token: string }>> {
  const token = await deps.tokens.issue();
  const idleDurationMs = (input.idleMinutes ?? 30) * minute;
  const allowed = await deps.sessions.openForMember({
    invitedStore: input.identity.email === input.ownerEmail ? input.pilotStoreSlug : undefined,
    ...(input.identity.email === input.creatorEmail ? { bootstrapCreator: true } : {}),
    subject: input.identity.subject,
    verifiedEmail: input.identity.email,
    tokenHash: token.hash,
    previousTokenHash: await deps.tokens.hashPrevious(),
    now: input.now,
    idleDurationMs,
    idleExpiresAt: input.now + idleDurationMs,
    absoluteExpiresAt: input.now + (input.absoluteMinutes ?? 480) * minute,
  });
  return allowed ? { status: 'opened', token: token.value } : { status: 'denied' };
}
