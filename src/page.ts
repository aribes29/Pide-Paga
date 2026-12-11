export const page = `<!doctype html>
<html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Pide-Paga · Plataforma de pedidos</title><link rel="stylesheet" href="/demo.css"><script type="module" src="/demo.js"></script>
<main><p class="eyebrow">PLATAFORMA DE PEDIDOS</p><h1 class="brand">Pide-Paga</h1>
<p>Elige si quieres probar el acceso como cliente o entrar en las tiendas que gestionas.</p>
<label for="role">Tipo de acceso</label><select id="role"><option value="client">Cliente</option><option value="store">Tienda</option></select>
<label class="check" for="remember"><input id="remember" type="checkbox" aria-describedby="remember-note">Recordarme en este dispositivo</label>
<p id="remember-note">Usa una cookie de acceso durante 8 días sin actividad (máximo 30 días antes de volver a entrar). No se recomienda en dispositivos compartidos.</p>
<section id="google-client"><a id="google-client-link" class="google-link" href="/auth/google?modo=cliente">Continuar con Google</a></section>
<section id="google-store" hidden><a class="google-link" href="/auth/google">Continuar con Google</a><p>Solo para cuentas autorizadas por la tienda.</p></section>
<noscript><p><a href="/auth/google">Acceso de tienda con Google</a></p></noscript>
<p class="notice">Puedes probar el carrito. No hay pedidos, pagos, publicidad ni analítica.</p>
</main></html>`;
export const style = `*{box-sizing:border-box}[hidden]{display:none!important}.google-link{display:inline-block;padding:10px 14px;background:#18342b;color:white;border-radius:6px;margin-top:12px}body{display:grid;place-items:center;min-height:100vh;margin:0;padding:16px;background:#f1eee5;color:#18342b;font:16px/1.5 system-ui,sans-serif}main{width:min(100%,36rem);padding:clamp(20px,7vw,48px);background:#fffaf0;border:1px solid #e1dbcc;border-radius:20px}.brand{font-size:clamp(2.6rem,10vw,4.5rem);letter-spacing:-.04em}.store-list{list-style:none;padding:0;margin:0 0 1.5rem}h1{font:2.5rem/1.05 Georgia,serif;margin:12px 0}.eyebrow{letter-spacing:.13em;font-weight:800;font-size:.73rem}.check{display:flex;align-items:center;gap:8px;margin-top:16px}select,button{padding:9px 12px;border:1px solid #18342b;border-radius:6px;color:#18342b;background:white;font:inherit}.buttons{display:flex;flex-wrap:wrap;gap:8px}button:enabled{cursor:pointer}button:disabled{opacity:.55}button#login{background:#18342b;color:white}#session-status{padding:12px;background:#e8eddd;border-radius:8px}.notice,#remember-note{font-size:.875rem}`;
