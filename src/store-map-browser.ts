export {};
type Point={lat:number;lng:number};
type MapHandle={setCenter(p:Point):void;fitBounds(bounds:object,padding:number):void;addListener(event:'click',cb:(value:{latLng?:{lat():number;lng():number}})=>void):void};
type CircleHandle={setCenter(p:Point):void;setRadius(m:number):void;setVisible(v:boolean):void;getBounds():object|undefined};
type MarkerHandle={setPosition(p:Point):void;setVisible(v:boolean):void};
type Maps={Map:new(el:HTMLElement,options:object)=>MapHandle;Circle:new(options:object)=>CircleHandle;Marker:new(options:object)=>MarkerHandle};
const child=window as Window & {google?:{maps:Maps};gm_authFailure?:()=>void;pidePagaMapsReady?:()=>void};
const root=document.querySelector<HTMLElement>('[data-google-map]')!;
const origin=new URL(location.href).origin;
const reus={lat:41.1498,lng:1.1055};
let failed=false;
const report=(kind:string,data:object={})=>window.parent.postMessage({kind,...data},origin);
const fail=()=>{
  if(failed)return;failed=true;root.textContent='No se pudo cargar Google Maps.';report('pide-paga-map-error');
};
let timeout=window.setTimeout(fail,14000);
child.gm_authFailure=fail;
child.pidePagaMapsReady=()=>{
  window.clearTimeout(timeout);
  if(failed||!child.google?.maps){fail();return;}
  try{
    const maps=child.google.maps;
    const map=new maps.Map(root,{center:reus,zoom:13,streetViewControl:false,mapTypeControl:false,fullscreenControl:false,cameraControl:false,zoomControl:true,gestureHandling:'cooperative'});
    const marker=new maps.Marker({map,visible:false,title:'Ubicación de la tienda'});
    const area=new maps.Circle({map,clickable:false,visible:false,strokeColor:'#176abe',strokeWeight:2,fillColor:'#4a89e7',fillOpacity:.2});
    let last:Point|null=null;
    map.addListener('click',e=>{if(e.latLng)report('pide-paga-map-pin',{lat:e.latLng.lat(),lng:e.latLng.lng()});});
    window.addEventListener('message',event=>{
      if(event.source!==window.parent||event.origin!==origin||event.data?.kind!=='pide-paga-map-state')return;
      const {position,radius,fit}=event.data;
      if(!position){marker.setVisible(false);area.setVisible(false);last=null;return;}
      if(!Number.isFinite(position.lat)||!Number.isFinite(position.lng)||!Number.isFinite(radius)||radius<0||radius>30000)return;
      marker.setPosition(position);marker.setVisible(true);
      area.setCenter(position);area.setRadius(radius);area.setVisible(radius>0);
      if(fit&&radius>0){const bounds=area.getBounds();if(bounds)map.fitBounds(bounds,28);}
      else if(fit||!last)map.setCenter(position);
      last=position;
    });
    report('pide-paga-map-ready');
  }catch{fail();}
};
const script=document.createElement('script');
const params=new URLSearchParams({key:root.dataset.googleMap??'',callback:'pidePagaMapsReady',loading:'async',v:'quarterly',language:'es',auth_referrer_policy:'origin'});
script.src='https://maps.googleapis.com/maps/api/js?'+params;
script.async=true;script.referrerPolicy='origin';script.onerror=fail;
document.head.append(script);
