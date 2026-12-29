/** Audio is temporary browser memory; only confirmed text is submitted as a request. */
export const designRequestScript = String.raw`
const requestDialog=form.querySelector('[data-improvement-dialog]');
const requestText=requestDialog.querySelector('[data-improvement-text]');
const requestTitle=requestDialog.querySelector('[data-improvement-element]');
const requestStatus=requestDialog.querySelector('[data-improvement-status]');
const requestConsent=requestDialog.querySelector('[data-voice-consent]');
const recordButton=requestDialog.querySelector('[data-voice-record]');
const stopButton=requestDialog.querySelector('[data-voice-stop]');
const transcribeButton=requestDialog.querySelector('[data-voice-transcribe]');
const sendRequest=requestDialog.querySelector('[data-improvement-send]');
let targetElement=null, recorder=null, microphone=null, audioBlob=null, recordingTimer=null, requestEpoch=0, voiceBusy=false, sending=false, chunks=[], audioRequest=null;
const voiceMessage=(message)=>paintCopy(requestStatus,message);
function stopTracks(){microphone?.getTracks().forEach(track=>track.stop());microphone=null;}
function voiceControls(){
 const recording=recorder?.state==='recording';
 recordButton.disabled=sending||voiceBusy||recording||!requestConsent.checked||!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder;
 stopButton.disabled=!recording;
 transcribeButton.disabled=sending||voiceBusy||recording||!audioBlob||!requestConsent.checked;
 sendRequest.disabled=sending||voiceBusy||recording;
 requestText.disabled=sending;
 requestDialog.querySelector('[data-improvement-close]').disabled=sending;
 requestConsent.disabled=sending;
}
function clearVoice(){
 requestEpoch++;
 clearTimeout(recordingTimer);
 audioRequest?.abort();audioRequest=null;
 if(recorder?.state==='recording')recorder.stop();
 stopTracks();recorder=null;audioBlob=null;chunks=[];voiceBusy=false;
}
function finishVoice(){clearVoice();targetElement=null;requestConsent.checked=false;requestText.value='';voiceControls();}
document.addEventListener('pide-paga:design-request',event=>{
 if(!unlocked||!event.detail)return;
 clearVoice();
 targetElement={id:event.detail.id,type:event.detail.type,label:event.detail.label};
 requestTitle.textContent=targetElement.label;
 requestText.value='';requestConsent.checked=false;
 voiceMessage('Describe qué debe hacer este elemento.');
 voiceControls();requestDialog.showModal();requestText.focus();
});
requestDialog.querySelector('[data-improvement-close]').onclick=()=>requestDialog.close();
requestDialog.addEventListener('cancel',e=>{if(sending)e.preventDefault();});
requestDialog.addEventListener('close',finishVoice);
requestConsent.onchange=()=>{
 if(!requestConsent.checked){clearVoice();voiceMessage('También puedes escribir la solicitud.');}
 voiceControls();
};
recordButton.onclick=async()=>{
 if(!targetElement||!requestConsent.checked||voiceBusy)return;
 clearVoice();const epoch=requestEpoch;voiceBusy=true;voiceControls();
 try{
  const stream=await navigator.mediaDevices.getUserMedia({audio:true});
  if(epoch!==requestEpoch||!requestDialog.open||!requestConsent.checked){stream.getTracks().forEach(t=>t.stop());return;}
  microphone=stream;let bytes=0;
  recorder=new MediaRecorder(stream);
  recorder.ondataavailable=event=>{
   if(epoch!==requestEpoch||!event.data.size)return;
   bytes+=event.data.size;
   if(bytes>2000000){clearVoice();voiceMessage('Grabación demasiado grande. Escribe la solicitud o vuelve a grabar.');voiceControls();return;}
   chunks.push(event.data);
  };
  recorder.onstop=()=>{
   if(epoch!==requestEpoch)return;
   clearTimeout(recordingTimer);
   audioBlob=chunks.length?new Blob(chunks,{type:recorder.mimeType}):null;
   chunks=[];stopTracks();voiceBusy=false;
   voiceMessage(audioBlob?'Grabación preparada. Pulsa Transcribir voz.':'No se ha podido grabar. Escribe la solicitud.');
   voiceControls();
  };
  recorder.onerror=()=>{clearVoice();voiceMessage('No se ha podido grabar. Escribe la solicitud.');voiceControls();};
  recorder.start(250);voiceBusy=false;voiceMessage('Grabando… Máximo 30 segundos.');voiceControls();
  recordingTimer=setTimeout(()=>{if(recorder?.state==='recording')recorder.stop();},30000);
 }catch{if(epoch===requestEpoch){clearVoice();voiceMessage('No se ha podido acceder al micrófono. Escribe la solicitud.');voiceControls();}}
};
stopButton.onclick=()=>{if(recorder?.state==='recording'){voiceBusy=true;recorder.stop();voiceControls();}};
async function toCanonicalWav(blob){
 const audioContext=new AudioContext();
 let decoded;
 try{decoded=await audioContext.decodeAudioData(await blob.arrayBuffer());}
 finally{await audioContext.close();}
 const frames=Math.min(480000,Math.floor(decoded.duration*16000));
 if(frames<1)throw Error('empty');
 const offline=new OfflineAudioContext(1,frames,16000), source=offline.createBufferSource();
 source.buffer=decoded;source.connect(offline.destination);source.start();
 const data=(await offline.startRendering()).getChannelData(0);
 const buffer=new ArrayBuffer(44+data.length*2),view=new DataView(buffer);
 const four=(offset,text)=>{for(let i=0;i<text.length;i++)view.setUint8(offset+i,text.charCodeAt(i));};
 four(0,'RIFF');view.setUint32(4,buffer.byteLength-8,true);four(8,'WAVE');four(12,'fmt ');
 view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,16000,true);
 view.setUint32(28,32000,true);view.setUint16(32,2,true);view.setUint16(34,16,true);four(36,'data');view.setUint32(40,data.length*2,true);
 for(let i=0;i<data.length;i++){const value=Math.max(-1,Math.min(1,data[i]));view.setInt16(44+i*2,value<0?value*32768:value*32767,true);}
 return buffer;
}
transcribeButton.onclick=async()=>{
 if(!audioBlob||!requestConsent.checked||voiceBusy||!targetElement)return;
 const epoch=requestEpoch,blob=audioBlob;audioBlob=null;voiceBusy=true;voiceControls();voiceMessage('Transcribiendo voz…');
 try{
  const wav=await toCanonicalWav(blob);
  if(epoch!==requestEpoch||!requestDialog.open||!requestConsent.checked)return;
  audioRequest=new AbortController();
  const response=await fetch(form.getAttribute('action')+'/transcribir',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'audio/wav','X-Voice-Consent':'1'},body:wav,signal:audioRequest.signal});
  const result=await response.json();
  if(epoch!==requestEpoch)return;
  if(response.ok&&result.ok&&typeof result.text==='string'){
   requestText.value=(requestText.value.trim()?requestText.value.trim()+'\n':'')+result.text;
   requestText.value=requestText.value.slice(0,2000);
   voiceMessage('Revisa y corrige la transcripción antes de enviar.');
   requestText.focus();
  }else if(result.code==='quota'||result.code==='rate-limit')voiceMessage('Cuota temporal agotada. Escribe la solicitud.');
  else voiceMessage('Transcripción no disponible. Escribe la solicitud.');
 }catch{if(epoch===requestEpoch)voiceMessage('Transcripción no disponible. Escribe la solicitud.');}
 finally{if(epoch===requestEpoch){audioRequest=null;voiceBusy=false;voiceControls();}}
};
sendRequest.onclick=async()=>{
 if(!targetElement||voiceBusy||sending)return;
 const text=requestText.value.trim();
 if(!text){voiceMessage('Escribe la solicitud antes de enviarla.');requestText.focus();return;}
 sending=true;voiceControls();
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),30000);
 try{
  const response=await fetch(form.getAttribute('action')+'/solicitud',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({...targetElement,text}),signal:controller.signal});
  if(!response.ok){voiceMessage(response.status===429?'Demasiadas solicitudes. Inténtalo más tarde.':'No se pudo enviar. Conservamos el texto para que puedas reintentar.');return;}
  requestDialog.close();paintCopy(status,'Solicitud de mejora enviada.');
 }catch{voiceMessage('No se pudo confirmar el envío. Conservamos el texto; consulta con un administrador de Pide-Paga si se registró antes de reintentar.');}
 finally{clearTimeout(timer);sending=false;voiceControls();}
};
requestText.addEventListener('keydown',event=>event.stopPropagation());
window.addEventListener('pagehide',clearVoice);
voiceControls();
`;
