import { maxPhotoBytes } from './application/photo-limit.ts';

const formats = new Set(['image/jpeg','image/png','image/webp']);
const maxInputBytes = 30_000_000;
const maxPixels = 60_000_000;
const targetBytes = Math.floor(maxPhotoBytes * 0.94);
const plans = [
  {edge:1600, quality:.86}, {edge:1600, quality:.72},
  {edge:1280, quality:.75}, {edge:1024, quality:.7}, {edge:768, quality:.65},
] as const;

export function fitPhoto(width:number,height:number,edge:number):[number,number] {
  const scale=Math.min(1,edge/Math.max(width,height));
  return [Math.max(1,Math.round(width*scale)),Math.max(1,Math.round(height*scale))];
}
const encode=(canvas:HTMLCanvasElement,type:string,quality:number)=>new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,type,quality));

export async function preparePhoto(file:File):Promise<File> {
  if (!formats.has(file.type)) throw new Error('Usa una foto en formato JPEG, PNG o WebP.');
  if (file.size<=maxPhotoBytes) return file;
  if (file.size>maxInputBytes) throw new Error('La foto supera los 30 MB y este dispositivo no puede prepararla aquí.');
  const bitmap=await createImageBitmap(file).catch(()=>null);
  if (!bitmap) throw new Error('No se pudo abrir la foto. Comprueba que sea un JPEG, PNG o WebP válido.');
  const canvas=document.createElement('canvas');
  try {
    if (bitmap.width*bitmap.height>maxPixels) throw new Error('La foto tiene demasiados píxeles para reducirla en este dispositivo.');
    const draw=canvas.getContext('2d',{alpha:false});
    if (!draw) throw new Error('Este navegador no ha podido preparar la foto.');
    // Use JPEG for small uploads and paint transparency on white.
    for(const {edge,quality} of plans){
      const [width,height]=fitPhoto(bitmap.width,bitmap.height,edge);
      canvas.width=width; canvas.height=height;
      draw.fillStyle='#fff';draw.fillRect(0,0,width,height);
      draw.drawImage(bitmap,0,0,width,height);
      const encoded=await encode(canvas,'image/jpeg',quality);
      if (encoded?.type==='image/jpeg' && encoded.size>0 && encoded.size<=targetBytes)
        return new File([encoded],'foto-producto.jpg',{type:encoded.type});
    }
    throw new Error('No se pudo reducir la foto lo suficiente en este navegador.');
  } finally { bitmap.close(); canvas.width=1; canvas.height=1; }
}
