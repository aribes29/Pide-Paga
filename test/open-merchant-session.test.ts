import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openMerchantSession } from '../src/application/open-merchant-session.ts';
import type { MerchantSessionWrite } from '../src/application/open-merchant-session.ts';

const invited = {
  identity: { subject: 'verified-subject', email: 'owner@example.test' },
  ownerEmail: 'owner@example.test',
  pilotStoreSlug: 'noctiva',
  now: 1_000,
};
const tokens = {
  async issue() {
    return { value: 'public-session-token', hash: 'stored-hash' };
  },
  async hashPrevious() {
    return 'obsolete-hash';
  },
};

test('otra identidad puede entrar si ya es miembro, pero nunca reclama la invitación NOCTIVA', async () => {
  const result = await openMerchantSession(
    {
      ...invited,
      identity: { ...invited.identity, email: 'other@example.test' },
    },
    {
      sessions: {
        async openForMember(record) {
          assert.equal(record.invitedStore, undefined);
          return true;
        },
      },
      tokens,
    },
  );
  assert.equal(result.status, 'opened');
});

test('la sesión autorizada tiene plazos explícitos y no persiste el token en claro', async () => {
  const records: MerchantSessionWrite[] = [];
  const result = await openMerchantSession(invited, {
    sessions: {
      async openForMember(record) {
        records.push(record);
        return true;
      },
    },
    tokens,
  });
  assert.deepEqual(result, { status: 'opened', token: 'public-session-token' });
  assert.deepEqual(records, [
    {
      invitedStore: 'noctiva',
      subject: 'verified-subject',
      verifiedEmail: 'owner@example.test',
      tokenHash: 'stored-hash',
      previousTokenHash: 'obsolete-hash',
      now: 1_000,
      idleDurationMs: 1_800_000,
      idleExpiresAt: 1_801_000,
      absoluteExpiresAt: 28_801_000,
    },
  ]);
});

test('si la persistencia no confirma la membresía, no se entrega el token', async () => {
  const result = await openMerchantSession(invited, {
    sessions: {
      async openForMember() {
        return false;
      },
    },
    tokens,
  });
  assert.deepEqual(result, { status: 'denied' });
});
