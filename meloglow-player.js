'use strict';

(() => {
  const audio = document.querySelector('#meloglow-audio');
  const button = document.querySelector('#meloglow-toggle');
  const status = document.querySelector('#meloglow-status');
  if (!audio || !button || !status) return;

  const stream = 'https://electronic.ai-onair.com/radio.mp3';
  let connected = false;
  let attempt = 0;
  button.hidden = false;
  document.querySelector('.meloglow-actions a')?.addEventListener('click', () => {
    document.dispatchEvent(new Event('meloglow:start'));
    if (connected) disconnect('Radio auf dieser Seite getrennt. Der separate Stream öffnet sich in einem neuen Tab.');
  });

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
      await audio.play();
    } catch {
      if (connected && currentAttempt === attempt) {
        disconnect('Der Stream ist gerade nicht erreichbar. Versuche es erneut oder öffne ihn separat.');
      }
    }
  });

  audio.addEventListener('playing', () => {
    if (connected) status.textContent = 'Melo Glow Brachial beat Waterkamp Radio läuft. Viel Spaß beim Hören!';
  });
  audio.addEventListener('waiting', () => {
    if (connected) status.textContent = 'Der Stream lädt nach …';
  });
  audio.addEventListener('pause', () => {
    if (connected) status.textContent = 'Radio pausiert. Mit ▶ fortsetzen oder mit „Radio trennen“ beenden.';
  });
  audio.addEventListener('error', () => {
    if (connected) disconnect('Der Stream ist gerade nicht erreichbar. Versuche es erneut oder öffne ihn separat.');
  });
  audio.addEventListener('ended', () => {
    if (connected) disconnect('Der Stream wurde beendet. Du kannst das Radio erneut starten.');
  });
  window.addEventListener('pagehide', () => disconnect());
})();
