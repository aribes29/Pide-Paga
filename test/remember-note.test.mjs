import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { route } from '../dist/server/index.js';

test('la opción Recordarme solo aparece en Cliente y se aplica a su acceso de Google', async () => {
  class Element {
    hidden = false;
    listeners = new Map();
    addEventListener(name, fn) {
      this.listeners.set(name, fn);
    }
    change() {
      this.listeners.get('change')();
    }
  }
  const remember = Object.assign(new Element(), { checked: false });
  const link = new Element();
  const elements = { '#remember': remember, '#google-client-link': link };
  const script = await (await route(new Request('https://demo.test/demo.js'), {})).text();
  runInNewContext(script, {
    document: { querySelector: (id) => elements[id] },
    window: new Element(),
  });
  assert.equal(link.href, '/auth/google?modo=cliente');
  remember.checked = true;
  remember.change();
  assert.equal(link.href, '/auth/google?modo=cliente&recordar=1');
  remember.checked = false;
  remember.change();
  assert.equal(link.href, '/auth/google?modo=cliente');
  const html = await (await route(new Request('https://demo.test/'), {})).text();
  assert.match(
    html,
    /Soy cliente[\s\S]*id="remember"[\s\S]*Soy una tienda[\s\S]*href="\/mis-tiendas"/,
  );
});
