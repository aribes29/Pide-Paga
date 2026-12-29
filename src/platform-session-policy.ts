import type { Database } from './d1.js';

export const sessionKinds = ['customer', 'remembered', 'merchant'] as const;
export type SessionKind = (typeof sessionKinds)[number];
export type SessionPolicy = Readonly<{
  kind: SessionKind;
  idle_minutes: number;
  absolute_minutes: number;
  poll_seconds: number;
}>;
export const sessionPolicyDefaults: Record<SessionKind, SessionPolicy> = {
  customer: { kind: 'customer', idle_minutes: 120, absolute_minutes: 1440, poll_seconds: 600 },
  remembered: {
    kind: 'remembered',
    idle_minutes: 11520,
    absolute_minutes: 43200,
    poll_seconds: 600,
  },
  merchant: { kind: 'merchant', idle_minutes: 30, absolute_minutes: 480, poll_seconds: 5 },
};
export const sessionPolicyBounds = (kind: SessionKind) => ({
  maxMinutes: kind === 'merchant' ? 1440 : kind === 'customer' ? 10080 : 43200,
  minPoll: kind === 'merchant' ? 5 : 60,
  maxPoll: kind === 'merchant' ? 60 : 1800,
});
export const isSessionKind = (value: string): value is SessionKind =>
  sessionKinds.some((kind) => kind === value);

export function validSessionPolicy(policy: SessionPolicy) {
  const { maxMinutes, minPoll, maxPoll } = sessionPolicyBounds(policy.kind);
  return (
    Number.isSafeInteger(policy.idle_minutes) &&
    policy.idle_minutes >= 1 &&
    policy.idle_minutes <= policy.absolute_minutes &&
    Number.isSafeInteger(policy.absolute_minutes) &&
    policy.absolute_minutes <= maxMinutes &&
    Number.isSafeInteger(policy.poll_seconds) &&
    policy.poll_seconds >= minPoll &&
    policy.poll_seconds <= maxPoll
  );
}

export async function platformSessionPolicy(
  db: Database,
  kind: SessionKind,
): Promise<SessionPolicy> {
  const stored = await db
    .prepare(
      'SELECT kind,idle_minutes,absolute_minutes,poll_seconds FROM platform_session_policies WHERE kind=?',
    )
    .bind(kind)
    .first<SessionPolicy>();
  return stored && validSessionPolicy(stored) ? stored : sessionPolicyDefaults[kind];
}

export async function platformSessionPolicies(db: Database): Promise<SessionPolicy[]> {
  const { results } = await db
    .prepare(
      'SELECT kind,idle_minutes,absolute_minutes,poll_seconds FROM platform_session_policies',
    )
    .bind()
    .all<SessionPolicy>();
  return sessionKinds.map((kind) => {
    const row = results.find((policy) => policy.kind === kind);
    return row && validSessionPolicy(row) ? row : sessionPolicyDefaults[kind];
  });
}
