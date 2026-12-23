export const noticeAssets =
  '<link rel="stylesheet" href="/avisos.css"><script type="module" src="/avisos.js"></script><script type="module" src="/vigilancia-sesion.js"></script>';

export const noticeCss = `
body:has(.shop-actions,.client-dock){--platform-toast-base:76px}
.platform-toast[data-platform-toast-tone]{
  box-sizing:border-box;position:fixed;z-index:30;
  inset:auto max(16px,env(safe-area-inset-right)) calc(var(--platform-toast-base,16px) + env(safe-area-inset-bottom) + var(--platform-toast-offset,0px)) auto;
  width:max-content;max-width:min(25rem,calc(100% - 32px));margin:0;padding:12px 16px;
  overflow-wrap:anywhere;border:1px solid #15803d;border-radius:12px;background:#f0fdf4;color:#166534;
  box-shadow:0 6px 22px #0003;font:600 .94rem/1.45 system-ui,sans-serif;
  pointer-events:none;animation:platform-toast-in .24s ease-out both;transition:opacity .24s ease,transform .24s ease;
}
.platform-toast[data-platform-toast-tone="error"]{background:#fef2f2;color:#991b1b;border-color:#b91c1c}
.platform-toast[data-platform-toast-tone].platform-toast-leaving{animation:none;opacity:0;transform:translateX(16px)}
@keyframes platform-toast-in{from{opacity:0;transform:translateX(16px)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){
  .platform-toast[data-platform-toast-tone]{animation:none;transition:none}
}
`;
