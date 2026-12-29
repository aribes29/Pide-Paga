import assert from 'node:assert/strict';

/** Shared editor shell, checked through actual onboarding navigation and reloads. */
export async function assertEditorShell(page, step) {
  const view = page.locator('#edicion[data-review-step="' + step + '"]');
  await view.waitFor();
  const result = await view.evaluate((element) => {
    const progress = element.querySelector('progress');
    const assets = [
      'link[rel=stylesheet][href*="/importar/estilos.css"]',
      'script[src*="/importar/app.js"]',
    ].map((selector) =>
      new URL(
        document.querySelector(selector).href || document.querySelector(selector).src,
      ).searchParams.get('v'),
    );
    return {
      assets,
      background: getComputedStyle(element).backgroundColor,
      night: document.body.classList.contains('asistente-noche'),
      stages: element.querySelectorAll('.asistente-etapas li').length,
      progress: progress.value,
      fill:
        progress.getBoundingClientRect().width /
        progress.parentElement.getBoundingClientRect().width,
      heading: getComputedStyle(element.querySelector('.titulo h1')).fontFamily,
      width: document.documentElement.scrollWidth,
      viewport: innerWidth,
    };
  });
  assert.match(result.assets[0], /^[a-f0-9]{16}$/);
  assert.equal(result.assets[0], result.assets[1]);
  assert.equal(result.background, result.night ? 'rgb(246, 234, 213)' : 'rgb(255, 253, 248)');
  assert.equal(result.stages, 4);
  assert.equal(result.progress, step === 'confirmacion' ? 4 : step === 'aspecto' ? 3 : 2);
  assert.ok(result.fill > 0.95);
  assert.match(result.heading, /Segoe UI/);
  assert.ok(result.width <= result.viewport, JSON.stringify(result));
}
