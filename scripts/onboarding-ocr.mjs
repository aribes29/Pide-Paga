
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {timingSafeEqual} from 'node:crypto';
import {leerImagenWindows} from '../src/onboarding/ocr-local.mjs';

if(process.platform!=='win32')throw new Error('El OCR de este conector necesita Windows.');
const key=process.env.ONBOARDING_WINDOWS_OCR_KEY||
  /^ONBOARDING_WINDOWS_OCR_KEY=([a-f0-9]{64})\s*$/m.exec(readFileSync(new URL('../.dev.vars',import.meta.url),'utf8'))?.[1];
if(!/^[a-f0-9]{64}$/.test(key??''))throw new Error('Configura ONBOARDING_WINDOWS_OCR_KEY en .dev.vars, solo local.');
const expected=Buffer.from('Bearer '+key);
let busy=false;
createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  const token=Buffer.from(req.headers.authorization??'');
  if(req.headers.host!=='127.0.0.1:4181'||
    token.length!==expected.length||!timingSafeEqual(token,expected)){res.writeHead(403).end();return;}
  if(req.method==='GET'&&req.url==='/estado'){res.writeHead(204).end();return;}
  if(req.method!=='POST'||req.url!=='/ocr'){res.writeHead(404).end();return;}
  const type=req.headers['content-type'];
  if(!['image/jpeg','image/png','image/webp'].includes(type)){res.writeHead(415).end();return;}
  if(busy){res.writeHead(429).end();return;}
  busy=true;
  const parts=[];let size=0;
  try{
    for await(const part of req.iterator({destroyOnReturn:false})){
      size+=part.length;
      if(size>10*1024*1024){res.writeHead(413,{'Connection':'close'}).end();return;}
      parts.push(part);
    }
    const result=await leerImagenWindows(Buffer.concat(parts),type);
    res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'}).end(JSON.stringify(result));
  }catch{res.writeHead(422).end();}
  finally{busy=false;}
}).listen(4181,'127.0.0.1',()=>console.log('OCR local de Pide-Paga listo en 127.0.0.1:4181.'));
