'use strict';
(() => {
  const panel=document.querySelector('#meloglow-chat');
  if(!panel)return;
  const join=document.querySelector('#meloglow-chat-join');
  const nameInput=document.querySelector('#meloglow-chat-name');
  const joinButton=document.querySelector('#meloglow-chat-connect');
  const room=document.querySelector('#meloglow-chat-room');
  const messages=document.querySelector('#meloglow-chat-messages');
  const empty=document.querySelector('#meloglow-chat-empty');
  const form=document.querySelector('#meloglow-chat-form');
  const input=document.querySelector('#meloglow-chat-text');
  const send=document.querySelector('#meloglow-chat-send');
  const leave=document.querySelector('#meloglow-chat-leave');
  const status=document.querySelector('#meloglow-chat-status');
  const identity=document.querySelector('#meloglow-chat-identity');
  let client,channel,name='',connected=false,sending=false,joining=false;
  let generation=0,lastSent=0;
  const sender=crypto.randomUUID();
  const seen=new Set();
  const clean=value=>typeof value==='string'?value.normalize('NFKC').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,' ').trim():'';
  const setStatus=text=>{status.textContent=text;};
  function refresh(){input.disabled=!connected;send.disabled=!connected||sending;}
  function receive(payload){
    if(!channel || !payload || typeof payload!=='object')return;
    const author=clean(payload.name),text=clean(payload.text);
    if(!/^[a-zA-Z0-9-]{20,64}$/.test(payload.id) || !/^[a-zA-Z0-9-]{20,64}$/.test(payload.sender) || !author || author.length>24 || !text || text.length>300 || seen.has(payload.id))return;
    seen.add(payload.id);if(seen.size>1000)seen.delete(seen.values().next().value);
    const nearBottom=messages.scrollHeight-messages.scrollTop-messages.clientHeight<80;
    const item=document.createElement('li');item.className='meloglow-chat-message';
    if(payload.sender===sender)item.classList.add('is-own');
    const header=document.createElement('div');header.className='meloglow-chat-message-head';
    const authorNode=document.createElement('strong');authorNode.textContent=author+(payload.sender===sender?' · du':'');
    const time=document.createElement('time');time.dateTime=new Date().toISOString();time.textContent=new Date().toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});
    const body=document.createElement('p');body.textContent=text;
    header.append(authorNode,time);item.append(header,body);messages.append(item);empty.hidden=true;
    while(messages.children.length>100)messages.firstElementChild.remove();
    if(nearBottom || payload.sender===sender)messages.scrollTop=messages.scrollHeight;
  }
  async function getClient(){
    if(window.MELOGLOW_REALTIME_CLIENT)return window.MELOGLOW_REALTIME_CLIENT;
    return new Promise((resolve,reject)=>{
      const ready=()=>{clearTimeout(timer);window.removeEventListener('meloglow:realtime-ready',ready);resolve(window.MELOGLOW_REALTIME_CLIENT);};
      const timer=setTimeout(()=>{window.removeEventListener('meloglow:realtime-ready',ready);reject(new Error('Unavailable'));},12000);
      window.addEventListener('meloglow:realtime-ready',ready,{once:true});
    });
  }
  function disconnect(){
    generation++;connected=false;joining=false;sending=false;refresh();
    const previous=channel;channel=null;
    if(previous)client.removeChannel(previous).catch(()=>{});
    messages.replaceChildren();seen.clear();empty.hidden=false;name='';
    join.hidden=false;room.hidden=true;joinButton.disabled=false;
    setStatus('Du bist nicht im Chat.');
  }
  join.addEventListener('submit',async event=>{
    event.preventDefault();if(joining || channel)return;
    name=clean(nameInput.value);
    if(!name || name.length>24){setStatus('Bitte wähle einen Namen mit 1 bis 24 Zeichen.');return;}
    joining=true;joinButton.disabled=true;setStatus('Chat wird verbunden …');
    const current=++generation;
    try{
      client=await getClient();if(current!==generation)return;
      channel=client.channel('meloglow-chat-v1',{config:{broadcast:{ack:true,self:false}}});
      join.hidden=true;room.hidden=false;identity.textContent='Du schreibst als '+name;
      channel.on('broadcast',{event:'message'},event=>{if(current===generation)receive(event.payload);});
      channel.subscribe(state=>{
        if(current!==generation)return;
        connected=state==='SUBSCRIBED';joining=false;refresh();
        if(connected){
          join.hidden=true;room.hidden=false;identity.textContent='Du schreibst als '+name;
          setStatus('Live verbunden. Schreib etwas in die Runde!');input.focus();
        }else{
          setStatus('Chat-Verbindung unterbrochen. Sie wird wiederhergestellt.');
        }
      });
    }catch{
      if(current!==generation)return;
      joining=false;joinButton.disabled=false;setStatus('Chat gerade nicht erreichbar. Bitte erneut versuchen.');
    }
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(!connected || sending)return;
    const text=clean(input.value);
    if(!text || text.length>300){setStatus('Deine Nachricht darf 1 bis 300 Zeichen haben.');return;}
    if(Date.now()-lastSent<3000){setStatus('Bitte warte kurz vor der nächsten Nachricht.');return;}
    const current=generation;
    const payload={id:crypto.randomUUID(),sender,name,text};
    sending=true;refresh();
    try{
      const result=await channel.send({type:'broadcast',event:'message',payload});
      if(current!==generation)return;
      if(result!=='ok')throw new Error('Not sent');
      receive(payload);lastSent=Date.now();
      if(clean(input.value)===text)input.value='';
      setStatus('Nachricht gesendet.');
    }catch{if(current===generation)setStatus('Nicht gesendet. Deine Nachricht bleibt zum erneuten Senden stehen.');}
    finally{if(current===generation){sending=false;refresh();input.focus();}}
  });
  leave.addEventListener('click',disconnect);
  window.addEventListener('pagehide',disconnect);
  window.addEventListener('offline',()=>{if(channel){connected=false;refresh();setStatus('Du bist offline. Nachrichten können gerade nicht gesendet werden.');}});
})();
