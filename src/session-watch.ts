const encode = new TextEncoder();
// Optional persistent SSE. The session table is used as the shared signal across Worker instances.
export function revocationStream(
  active: () => Promise<boolean>,
  interval = 3000,
  heartbeat = 24_000,
  lifetime = 72_000,
) {
  let timer: ReturnType<typeof setTimeout> | undefined,
    stopped = false;
  const clear = () => {
    stopped = true;
    if (timer !== undefined) clearTimeout(timer);
  };
  return new ReadableStream<Uint8Array>({
    start(controller) {
      const started = Date.now();
      let nextBeat = started + heartbeat;
      const finish = () => {
        clear();
        controller.close();
      };
      const check = async () => {
        if (stopped) return;
        try {
          const current = await active();
          if (stopped) return;
          if (!current) {
            controller.enqueue(encode.encode('event: revoked\ndata: {}\n\n'));
            finish();
            return;
          }
          if (Date.now() >= started + lifetime) {
            finish();
            return;
          }
          if (Date.now() >= nextBeat) {
            nextBeat = Date.now() + heartbeat;
            controller.enqueue(encode.encode('event: heartbeat\ndata: {}\n\n'));
          }
          timer = setTimeout(() => void check(), interval);
        } catch {
          if (!stopped) finish();
        }
      };
      controller.enqueue(encode.encode('retry: 4000\nevent: ready\ndata: {}\n\n'));
      timer = setTimeout(() => void check(), interval);
    },
    cancel: clear,
  });
}
export const sessionWatchScript = `
const mode=/^\\/comprar(?:\\/|$)/.test(location.pathname)?'cliente':
  /^\\/(?:tiendas|mis-tiendas)(?:\\/|$)/.test(location.pathname)?'tienda':null;
if(mode){
  const suffix='?modo='+mode;
  let channel,timer,watchdog,pending=false,closed=false,retryAt=0,pollSeconds=mode==='cliente'?600:5;
  const stop=()=>{closed=true;clearTimeout(timer);clearTimeout(watchdog);channel?.close();channel=undefined;};
  const leave=()=>{stop();location.replace('/?sesion=finalizada');};
  function next(){if(!closed&&!(mode==='cliente'&&document.hidden))timer=setTimeout(check,pollSeconds*1000);}
  function failed(){clearTimeout(watchdog);channel?.close();channel=undefined;retryAt=Date.now()+20000;check();}
  function heartbeat(){clearTimeout(watchdog);watchdog=setTimeout(failed,35000);}
  async function check(){
    if(closed||pending||(mode==='cliente'&&document.hidden))return;
    clearTimeout(timer);
    pending=true;
    try{
      const answer=await fetch('/sesion/estado'+suffix,{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(6000)});
      if(closed)return;
      if(answer.status===401){leave();return;}
      if(answer.status===204){
        const seconds=Number(answer.headers.get('X-Session-Poll-Seconds'));
        const min=mode==='cliente'?60:5,max=mode==='cliente'?1800:60;
        if(Number.isSafeInteger(seconds)&&seconds>=min&&seconds<=max)pollSeconds=seconds;
      }
      if(mode==='tienda'&&answer.status===204&&answer.headers.get('X-Session-SSE')==='1'&&!channel&&'EventSource' in window&&Date.now()>=retryAt){
        channel=new EventSource('/sesion/eventos'+suffix);
        channel.addEventListener('revoked',leave);
        channel.addEventListener('ready',heartbeat);
        channel.addEventListener('heartbeat',heartbeat);
        channel.onerror=failed;
        clearTimeout(watchdog);watchdog=setTimeout(failed,6000);
      }
    }catch{/* La red no cierra una sesión válida. */}
    finally{pending=false;if(!channel)next();}
  }
  addEventListener('online',check);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')check();else if(mode==='cliente')clearTimeout(timer);});
  addEventListener('focus',check);
  addEventListener('pagehide',stop);
  addEventListener('pageshow',event=>{if(event.persisted){closed=false;check();}});
  check();
}
`;
