import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import worker from '../../dist/server/index.js';
import { combinar } from '../../src/onboarding/catalogo.mjs';
import { setup, origin, owner } from '../shop-fixture.mjs';

const draftPath = '/mis-tiendas/nueva/importar/borrador';
const importPage = '/mis-tiendas/nueva/importar';
const recoveryName = 'Descargar copia de recuperación';

async function fixture(t, intercept = async () => {}) {
  const { request, raw, env } = setup();
  env.STORE_CREATOR_EMAIL = owner;
  t.after(() => raw.close());
  const first = await request('/auth/google');
  const state = new URL(first.headers.get('Location')).searchParams.get('state');
  const login = await request(
    '/auth/google/callback?code=fixture&state=' + state,
    { headers: { Cookie: first.headers.getSetCookie()[0].split(';')[0] } },
    1_000_000,
    async () => ({ subject: 'round-four-recovery', email: owner }),
  );
  const cookie = login.headers
    .getSetCookie()
    .find((c) => c.startsWith('__Host-noctiva-merchant='))
    .split(';')[0];
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
  });
  t.after(() => browser.close());
  const context = await browser.newContext({
    locale: 'es-ES',
    viewport: { width: 390, height: 844 },
  });
  await context.route(origin + '/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const method = req.method();
    const headers = new Headers(await req.allHeaders());
    headers.set('Cookie', cookie);
    if (method === 'POST') headers.set('Origin', origin);
    if (method === 'POST' && url.pathname === draftPath) {
      const handled = await intercept(route, req.postDataJSON());
      if (handled) return;
    }
    const options = { method, headers, body: req.postDataBuffer() ?? undefined };
    const response =
      (await request(url.pathname + url.search, options)) ??
      (await worker.fetch(new Request(url, options), env));
    return route.fulfill({
      status: response.status,
      headers: Object.fromEntries(response.headers),
      body: Buffer.from(await response.arrayBuffer()),
    });
  });
  const read = async () => (await request(draftPath, { headers: { Cookie: cookie } })).json();
  const seed = async (value) => {
    const revision = (await read()).revision;
    const response = await request(draftPath, {
      method: 'POST',
      headers: { Cookie: cookie, Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ revision, value }),
    });
    assert.equal(response.status, 200, await response.clone().text());
    return response.json();
  };
  return { context, read, seed };
}

const makeDraft = () => {
  const base = combinar([]);
  return {
    ...base,
    tienda: { ...base.tienda, nombre: 'Borrador A', tipo: 'cocteleria' },
    plantilla: 'general',
    apariencia: { logo: '', cabecera: '', color: '', x: 50, y: 50 },
    pagos: {},
    confirmados: false,
    publicada: false,
    progressive: true,
    orderMode: 'full',
    idPublicacion: crypto.randomUUID(),
    editorPaso: 0,
  };
};

async function openDraft(page) {
  await page.goto(origin + importPage);
  await page.getByRole('button', { name: 'Continuar borrador guardado' }).click();
  await page.getByLabel('Nombre del comercio', { exact: true }).waitFor();
}

async function downloadRecovery(page) {
  const button = page.getByRole('button', { name: recoveryName });
  await button.waitFor({ timeout: 5000 });
  const downloaded = page.waitForEvent('download');
  await button.click();
  return JSON.parse(readFileSync(await (await downloaded).path(), 'utf8'));
}

function waitDraftSave(page, name, status) {
  return page.waitForResponse(
    (r) =>
      r.url().endsWith(draftPath) &&
      r.request().method() === 'POST' &&
      r.status() === status &&
      r.request().postDataJSON()?.value?.draft?.tienda?.nombre === name,
  );
}

test(
  'stale tab conflicts preserve failed draft and a distinct later recovery',
  { timeout: 60_000 },
  async (t) => {
    let page, staleTab;
    let rejectA = false,
      holdStale = true;
    let releaseStale;
    const staleGate = new Promise((resolve) => {
      releaseStale = resolve;
    });
    let failedSnapshot;
    const { context, seed, read } = await fixture(t, async (route, payload) => {
      const name = payload.value.draft?.tienda?.nombre;
      const source = route.request().frame().page();
      if (source === staleTab && holdStale) await staleGate;
      if (source === page && rejectA && name === 'Borrador A') {
        failedSnapshot = payload.value.draft;
        await route.fulfill({ status: 503, json: { error: 'Guardado A no aceptado' } });
        return true;
      }
    });
    const draft = makeDraft();
    await seed({ draft, capture: null, templateChoice: null });
    page = await context.newPage();
    staleTab = await context.newPage();
    try {
      await openDraft(page);
      await openDraft(staleTab);
      const name = page.getByLabel('Nombre del comercio', { exact: true });
      const save = page.getByRole('button', { name: 'Guardar borrador' });
      await name.fill('Borrador B');
      const acceptedB = waitDraftSave(page, 'Borrador B', 200);
      await save.click();
      await acceptedB;
      await page.getByText('Borrador guardado en tu cuenta.', { exact: true }).waitFor();
      rejectA = true;
      await name.fill('Borrador A');
      await save.click();
      assert.equal((await downloadRecovery(page)).tienda.nombre, 'Borrador A');
      assert.deepEqual(failedSnapshot, draft);
      assert.equal((await read()).value.draft.tienda.nombre, 'Borrador B');

      // The conflict in this tab must not discard the shared failed draft
      // even though its own cached server snapshot still equals A.
      const rejectedStale = waitDraftSave(staleTab, 'Borrador A', 409);
      holdStale = false;
      releaseStale();
      await rejectedStale;
      assert.equal((await downloadRecovery(staleTab)).tienda.nombre, 'Borrador A');

      // A distinct second failure must not overwrite the first recovery.
      await staleTab.getByLabel('Nombre del comercio', { exact: true }).fill('Borrador C');
      await staleTab.getByRole('button', { name: 'Guardar borrador' }).click();
      await staleTab
        .getByText('Borrador no sincronizado. Recarga para revisar la versión guardada.', {
          exact: true,
        })
        .first()
        .waitFor();
      const combined = await downloadRecovery(staleTab);
      assert.equal(combined.tienda.nombre, 'Borrador C');
      assert.deepEqual(
        combined.additionalDrafts.map((entry) => entry.tienda.nombre),
        ['Borrador A'],
      );

      // The explicitly accepted retry of A removes only A, not C.
      rejectA = false;
      await page.reload();
      await page.getByRole('button', { name: 'Continuar borrador guardado' }).click();
      await name.fill('Borrador A');
      const acceptedA = waitDraftSave(page, 'Borrador A', 200);
      await save.click();
      await acceptedA;
      await page.getByText('Borrador guardado en tu cuenta.', { exact: true }).waitFor();
      const remaining = await downloadRecovery(page);
      assert.equal(remaining.tienda.nombre, 'Borrador C');
      assert.equal(remaining.additionalDrafts, undefined);
      assert.equal((await read()).value.draft.tienda.nombre, 'Borrador A');
    } finally {
      releaseStale();
    }
  },
);

const capture = (texto) => ({
  version: 1,
  estado: 'text',
  origenFuente: 'web',
  url: '',
  texto,
  archivos: 0,
  web: false,
});

test(
  'legacy equal capture remains recoverable until explicit acceptance and coexists with newer pending',
  { timeout: 60_000 },
  async (t) => {
    const { context, seed, read } = await fixture(t);
    const remoteA = capture('Carta A');
    const { revision } = await seed({ draft: null, capture: remoteA, templateChoice: null });
    const page = await context.newPage();
    await page.goto(origin + importPage);
    const key = await page.evaluate(
      async () => (await (await fetch('/mis-tiendas/nueva/importar/modo')).json()).draftKey,
    );
    const legacyKey = 'pide-paga:alta-captura-sync:' + key;
    const pendingKey = 'pide-paga:alta-captura-pending:' + key;
    await page.evaluate(
      ({ legacyKey, revision, remoteA }) => {
        localStorage.setItem(legacyKey, JSON.stringify({ revision, value: remoteA }));
      },
      { legacyKey, revision, remoteA },
    );
    await page.reload();
    assert.deepEqual((await downloadRecovery(page)).capture, remoteA);
    // A concurrent server update may still make this equal content essential.
    const remoteB = capture('Carta B');
    await seed({ draft: null, capture: remoteB, templateChoice: null });
    await page.reload();
    assert.deepEqual((await downloadRecovery(page)).capture, remoteA);
    const input = page.getByRole('textbox', { name: 'Texto de tu carta' });
    assert.equal(await input.inputValue(), 'Carta B');
    await input.fill('Carta A');
    await page.getByRole('button', { name: 'Guardar y continuar después' }).click();
    await page.locator('#draft-recovery').waitFor({ state: 'detached' });

    // Migration cannot overwrite a distinct, newer pending generation.
    const current = await read();
    const pending = {
      revision: current.revision,
      generation: crypto.randomUUID(),
      value: capture('Carta más reciente'),
    };
    await page.evaluate(
      ({ legacyKey, pendingKey, pending, revision, remoteA }) => {
        localStorage.setItem(legacyKey, JSON.stringify({ revision, value: remoteA }));
        localStorage.setItem(pendingKey, JSON.stringify(pending));
      },
      { legacyKey, pendingKey, pending, revision: current.revision, remoteA },
    );
    await page.reload();
    const recovered = await downloadRecovery(page);
    assert.deepEqual(recovered.capture, pending.value);
    assert.deepEqual(recovered.additionalCaptures, [remoteA]);
    const migratedPending = await page.evaluate((key) => {
      if (localStorage.getItem(key)) return null;
      const migrated = Object.keys(localStorage).find((candidate) =>
        candidate.startsWith(key + ':'),
      );
      return migrated ? JSON.parse(localStorage.getItem(migrated)) : null;
    }, pendingKey);
    assert.deepEqual(migratedPending?.value, pending.value);
    assert.equal(migratedPending.revision, pending.revision);
    assert.ok(migratedPending.generation);

    // A corrupt legacy entry must not hide separately stored valid copies.
    await page.evaluate((key) => localStorage.setItem(key, 'invalid JSON'), legacyKey);
    await page.reload();
    const afterCorruption = await downloadRecovery(page);
    assert.deepEqual(afterCorruption.capture, pending.value);
    assert.deepEqual(afterCorruption.additionalCaptures, [remoteA]);
    assert.equal(
      await page.evaluate((key) => localStorage.getItem(key), legacyKey),
      'invalid JSON',
    );
  },
);

test(
  'invalid opening day follows the selected six interface languages',
  { timeout: 60_000 },
  async (t) => {
    const { context, seed } = await fixture(t);
    await seed({ draft: makeDraft(), capture: null, templateChoice: null });
    const page = await context.newPage();
    await openDraft(page);
    const hours = page.locator('details[data-commerce-section="hours"]');
    const names = [
      ['en', 'Confirm opening hours', 'Check the opening hours. Monday'],
      ['fr', 'Confirmer les horaires', 'Vérifiez les horaires. lundi'],
      ['de', 'Öffnungszeiten bestätigen', 'Prüfe die Öffnungszeiten. Montag'],
      ['nl', 'Openingstijden bevestigen', 'Controleer de openingstijden. maandag'],
      ['ca', 'Confirmar horari', 'Revisa l’horari d’obertura. dilluns'],
      ['es', 'Confirmar horario', 'Revisa el horario de apertura. lunes'],
    ];
    for (const [language, button, expected] of names) {
      await page.getByRole('combobox', { name: 'Idioma / Language' }).selectOption(language);
      if (!(await hours.evaluate((el) => el.open))) await hours.locator('summary').click();
      await hours.locator('input').first().fill('99:99-10:00');
      await hours.getByRole('button', { name: button, exact: true }).click();
      assert.equal(await page.locator('#mensaje').innerText(), expected);
    }
  },
);

test(
  'distinct tab captures and later equal generations survive acknowledgements independently',
  { timeout: 60_000 },
  async (t) => {
    let first, second, third;
    let rejectFirst = true;
    let rejectSecond = true;
    let rejectThird = true;
    let holdFirst = false;
    let signalFirst, releaseFirst;
    const firstArrived = new Promise((resolve) => {
      signalFirst = resolve;
    });
    const firstGate = new Promise((resolve) => {
      releaseFirst = resolve;
    });
    const { context, seed, read } = await fixture(t, async (route, payload) => {
      const source = route.request().frame().page();
      const text = payload.value.capture?.texto;
      if (source === first && holdFirst && text === 'Primera carta') {
        signalFirst();
        await firstGate;
      }
      if (
        (source === first && rejectFirst && text === 'Primera carta') ||
        (source === second && rejectSecond && text === 'Segunda carta') ||
        (source === third && rejectThird && text === 'Primera carta')
      ) {
        await route.fulfill({ status: 503, json: { error: 'Captura no aceptada' } });
        return true;
      }
    });
    const a = capture('Primera carta');
    const b = capture('Segunda carta');
    await seed({ draft: null, capture: capture('Carta remota'), templateChoice: null });
    first = await context.newPage();
    second = await context.newPage();
    third = await context.newPage();
    const input = (page) => page.getByRole('textbox', { name: 'Texto de tu carta' });
    const save = (page) => page.getByRole('button', { name: 'Guardar y continuar después' });
    const failCapture = async (page, value) => {
      await input(page).fill(value.texto);
      await save(page).click();
      await page.getByText('Captura no aceptada', { exact: true }).first().waitFor();
    };
    const saveCapture = async (page, value) => {
      await input(page).fill(value.texto);
      const accepted = page.waitForResponse(
        (r) =>
          r.url().endsWith(draftPath) &&
          r.request().method() === 'POST' &&
          r.ok() &&
          r.request().postDataJSON().value.capture?.texto === value.texto,
      );
      await save(page).click();
      await accepted;
      await page.getByText('Sincronizado', { exact: true }).first().waitFor();
    };
    try {
      await first.goto(origin + importPage);
      await second.goto(origin + importPage);
      await third.goto(origin + importPage);
      await failCapture(first, a);
      await failCapture(second, b);
      const both = await downloadRecovery(second);
      assert.deepEqual(both.capture, b);
      assert.deepEqual(both.additionalCaptures, [a]);

      // A matching generation written by another tab AFTER the request starts
      // must not be deleted merely because the accepted content is identical.
      rejectFirst = false;
      holdFirst = true;
      await input(first).fill(a.texto);
      await save(first).click();
      await firstArrived;
      await failCapture(third, a);
      holdFirst = false;
      releaseFirst();
      await first.getByText('Sincronizado', { exact: true }).first().waitFor();
      assert.equal((await read()).value.capture.texto, a.texto);
      await first.reload();
      const remaining = await downloadRecovery(first);
      assert.deepEqual(remaining.capture, a);
      assert.deepEqual(remaining.additionalCaptures, [b]);

      // Retrying B removes only B. Explicitly retrying A finally clears A.
      rejectSecond = false;
      await second.reload();
      await saveCapture(second, b);
      assert.deepEqual((await downloadRecovery(second)).capture, a);
      rejectThird = false;
      await third.reload();
      await saveCapture(third, a);
      await third.locator('#draft-recovery').waitFor({ state: 'detached' });
    } finally {
      releaseFirst();
    }
  },
);

test(
  'download retains displayed draft and captures if a storage read later fails',
  { timeout: 60_000 },
  async (t) => {
    let rejectSave = false;
    const { context, seed } = await fixture(t, async (route) => {
      if (!rejectSave) return false;
      await route.fulfill({ status: 503, json: { error: 'Guardado no aceptado' } });
      return true;
    });
    const draft = makeDraft();
    const first = capture('Carta pendiente');
    const second = capture('Otra carta pendiente');
    const { revision } = await seed({ draft: null, capture: null, templateChoice: null });
    const page = await context.newPage();
    await page.goto(origin + importPage);
    const key = await page.evaluate(
      async () => (await (await fetch('/mis-tiendas/nueva/importar/modo')).json()).draftKey,
    );
    const firstKey = 'pide-paga:alta-captura-pending:' + key + ':test-first';
    const secondKey = 'pide-paga:alta-captura-pending:' + key + ':test-second';
    await page.evaluate(
      ({ key, firstKey, secondKey, revision, draft, first, second }) => {
        localStorage.setItem(
          firstKey,
          JSON.stringify({
            revision,
            generation: 'test-first',
            updatedAt: 2,
            value: first,
          }),
        );
        localStorage.setItem(
          secondKey,
          JSON.stringify({
            revision,
            generation: 'test-second',
            updatedAt: 1,
            value: second,
          }),
        );
        return new Promise((resolve, reject) => {
          const open = indexedDB.open('pide-paga-alta-comercio', 1);
          open.onupgradeneeded = () => open.result.createObjectStore('tienda');
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const db = open.result;
            const tx = db.transaction('tienda', 'readwrite');
            tx.objectStore('tienda').put({ ...draft, localRecovery: true }, key + ':recovery');
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
            tx.onabort = tx.onerror = () => {
              db.close();
              reject(tx.error);
            };
          };
        });
      },
      { key, firstKey, secondKey, revision, draft, first, second },
    );
    await page.reload();
    const displayed = await downloadRecovery(page);
    assert.deepEqual(displayed, {
      ...draft,
      localRecovery: true,
      capture: first,
      additionalCaptures: [second],
    });

    // One storage key becomes temporarily inaccessible after the panel appears.
    // IndexedDB and the other capture are still readable: a partial result is
    // not a successful strict read and must fall back to the full shown copy.
    await page.evaluate((blockedKey) => {
      const getItem = Storage.prototype.getItem;
      Storage.prototype.getItem = function (key) {
        if (key === blockedKey) throw new DOMException('Read blocked', 'SecurityError');
        return getItem.call(this, key);
      };
    }, firstKey);
    assert.deepEqual(await downloadRecovery(page), displayed);

    // An intervening save failure refreshes the panel while one capture is
    // unreadable. It must not replace the last complete backup with a subset.
    rejectSave = true;
    const save = page.getByRole('button', { name: 'Guardar y continuar después' });
    await save.click();
    await page.getByText('No se pudo guardar. Vuelve a intentarlo.', { exact: true }).waitFor();
    assert.deepEqual(await downloadRecovery(page), displayed);
    const warning = page.locator('#draft-recovery-read-error');
    await warning.waitFor();
    assert.match(await warning.innerText(), /Una copia anterior podría no incluir/);
    await page.getByRole('combobox', { name: 'Idioma / Language' }).selectOption('en');
    assert.match(await warning.innerText(), /An earlier copy may not include/);
    await page.getByRole('combobox', { name: 'Idioma / Language' }).selectOption('es');

    // With no earlier complete read (another tab), a partial copy must not
    // be offered. Restore access and retry; all original captures return.
    const unreadable = await context.newPage();
    await unreadable.addInitScript((blockedKey) => {
      const original = Storage.prototype.getItem;
      window.restoreRecoveryRead = () => {
        Storage.prototype.getItem = original;
      };
      Storage.prototype.getItem = function (key) {
        if (key === blockedKey) throw new DOMException('Read blocked', 'SecurityError');
        return original.call(this, key);
      };
    }, firstKey);
    await unreadable.goto(origin + importPage);
    await unreadable.locator('#draft-recovery-read-error').waitFor();
    assert.equal(await unreadable.getByRole('button', { name: recoveryName }).count(), 0);
    await unreadable.evaluate(() => window.restoreRecoveryRead());
    await unreadable.getByRole('button', { name: 'Reintentar lectura' }).click();
    const latest = await downloadRecovery(unreadable);
    const values = [latest.capture, ...latest.additionalCaptures];
    assert.ok(values.some((value) => value.texto === first.texto));
    assert.ok(values.some((value) => value.texto === second.texto));
    assert.equal(await unreadable.locator('#draft-recovery-read-error').count(), 0);
  },
);
