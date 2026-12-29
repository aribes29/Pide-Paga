#!/bin/bash
set -euo pipefail
mkdir -p dist/server dist/.openai
./node_modules/.bin/tsc --strict --rewriteRelativeImportExtensions --target ES2022 --module ES2022 --lib ES2022,DOM,DOM.Iterable --outDir dist/server src/browser.ts src/showcase-browser.ts src/orders-browser.ts src/customer-browser.ts src/delivery-browser.ts src/notices-browser.ts src/store-settings-browser.ts src/store-map-browser.ts
./node_modules/.bin/tsc --noEmit --allowImportingTsExtensions --strict --target ES2022 --module ES2022 --moduleResolution Bundler --lib ES2022,DOM,DOM.Iterable src/product-browser.ts src/workspace-browser.ts
./node_modules/.bin/esbuild src/customer-browser.ts --bundle --format=esm --platform=browser --target=es2022 --outfile=dist/server/customer-browser.js
./node_modules/.bin/esbuild src/product-browser.ts --bundle --format=esm --platform=browser --target=es2022 --outfile=dist/server/product-browser.js
./node_modules/.bin/esbuild src/workspace-browser.ts --bundle --format=esm --platform=browser --target=es2022 --outfile=dist/server/workspace-browser.js
./node_modules/.bin/esbuild src/store-settings-browser.ts --bundle --format=esm --platform=browser --target=es2022 --outfile=dist/server/store-settings-browser.js
./node_modules/.bin/esbuild src/onboarding/app.mjs --bundle --format=esm --platform=browser --target=es2022 --outfile=dist/server/onboarding-app.js
node --input-type=module - <<'NODE'
import {readFileSync as read,writeFileSync as write,unlinkSync as remove} from 'node:fs';
import {createHash} from 'node:crypto';
const script=name=>read('dist/server/'+name+'.js','utf8');
const item=(name,value)=>'export const '+name+' = '+JSON.stringify(value)+';\n';
const onboardingCss=read('src/onboarding/estilos.css','utf8');
const onboardingScript=script('onboarding-app');
const onboardingHtmlSource=read('src/onboarding/index.html','utf8');
const onboardingRevision=createHash('sha256').update(onboardingHtmlSource).update(onboardingCss).update(onboardingScript).digest('hex').slice(0,16);
const onboardingHtml=onboardingHtmlSource.replace(/(\/mis-tiendas\/nueva\/importar\/(?:estilos\.css|app\.js))"/g,'$1?v='+onboardingRevision+'"');
write('src/browser-asset.ts',item('onboardingHtml',onboardingHtml)+item('onboardingCss',onboardingCss)+item('onboardingScript',onboardingScript)+item('script',script('browser'))+item('productScript',script('product-browser'))+item('orderScript',script('orders-browser'))+item('customerScript',script('customer-browser'))+item('deliveryScript',script('delivery-browser'))+item('workspaceScript',script('workspace-browser'))+item('noticesScript',script('notices-browser'))+item('storeSettingsScript',script('store-settings-browser'))+item('storeMapScript',script('store-map-browser')));
write('src/showcase-assets.ts',item('showcaseScript',script('showcase-browser'))+item('dayImage',read('assets/noctiva-day.webp').toString('base64'))+item('nightImage',read('assets/noctiva-night.webp').toString('base64')));
write('src/noctiva-font-assets.ts',item('interRegular',read('assets/fonts/inter-400.woff').toString('base64'))+item('interBold',read('assets/fonts/inter-700.woff').toString('base64')));
for(const n of ['browser','showcase-browser','product-browser','orders-browser','customer-browser','delivery-browser','workspace-browser','notices-browser','store-settings-browser','store-map-browser','browser-asset','page'])try{remove('dist/server/'+n+'.js')}catch(e){if(e.code!=='ENOENT')throw e;}
NODE
node scripts/generate-browser-ocr-assets.mjs
node scripts/generate-sbom.mjs
./node_modules/.bin/tsc --noEmit --allowImportingTsExtensions --strict --target ES2022 --module ES2022 --moduleResolution Bundler --lib ES2022,DOM src/index.ts
./node_modules/.bin/esbuild src/index.ts --bundle --format=esm --platform=browser --target=es2022 --outfile=dist/server/index.js
cp .openai/hosting.json dist/.openai/
mkdir -p dist/drizzle
cp drizzle/*.sql dist/drizzle/
