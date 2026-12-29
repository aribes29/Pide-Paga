import assert from 'node:assert/strict';

// Check the actual rendered control, not the label, so native keyboard and form behavior stay intact.
export async function assertMethodSwitch(control, state) {
  const actual = await control.evaluate((input) => {
    const style = getComputedStyle(input);
    const thumb = getComputedStyle(input, '::before');
    const { width, height } = input.getBoundingClientRect();
    return {
      type: input.type,
      checked: input.checked,
      disabled: input.disabled,
      appearance: style.appearance,
      background: style.backgroundColor,
      pattern: style.backgroundImage,
      cursor: style.cursor,
      border: style.borderStyle,
      thumbLeft: thumb.left,
      thumbRight: thumb.right,
      width,
      height,
    };
  });
  assert.equal(actual.type, 'checkbox');
  assert.equal(actual.checked, state === 'on');
  assert.equal(actual.disabled, state === 'disabled');
  assert.equal(actual.appearance, 'none');
  assert.ok(actual.width >= 42 && actual.height >= 26, JSON.stringify(actual));
  if (state === 'disabled') {
    assert.equal(actual.cursor, 'not-allowed');
    assert.equal(actual.border, 'dashed');
    assert.match(actual.pattern, /repeating-linear-gradient/);
  } else {
    assert.equal(actual.cursor, 'pointer');
    assert.equal(actual.border, 'solid');
    assert.equal(actual.pattern, 'none');
    assert.equal(actual.background, state === 'on' ? 'rgb(85, 120, 77)' : 'rgb(217, 206, 199)');
    assert.equal(state === 'on' ? actual.thumbRight : actual.thumbLeft, '4px');
  }
}
