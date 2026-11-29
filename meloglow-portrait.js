'use strict';

(() => {
  const image = document.querySelector('.meloglow-art .meloglow-image');
  const canvas = document.querySelector('#meloglow-portrait');
  const toggle = document.querySelector('#meloglow-motion-toggle');
  const audio = document.querySelector('#meloglow-audio');
  if (!image || !canvas || !toggle || !audio) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reducedMotion.matches;
  let visible = false;
  let ready = false;
  let lost = false;
  let frame = 0;
  let previous = 0;
  let pulse = 0;
  let average = 0;
  let lastEnergy = 0;
  let lastBeat = 0;
  let samples;
  let gl, program, poseLocation;
  const motion = {
    angle: { value: 0, velocity: 0 },
    nod: { value: 0, velocity: 0 },
    shoulders: { value: 0, velocity: 0 },
    tuck: { value: 0, velocity: 0 }
  };

  // A critically damped spring keeps both position and velocity continuous,
  // including when a new bass hit arrives or the radio is stopped mid-nod.
  function follow(state, target, dt, frequency) {
    const offset = state.value - target;
    const force = state.velocity + frequency * offset;
    const decay = Math.exp(-frequency * dt);
    state.value = target + (offset + force * dt) * decay;
    state.velocity = (state.velocity - frequency * force * dt) * decay;
    return state.value;
  }

  function updateButton() {
    toggle.textContent = paused ? 'Animation starten' : 'Animation pausieren';
    toggle.setAttribute('aria-pressed', String(paused));
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    previous = 0;
    pulse = 0;
    average = 0;
    lastEnergy = 0;
    for (const state of Object.values(motion)) state.value = state.velocity = 0;
    canvas.hidden = true;
  }

  function sync() {
    if (!ready || lost || paused || !visible || document.hidden) {
      stop();
      return;
    }
    canvas.hidden = false;
    if (!frame) frame = requestAnimationFrame(draw);
  }

  toggle.addEventListener('click', () => {
    paused = !paused;
    updateButton();
    sync();
  });
  reducedMotion.addEventListener('change', () => {
    paused = reducedMotion.matches;
    updateButton();
    sync();
  });
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', stop);
  window.addEventListener('pageshow', sync);
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    lost = true;
    stop();
    toggle.hidden = true;
  });

  function bassPulse(now, dt) {
    const analysis = window.MELOGLOW_AUDIO_ANALYSIS;
    const audible = !audio.paused && !audio.ended && !audio.muted && audio.volume > 0 && audio.readyState >= 3;
    pulse *= Math.exp(-dt / 0.18);
    if (!audible || !analysis || analysis.context.state !== 'running') {
      average = lastEnergy = 0;
      return pulse;
    }
    const { analyser, context } = analysis;
    if (!samples || samples.length !== analyser.frequencyBinCount) samples = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(samples);
    const hzPerBin = context.sampleRate / analyser.fftSize;
    const first = Math.max(1, Math.ceil(45 / hzPerBin));
    const end = Math.min(samples.length - 1, Math.floor(180 / hzPerBin));
    let energy = 0;
    for (let bin = first; bin <= end; bin++) energy += samples[bin] / 255;
    energy /= end - first + 1;
    if (!average) average = energy;
    const onset = energy > average * 1.10 + 0.015 && energy > lastEnergy + 0.012;
    if (onset && energy > 0.16 && now - lastBeat > 230) {
      pulse = Math.min(1, 0.55 + (energy - average) * 3);
      lastBeat = now;
    }
    average += (energy - average) * (1 - Math.exp(-dt / 0.7));
    lastEnergy = energy;
    return pulse;
  }

  function draw(now) {
    frame = requestAnimationFrame(draw);
    if (previous && now - previous < 12) return;
    const dt = Math.min(0.05, previous ? (now - previous) / 1000 : 1 / 60);
    previous = now;
    const t = now / 1000;
    const beat = bassPulse(now, dt);
    const playing = !audio.paused && !audio.ended && !audio.muted && audio.volume > 0 && audio.readyState >= 3;
    // One unhurried, downward head tilt every 19 seconds while waiting.
    const idleTime = t % 19;
    const idle = !playing && idleTime > 9 && idleTime < 15 ? Math.sin((idleTime - 9) / 6 * Math.PI) ** 2 : 0;
    const angle = follow(motion.angle, idle * 0.06 + Math.sin(t * 0.65) * 0.003 + beat * 0.035, dt, 15);
    const nod = follow(motion.nod, idle * 10 + beat * 32, dt, 18);
    const shoulders = follow(motion.shoulders, Math.sin(t * 1.4) * 1.3 + beat * 5, dt, 8);
    const tuck = follow(motion.tuck, idle * 0.012 + beat * 0.04, dt, 18);
    gl.useProgram(program);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform4f(poseLocation, angle, nod, shoulders, tuck);
    gl.drawArrays(gl.TRIANGLES, 0, 42 * 28 * 6);
  }

  function initialise() {
    if (ready || !image.naturalWidth) return;
    try {
      gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: false });
      if (!gl) return;
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      gl.viewport(0, 0, canvas.width, canvas.height);
      function shader(type, source) {
        const result = gl.createShader(type);
        gl.shaderSource(result, source);
        gl.compileShader(result);
        if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) throw new Error('Portrait shader unavailable');
        return result;
      }
      program = gl.createProgram();
      gl.attachShader(program, shader(gl.VERTEX_SHADER, `
        attribute vec2 uv;
        varying vec2 texCoord;
        uniform vec4 pose;
        void main() {
          texCoord = uv;
          vec2 p = uv * vec2(1672.0, 941.0);
          float rightSide = smoothstep(780.0, 1010.0, p.x);
          float head = rightSide * (1.0 - smoothstep(310.0, 570.0, p.y));
          float shoulders = rightSide * (1.0 - smoothstep(460.0, 900.0, p.y));
          vec2 neck = vec2(1156.0, 376.0);
          vec2 local = p - neck;
          float c = cos(pose.x), s = sin(pose.x);
          vec2 turned = vec2(c*local.x - s*local.y, s*local.x + c*local.y);
          turned.y *= 1.0 - pose.w;
          p += (turned - local + vec2(0.0, pose.y)) * head;
          p.y += shoulders * pose.z;
          gl_Position = vec4(p.x/836.0 - 1.0, 1.0 - p.y/470.5, 0.0, 1.0);
        }
      `));
      gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `
        precision mediump float;
        varying vec2 texCoord;
        uniform sampler2D photo;
        void main() { gl_FragColor = texture2D(photo, texCoord); }
      `));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Portrait program unavailable');
      gl.useProgram(program);
      const vertices = [];
      for (let y = 0; y < 28; y++) {
        for (let x = 0; x < 42; x++) {
          const l = x / 42, r = (x + 1) / 42, top = y / 28, bottom = (y + 1) / 28;
          vertices.push(l, top, r, top, l, bottom, l, bottom, r, top, r, bottom);
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
      const uvLocation = gl.getAttribLocation(program, 'uv');
      gl.enableVertexAttribArray(uvLocation);
      gl.vertexAttribPointer(uvLocation, 2, gl.FLOAT, false, 0, 0);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      poseLocation = gl.getUniformLocation(program, 'pose');
      ready = true;
      updateButton();
      toggle.hidden = false;
      sync();
    } catch {
      stop();
      toggle.hidden = true;
    }
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      visible = entries[0].isIntersecting;
      sync();
    }, { rootMargin: '40px' }).observe(canvas.parentElement);
  } else visible = true;
  image.addEventListener('load', initialise, { once: true });
  if (image.complete) initialise();
})();
