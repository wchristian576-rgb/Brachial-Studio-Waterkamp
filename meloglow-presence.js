'use strict';
(() => {
  const audio=document.querySelector('#meloglow-audio');
  const output=document.querySelector('#meloglow-listeners-value');
  if(!audio || !output)return;
  const config=window.MELOGLOW_PRESENCE;
  const show=text=>{if(output.textContent!==text)output.textContent=text;};
  if(!config || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(config.url) || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(config.publishableKey)) {
    show('Höreranzeige noch nicht verbunden.');return;
  }
  let channel,connected=false,synced=false,leaving=false,buffering=false;
  let tracked=false,busy=false,revision=0;
  const active=()=>!leaving && !buffering && !audio.paused && !audio.ended && !audio.muted && audio.volume>0 && audio.readyState>=3;
  const unavailable=()=>show('Live-Hörerzahl derzeit nicht verfügbar.');
  function render(){
    if(!connected || !synced || leaving)return;
    const state=channel.presenceState();
    // One ephemeral presence key represents one active player, not a verified person.
    const count=Object.values(state).filter(entries=>entries.some(entry=>entry.listening===true)).length;
    show(`Jetzt hören hier: ${count}`);
  }
  async function reconcile(){
    revision++;
    if(busy || !connected)return;
    busy=true;
    let failed=false;
    try {
      let handled;
      do {
        handled=revision;
        const shouldTrack=active();
        if(shouldTrack!==tracked){
          const result=shouldTrack?await channel.track({listening:true}):await channel.untrack();
          if(result!=='ok')throw new Error('Presence unavailable');
          tracked=shouldTrack;
        }
      }while(handled!==revision && connected);
      render();
    }catch{failed=true;unavailable();}
    finally{busy=false;}
    // A failed operation is retried by the timer or the next player event.
    if(!failed && leaving && tracked && connected)reconcile();
  }
  function stopped(){buffering=true;reconcile();}
  audio.addEventListener('playing',()=>{buffering=false;reconcile();});
  for(const event of ['pause','ended','emptied','error','waiting'])audio.addEventListener(event,stopped);
  audio.addEventListener('volumechange',reconcile);
  window.addEventListener('pagehide',()=>{
    leaving=true;reconcile();
    // Closing the realtime socket also removes presence after a connection loss.
    // A leave is sent after earlier track messages on the same socket.
    if(channel)channel.unsubscribe();
  });
  window.addEventListener('pageshow',event=>{if(event.persisted)window.location.reload();});
  window.addEventListener('offline',()=>{connected=false;synced=false;tracked=false;unavailable();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){reconcile();render();}});
  setInterval(()=>{if(!leaving)reconcile();},15000);
  async function loadLibrary(){
    if(window.supabase?.createClient)return;
    await new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/dist/umd/supabase.js';
      script.referrerPolicy='no-referrer';script.onload=resolve;script.onerror=reject;
      document.head.append(script);
    });
  }
  (async()=>{
    try {
      await loadLibrary();
      if(leaving)return;
      const client=window.supabase.createClient(config.url,config.publishableKey,{
        auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}
      });
      window.MELOGLOW_REALTIME_CLIENT=client;
      window.dispatchEvent(new Event('meloglow:realtime-ready'));
      channel=client.channel(config.channel||'meloglow-radio-v1',{
        config:{presence:{key:crypto.randomUUID()}}
      });
      channel.on('presence',{event:'sync'},()=>{synced=true;render();});
      channel.subscribe(status=>{
        if(leaving)return;
        connected=status==='SUBSCRIBED';synced=false;tracked=false;
        if(connected){show('Live-Hörerzahl wird geladen …');reconcile();}
        else unavailable();
      });
    }catch{unavailable();}
  })();
})();
