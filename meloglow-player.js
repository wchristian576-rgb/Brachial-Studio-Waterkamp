'use strict';

(() => {
  const audio = document.querySelector('#meloglow-audio');
  const button = document.querySelector('#meloglow-toggle');
  const status = document.querySelector('#meloglow-status');
  if (!audio || !button || !status) return;

  const stream = 'https://electronic.ai-onair.com/listen/electronic/radio.mp3';
  let analysis;
  async function prepareAnalysis() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!analysis) {
      const context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.4;
      const source = context.createMediaElementSource(audio);
      source.connect(analyser);
      analyser.connect(context.destination);
      analysis = { context, analyser };
      window.MELOGLOW_AUDIO_ANALYSIS = analysis;
    }
    if (analysis.context.state === 'suspended') await analysis.context.resume();
  }

  let connected = false;
  let attempt = 0;
  button.hidden = false;


  function disconnect(message = 'Das Radio ist ausgeschaltet.') {
    connected = false;
    attempt += 1;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    audio.hidden = true;
    button.textContent = 'Radio starten';
    status.textContent = message;
  }

  button.addEventListener('click', async () => {
    if (connected) {
      disconnect('Radio getrennt. Die Audioverbindung ist beendet.');
      return;
    }
    connected = true;
    const currentAttempt = ++attempt;
    document.dispatchEvent(new Event('meloglow:start'));
    audio.src = stream;
    audio.hidden = false;
    button.textContent = 'Radio trennen';
    status.textContent = 'Radio wird geladen …';
    try {
      await prepareAnalysis();
      if (!connected || currentAttempt !== attempt) return;
      await audio.play();
    } catch {
      if (connected && currentAttempt === attempt) {
        disconnect('Der Stream ist gerade nicht erreichbar. Versuche es bitte erneut.');
      }
    }
  });

  audio.addEventListener('playing', () => {
    if (connected) status.textContent = 'Melo Glow Brachial Radio läuft. Viel Spaß beim Hören!';
  });
  audio.addEventListener('waiting', () => {
    if (connected) status.textContent = 'Der Stream lädt nach …';
  });
  audio.addEventListener('pause', () => {
    if (connected) status.textContent = 'Radio pausiert. Mit ▶ fortsetzen oder mit „Radio trennen“ beenden.';
  });
  audio.addEventListener('error', () => {
    if (connected) disconnect('Der Stream ist gerade nicht erreichbar. Versuche es bitte erneut.');
  });
  audio.addEventListener('ended', () => {
    if (connected) disconnect('Der Stream wurde beendet. Du kannst das Radio erneut starten.');
  });
  document.addEventListener('homepage-film:start', () => {
    if (connected) disconnect('Radio getrennt. Das Musikvideo läuft.');
  });
  window.addEventListener('pagehide', () => disconnect());
})();
