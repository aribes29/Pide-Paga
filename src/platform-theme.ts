import type { Database } from './d1.js';

const defaults={
  night:{background:'#1B1226',surface:'#F4E3CD',text:'#2B1D3A',primary:'#5F8F5A',accent:'#663E21'},
  day:{background:'#F5EBDD',surface:'#FFFDF7',text:'#2B1D3A',primary:'#5F8F5A',accent:'#663E21'},
};
export const paletteLabels={background:'Fondo',surface:'Ficha',text:'Texto de ficha',primary:'Botón principal',accent:'Acento'} as const;
type Key=keyof typeof paletteLabels;
export type PlatformTheme=typeof defaults;
const keys=Object.keys(paletteLabels) as Key[];
const modes=['night','day'] as const;
const hex=/^#[0-9A-Fa-f]{6}$/;
function lightness(color:string){
  const rgb=color.slice(1).match(/../g)!.map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
  return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
}
function contrast(a:string,b:string){const x=lightness(a),y=lightness(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
const ink=(c:string)=>contrast('#FFFFFF',c)>=4.5?'#FFFFFF':'#000000';
function primaryOnDark(c:string){
  const rgb=c.slice(1).match(/../g)!.map(x=>parseInt(x,16));
  for(let amount=1;amount>0;amount-=.04){
    const shade='#'+rgb.map(ch=>Math.round(ch*amount).toString(16).padStart(2,'0')).join('');
    if(contrast('#FFFFFF',shade)>=4.5)return shade;
  }
  return '#000000';
}
export function readPalette(input:URLSearchParams):PlatformTheme|null{
  const result=structuredClone(defaults);
  for(const mode of modes){
    for(const key of keys){
      const values=input.getAll(mode+'-'+key);
      if(values.length!==1||!hex.test(values[0]))return null;
      result[mode][key]=values[0].toUpperCase();
    }
    const p=result[mode];
    if(contrast(p.text,p.surface)<4.5||contrast(p.accent,p.surface)<4.5)return null;
  }
  return result;
}
export async function platformTheme(db:Database):Promise<PlatformTheme>{
  try{
    const row=await db.prepare('SELECT palette FROM platform_theme WHERE singleton=1').bind().first<{palette:string}>();
    if(row)return readPalette(new URLSearchParams(JSON.parse(row.palette)))??defaults;
  }catch{/* No published palette before migration. */}
  return defaults;
}
export const serialisePalette=(p:PlatformTheme)=>JSON.stringify(modes.flatMap(mode=>keys.map(key=>[mode+'-'+key,p[mode][key]])));
export function platformThemeCss(theme:PlatformTheme){
  const vars=(p:PlatformTheme['night'])=>keys.map(key=>'--platform-'+key+':'+p[key]).join(';')
    +';--platform-primary-white-ink:'+primaryOnDark(p.primary)+';--platform-honey:#D9903F;--platform-page-ink:'+ink(p.background)+';--platform-button-ink:'+ink(p.primary)
    +';--platform-background-paint:url("/apariencia-plataforma/fondo/'+p.background.slice(1)+'.svg")';
  return `html.platform-skin{color-scheme:only light;background-color:var(--platform-background);${vars(theme.day)}}@media(prefers-color-scheme:dark){html.platform-skin{color-scheme:only dark;${vars(theme.night)}}}html.platform-admin{color-scheme:only dark;${vars(theme.night)}}`;
}
export const platformThemeLink='<link rel="stylesheet" href="/apariencia-plataforma.css">';
