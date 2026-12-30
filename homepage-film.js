'use strict';

(() => {
  const video = document.querySelector('#homepage-film-video');
  const button = document.querySelector('#homepage-film-play');
  const label = document.querySelector('#homepage-film-play-label');
  const status = document.querySelector('#homepage-film-status');
  if (!video || !button || !label || !status) return;
  let attempt = 0;
  let starting = false;
  video.muted = false;
  video.volume = 0.75;
  video.loop = false;

  function showPlay(text = 'Video mit Ton starten') {
    label.textContent = text;
    button.hidden = false;
    button.disabled = false;
  }

  async function startVideo() {
    if (starting) return;
    const currentAttempt = ++attempt;
    starting = true;
    button.disabled = true;
    status.textContent = 'Musikvideo wird geladen …';
    try {
      await video.play();
      if (currentAttempt !== attempt) return;
      button.hidden = true;
    } catch (error) {
      if (currentAttempt !== attempt) return;
      showPlay();
      status.textContent = error.name === 'NotAllowedError'
        ? 'Starte das Musikvideo mit Ton.'
        : 'Das Musikvideo konnte noch nicht starten. Versuche es bitte erneut.';
    } finally {
      if (currentAttempt === attempt) {
        starting = false;
        button.disabled = false;
      }
    }
  }

  button.addEventListener('click', startVideo);
  video.addEventListener('play', () => {
    document.dispatchEvent(new Event('homepage-film:start'));
    button.hidden = true;
  });
  video.addEventListener('playing', () => {
    button.hidden = true;
    status.textContent = 'Musikvideo läuft. Viel Spaß beim Anschauen!';
  });
  video.addEventListener('pause', () => {
    if (!video.ended) {
      showPlay('Video fortsetzen');
      status.textContent = 'Musikvideo pausiert.';
    }
  });
  video.addEventListener('waiting', () => {
    if (!video.paused) status.textContent = 'Musikvideo lädt nach …';
  });
  video.addEventListener('ended', () => {
    showPlay('Video erneut abspielen');
    status.textContent = 'Musikvideo beendet.';
  });
  video.addEventListener('error', () => {
    showPlay('Video erneut laden');
    status.textContent = 'Das Musikvideo ist gerade nicht erreichbar. Versuche es bitte erneut.';
  });
  document.addEventListener('meloglow:start', () => {
    attempt += 1;
    starting = false;
    video.autoplay = false;
    video.pause();
    showPlay('Video mit Ton starten');
    status.textContent = 'Musikvideo pausiert. Das Webradio startet.';
  });
  window.addEventListener('pagehide', () => {
    attempt += 1;
    starting = false;
    video.autoplay = false;
    video.pause();
  });
  startVideo();
})();
