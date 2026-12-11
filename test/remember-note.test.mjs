import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { route } from '../dist/server/index.js';

test('la opción Recordarme solo aparece en Cliente y se aplica a su acceso de Google', async () => {
  class Element {
    hidden = false;
    listeners = new Map();
    addEventListener(name, fn) { this.listeners.set(name, fn); }
    change() { this.listeners.get('change')(); }
  }
  const role = Object.assign(new Element(),{value:'client'});
  const remember = Object.assign(new Element(),{checked:false});
  const note = new Element(), label = new Element(), merchant = new Element(), customer=new Element(), link=new Element();
  const elements={'#role':role,'#remember-note':note,'#remember':remember,'label[for="remember"]':label,
    '#google-store':merchant,'#google-client':customer,'#google-client-link':link};
  const script=await (await route(new Request('https://demo.test/demo.js'),{})).text();
  runInNewContext(script,{document:{querySelector:id=>elements[id]},window:new Element()});
  assert.equal(note.hidden,false);
  assert.equal(remember.disabled,false);
  assert.equal(link.href,'/auth/google?modo=cliente');
  remember.checked=true;remember.change();
  assert.equal(link.href,'/auth/google?modo=cliente&recordar=1');
  role.value='store';role.change();
  assert.equal(note.hidden,true);
  assert.equal(label.hidden,true);assert.equal(merchant.hidden,false);assert.equal(customer.hidden,true);
  assert.equal(remember.disabled,true);assert.equal(remember.checked,false);
  role.value='client';role.change();
  assert.equal(note.hidden,false);assert.equal(remember.disabled,false);assert.equal(customer.hidden,false);
});
