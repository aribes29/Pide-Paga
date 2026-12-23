import { languageAssets, languageSelector } from './language.js';
import { platformThemeLink, platformThemeButton } from './platform-theme.js';
import { noticeAssets } from './platform-notices.js';
import { brandWordmark, faviconLink } from './brand.js';
import { entryArt, entryIcons } from './platform-entry-art.js';
import { platformEntryCss } from './platform-entry-css.js';

export const page = `<!doctype html>
<html lang="es" class="platform-skin"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Pide-Paga · Plataforma de pedidos</title>${faviconLink}${noticeAssets}${languageAssets}<link rel="stylesheet" href="/demo.css">${platformThemeLink}<script type="module" src="/demo.js"></script>
<body class="entry-page">
<header class="entry-header" id="inicio">
  <a class="entry-logo" href="/" aria-label="Pide-Paga, inicio">${brandWordmark}<small data-i18n="ENCUENTRA · PIDE · RECOGE">ENCUENTRA · PIDE · RECOGE</small></a>
  <nav aria-label="Navegación principal" data-i18n-aria-label="Navegación principal"><a href="/" aria-current="page" data-i18n="Inicio">Inicio</a><a href="#como-funciona" data-i18n="Cómo funciona">Cómo funciona</a><a href="#para-tiendas" data-i18n="Para tiendas">Para tiendas</a><a href="#ayuda" data-i18n="Ayuda">Ayuda</a>${languageSelector}${platformThemeButton}</nav>
</header>
<main class="platform-entry">
  <div class="entry-decor" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
  <div class="entry-intro"><span class="entry-eyebrow" data-i18n="TU PLATAFORMA DE PEDIDOS">TU PLATAFORMA DE PEDIDOS</span><h1><span data-i18n="Pedir en tus tiendas">Pedir en tus tiendas</span> <em data-i18n="favoritas">favoritas</em></h1><p data-i18n="Elige cómo quieres entrar">Elige cómo quieres entrar</p></div>
  <div class="entry-choices" id="elegir-acceso" tabindex="-1">
    <section class="entry-card entry-card-customer" aria-labelledby="entry-client">
      <span class="entry-badge" data-i18n="Para ti">Para ti</span>
      <div class="entry-title"><span class="entry-icon">${entryIcons.search}</span><h2 id="entry-client"><span data-i18n="Soy cliente">Soy cliente</span><span data-i18n="quiero pedir">quiero pedir</span></h2></div>
      <div class="entry-card-body"><p data-i18n="Encuentra tus tiendas y haz tu pedido para recogerlo o recibirlo, según lo que ofrezcan.">Encuentra tus tiendas y haz tu pedido para recogerlo o recibirlo, según lo que ofrezcan.</p>${entryArt.basket}</div>
      <a id="google-client-link" class="google-link" href="/auth/google?modo=cliente" aria-label="Buscar tiendas · Continuar con Google"><span data-i18n="Buscar tiendas">Buscar tiendas</span> ${entryIcons.arrow}</a>
      <div class="entry-card-foot"><label class="check" for="remember"><input id="remember" type="checkbox" aria-describedby="remember-note"><span data-i18n="Recordarme en este dispositivo">Recordarme en este dispositivo</span></label>
        <details class="entry-remember"><summary aria-label="Información sobre Recordarme">?</summary><p id="remember-note" data-i18n="Mantén el acceso durante 8 días sin actividad (máximo 30 días). Evita esta opción en dispositivos compartidos.">Mantén el acceso durante 8 días sin actividad (máximo 30 días). Evita esta opción en dispositivos compartidos.</p></details></div>
    </section>
    <section class="entry-card entry-card-shop" aria-labelledby="entry-shop">
      <span class="entry-badge" data-i18n="Para tu negocio">Para tu negocio</span>
      <div class="entry-title"><span class="entry-icon">${entryIcons.shop}</span><h2 id="entry-shop"><span data-i18n="Soy una tienda">Soy una tienda</span><span data-i18n="quiero gestionar">quiero gestionar</span></h2></div>
      <div class="entry-card-body"><p data-i18n="Administra tu carta, pedidos e inventario desde un solo lugar.">Administra tu carta, pedidos e inventario desde un solo lugar.</p>${entryArt.store}</div>
      <a class="google-link" href="/mis-tiendas"><span data-i18n="Entrar a mis tiendas">Entrar a mis tiendas</span> ${entryIcons.arrow}</a>
      <p class="entry-card-foot">${entryIcons.lock} <span data-i18n="Acceso seguro para comercios">Acceso seguro para comercios</span></p>
    </section>
  </div>
  <a id="para-tiendas" class="entry-onboarding" href="/mis-tiendas/nueva/importar">
    <span class="entry-spark">${entryIcons.spark}</span><span><strong data-i18n="Alta de tienda con IA">Alta de tienda con IA</strong><br><span data-i18n="subiendo tu carta">subiendo tu carta</span></span>
    <small data-i18n="Sube una foto y revisa el menú antes de publicar">Sube una foto y revisa el menú antes de publicar</small>${entryIcons.arrow}
  </a>
</main>
<footer class="entry-footer" id="ayuda">
  <span>© Pide-Paga</span>
  <details id="como-funciona"><summary data-i18n="Cómo funciona y ayuda">Cómo funciona y ayuda</summary><p data-i18n="Entra con Google para pedir o gestionar tu tienda. Cada comercio indica cómo entrega y hasta dónde llega.">Entra con Google para pedir o gestionar tu tienda. Cada comercio indica cómo entrega y hasta dónde llega.</p></details>
</footer></body></html>`;
export const style =
  `*{box-sizing:border-box}[hidden]{display:none!important}.google-link{display:inline-block;padding:10px 14px;background:#18342b;color:white;border-radius:6px;margin-top:12px}body{display:grid;place-items:center;min-height:100vh;margin:0;padding:16px;background:#f1eee5;color:#18342b;font:16px/1.5 system-ui,sans-serif}main{width:min(100%,36rem);padding:clamp(20px,7vw,48px);background:#fffaf0;border:1px solid #e1dbcc;border-radius:20px}.brand{font-size:clamp(2.6rem,10vw,4.5rem);letter-spacing:-.04em}.store-list{list-style:none;padding:0;margin:0 0 1.5rem}h1{font:2.5rem/1.05 Georgia,serif;margin:12px 0}.eyebrow{letter-spacing:.13em;font-weight:800;font-size:.73rem}.check{display:flex;align-items:center;gap:8px;margin-top:16px}select,button{padding:9px 12px;border:1px solid #18342b;border-radius:6px;color:#18342b;background:white;font:inherit}.buttons{display:flex;flex-wrap:wrap;gap:8px}button:enabled{cursor:pointer}button:disabled{opacity:.55}button#login{background:#18342b;color:white}#session-status{padding:12px;background:#e8eddd;border-radius:8px}.notice,#remember-note{font-size:.875rem}.store-list-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.platform-wordmark{display:inline-flex;align-items:center;gap:.45em;font:850 1.65rem/1.1 system-ui,sans-serif;letter-spacing:-.05em;white-space:nowrap;margin:0 0 .65rem}.platform-wordmark svg{flex:none;width:1.38em;height:1.38em}.platform-wordmark .brand-accent{color:#5931bc}.brand>.platform-wordmark{font-size:clamp(2rem,8vw,3.8rem);margin:0}.create-store-link{display:inline-flex;margin-inline-start:auto;align-items:center;gap:8px;color:#18342b;font-weight:650;min-height:44px;text-decoration:none}.create-store-link:hover .create-store-label{text-decoration:underline;text-underline-offset:.2em}.create-store-link:focus-visible{outline:2px solid #6135e8;outline-offset:3px;border-radius:6px}.create-store-glyph{display:grid;place-items:center;flex:none;background:#6135e8;color:white;border-radius:8px;width:44px;height:44px}.create-store-glyph svg{width:24px;height:24px}.create-store-form{display:grid;gap:12px;margin:16px 0}.create-store-form input{font:inherit;padding:9px 12px;border:1px solid #18342b;border-radius:6px;width:100%}` +
  platformEntryCss;
