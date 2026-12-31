/* ==========================================================================
   New Year Countdown — local page logic
   - Live countdown to a customizable target time
   - Canvas fireworks (rockets, bursts, trails, midnight finale)
   - Customizable background, side logos, text, intensity and optional sound
   - Everything is saved locally in this browser (localStorage + IndexedDB)
   ========================================================================== */

(() => {
  'use strict';

  const STORAGE_KEY = 'nyc-settings-v1';
  const DB_NAME = 'nyc-assets';
  const DB_STORE = 'images';

  const PRESETS = ['midnight-gold', 'emerald-aurora', 'royal-purple', 'crimson-party', 'ocean-blue', 'black-tie'];
  const DEFAULT_LOGO_LEFT = 'assets/logo-left.png';
  const DEFAULT_LOGO_RIGHT = 'assets/logo-right.png';
  const MAX_BG_BYTES = 12 * 1024 * 1024;
  const MAX_LOGO_BYTES = 5 * 1024 * 1024;
  const HUE_PALETTE = [42, 350, 200, 285, 145, 320, 25, 55, 185];

  const $ = (id) => document.getElementById(id);

  const el = {
    bg: $('bg'),
    bgTint: $('bgTint'),
    canvas: $('fireworks'),
    logoLeft: $('logoLeft'),
    logoRight: $('logoRight'),
    eyebrow: $('eyebrow'),
    headline: $('headline'),
    subtitle: $('subtitle'),
    countdown: $('countdown'),
    party: $('party'),
    days: $('days'),
    hours: $('hours'),
    minutes: $('minutes'),
    seconds: $('seconds'),
    soundBtn: $('soundBtn'),
    fsBtn: $('fsBtn'),
    settingsBtn: $('settingsBtn'),
    dialog: $('settings'),
    overlayRange: $('overlayRange'),
    overlayValue: $('overlayValue'),
    logoSizeRange: $('logoSizeRange'),
    logoSizeValue: $('logoSizeValue'),
    logoOpacityRange: $('logoOpacityRange'),
    logoOpacityValue: $('logoOpacityValue'),
    eyebrowInput: $('eyebrowInput'),
    headlineInput: $('headlineInput'),
    subtitleInput: $('subtitleInput'),
    targetInput: $('targetInput'),
    intensitySelect: $('intensitySelect'),
    scaleHeadlineRange: $('scaleHeadlineRange'),
    scaleHeadlineValue: $('scaleHeadlineValue'),
    scaleNumbersRange: $('scaleNumbersRange'),
    scaleNumbersValue: $('scaleNumbersValue'),
    scaleEyebrowRange: $('scaleEyebrowRange'),
    scaleEyebrowValue: $('scaleEyebrowValue'),
    scaleSubtitleRange: $('scaleSubtitleRange'),
    scaleSubtitleValue: $('scaleSubtitleValue'),
    bgFile: $('bgFile'),
    bgClear: $('bgClear'),
    logoLeftFile: $('logoLeftFile'),
    logoLeftClear: $('logoLeftClear'),
    logoRightFile: $('logoRightFile'),
    logoRightClear: $('logoRightClear'),
    logoPositionsReset: $('logoPositionsReset'),
    textPositionsReset: $('textPositionsReset'),
    testFinale: $('testFinale'),
    resetBtn: $('resetBtn'),
    doneBtn: $('doneBtn'),
    statusLine: $('statusLine'),
    presetRadios: Array.from(document.querySelectorAll('input[name="bgPreset"]')),
  };

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------------------------------------
     Dates & state
     ------------------------------------------------------------------------ */

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function toLocalInputValue(date) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  }

  function nextNewYearDate() {
    const now = new Date();
    // On New Year's Day keep today's midnight, so a reload keeps celebrating.
    const newYearsDay = now.getMonth() === 0 && now.getDate() === 1;
    return new Date(now.getFullYear() + (newYearsDay ? 0 : 1), 0, 1, 0, 0, 0, 0);
  }

  function defaultState() {
    const target = nextNewYearDate();
    return {
      eyebrow: 'Countdown to',
      headline: `New Year ${target.getFullYear()}`,
      subtitle: 'Here\u2019s to a bright and prosperous year ahead.',
      bgPreset: 'midnight-gold',
      overlay: 42,
      logoHeight: 150,
      logoOpacity: 100,
      intensity: 'medium',
      sound: false,
      target: toLocalInputValue(target),
      logoLeftPos: null,
      logoRightPos: null,
      eyebrowPos: null,
      headlinePos: null,
      countdownPos: null,
      subtitlePos: null,
      scaleHeadline: 100,
      scaleNumbers: 100,
      scaleEyebrow: 100,
      scaleSubtitle: 100,
    };
  }

  function isPosition(v) {
    return Boolean(v) && typeof v === 'object' && Number.isFinite(v.x) && Number.isFinite(v.y) && v.x >= 0 && v.x <= 100 && v.y >= 0 && v.y <= 100;
  }

  function clampNumber(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function loadState() {
    const base = defaultState();
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    } catch {
      saved = null;
    }
    if (!saved || typeof saved !== 'object') return base;

    const pick = (key, fallback, test) => {
      const v = saved[key];
      return test(v) ? v : fallback;
    };
    const isString = (v) => typeof v === 'string';
    const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

    return {
      eyebrow: pick('eyebrow', base.eyebrow, isString),
      headline: pick('headline', base.headline, isString),
      subtitle: pick('subtitle', base.subtitle, isString),
      bgPreset: pick('bgPreset', base.bgPreset, (v) => v === 'custom' || PRESETS.includes(v)),
      overlay: clampNumber(pick('overlay', base.overlay, isNum), 0, 85, base.overlay),
      logoHeight: clampNumber(pick('logoHeight', base.logoHeight, isNum), 50, 340, base.logoHeight),
      logoOpacity: clampNumber(pick('logoOpacity', base.logoOpacity, isNum), 20, 100, base.logoOpacity),
      intensity: pick('intensity', base.intensity, (v) => ['low', 'medium', 'high'].includes(v)),
      sound: pick('sound', base.sound, (v) => typeof v === 'boolean'),
      target: pick('target', base.target, (v) => isString(v) && !Number.isNaN(new Date(v).getTime())),
      logoLeftPos: pick('logoLeftPos', null, isPosition),
      logoRightPos: pick('logoRightPos', null, isPosition),
      eyebrowPos: pick('eyebrowPos', null, isPosition),
      headlinePos: pick('headlinePos', null, isPosition),
      countdownPos: pick('countdownPos', null, isPosition),
      subtitlePos: pick('subtitlePos', null, isPosition),
      scaleHeadline: clampNumber(pick('scaleHeadline', base.scaleHeadline, isNum), 50, 300, base.scaleHeadline),
      scaleNumbers: clampNumber(pick('scaleNumbers', base.scaleNumbers, isNum), 50, 300, base.scaleNumbers),
      scaleEyebrow: clampNumber(pick('scaleEyebrow', base.scaleEyebrow, isNum), 50, 250, base.scaleEyebrow),
      scaleSubtitle: clampNumber(pick('scaleSubtitle', base.scaleSubtitle, isNum), 50, 250, base.scaleSubtitle),
    };
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage unavailable — page still works for this session */
    }
  }

  let state = loadState();

  // Assets: Data URLs stored in IndexedDB. For logos, '' means "explicitly removed",
  // undefined means "never changed" and falls back to the bundled default logo.
  const assets = {
    bgImage: null,
    logoLeft: DEFAULT_LOGO_LEFT,
    logoRight: DEFAULT_LOGO_RIGHT,
  };

  /* ------------------------------------------------------------------------
     IndexedDB helpers
     ------------------------------------------------------------------------ */

  let dbPromise = null;

  function openDB() {
    if (!('indexedDB' in window)) return Promise.resolve(null);
    if (!dbPromise) {
      dbPromise = new Promise((resolve) => {
        try {
          const req = indexedDB.open(DB_NAME, 1);
          req.onupgradeneeded = () => {
            if (!req.result.objectStoreNames.contains(DB_STORE)) {
              req.result.createObjectStore(DB_STORE);
            }
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
    }
    return dbPromise;
  }

  async function idbGet(key) {
    const db = await openDB();
    if (!db) return undefined;
    return new Promise((resolve) => {
      try {
        const req = db.transaction(DB_STORE, 'readonly').objectStore(DB_STORE).get(key);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(undefined);
      } catch {
        resolve(undefined);
      }
    });
  }

  async function idbSet(key, value) {
    const db = await openDB();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).put(value, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  async function idbDel(key) {
    const db = await openDB();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).delete(key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  async function loadAssets() {
    const [bg, left, right] = await Promise.all([idbGet('bgImage'), idbGet('logoLeft'), idbGet('logoRight')]);
    assets.bgImage = typeof bg === 'string' && bg ? bg : null;
    assets.logoLeft = left === undefined ? DEFAULT_LOGO_LEFT : left || '';
    assets.logoRight = right === undefined ? DEFAULT_LOGO_RIGHT : right || '';
    if (state.bgPreset === 'custom' && !assets.bgImage) state.bgPreset = 'midnight-gold';
  }

  /* ------------------------------------------------------------------------
     Applying state to the page
     ------------------------------------------------------------------------ */

  function applyBackground() {
    const bg = el.bg;
    if (state.bgPreset === 'custom' && assets.bgImage) {
      bg.className = 'bg';
      bg.style.backgroundImage = `url("${assets.bgImage}")`;
    } else {
      const preset = PRESETS.includes(state.bgPreset) ? state.bgPreset : 'midnight-gold';
      bg.className = `bg is-preset preset-${preset}`;
      bg.style.backgroundImage = '';
    }
    el.bgTint.style.setProperty('--overlay', (state.overlay / 100).toFixed(2));
    el.bgTint.classList.toggle('no-overlay', state.overlay === 0);
  }

  const DEFAULT_LOGOS = new Set([DEFAULT_LOGO_LEFT, DEFAULT_LOGO_RIGHT]);

  function applyLogo(img, value, altText) {
    if (!value) {
      img.hidden = true;
      img.removeAttribute('src');
      return;
    }
    img.hidden = false;
    img.alt = altText;
    if (img.getAttribute('src') !== value) img.src = value;
  }

  function applyFreePosition(img, pos) {
    if (isPosition(pos)) {
      img.classList.add('placed');
      img.style.left = `${pos.x}%`;
      img.style.top = `${pos.y}%`;
      img.style.right = 'auto';
    } else {
      img.classList.remove('placed');
      img.style.left = '';
      img.style.top = '';
      img.style.right = '';
    }
  }

  function applyLogos() {
    applyLogo(el.logoLeft, assets.logoLeft, 'Left side logo');
    applyLogo(el.logoRight, assets.logoRight, 'Right side logo');
    applyMovablePositions();
    const root = document.documentElement.style;
    root.setProperty('--logo-h', `${state.logoHeight}px`);
    root.setProperty('--logo-opacity', (state.logoOpacity / 100).toFixed(2));
  }

  function applyMovablePositions() {
    applyFreePosition(el.logoLeft, state.logoLeftPos);
    applyFreePosition(el.logoRight, state.logoRightPos);
    applyFreePosition(el.eyebrow, state.eyebrowPos);
    applyFreePosition(el.headline, state.headlinePos);
    applyFreePosition(el.countdown, state.countdownPos);
    applyFreePosition(el.party, state.countdownPos);
    applyFreePosition(el.subtitle, state.subtitlePos);
  }

  function applyTextScales() {
    const root = document.documentElement.style;
    root.setProperty('--headline-scale', (state.scaleHeadline / 100).toFixed(2));
    root.setProperty('--num-scale', (state.scaleNumbers / 100).toFixed(2));
    root.setProperty('--eyebrow-scale', (state.scaleEyebrow / 100).toFixed(2));
    root.setProperty('--subtitle-scale', (state.scaleSubtitle / 100).toFixed(2));
  }

  function applySoundButton() {
    el.soundBtn.setAttribute('aria-pressed', String(state.sound));
    el.soundBtn.setAttribute('aria-label', `Firework sound: ${state.sound ? 'on' : 'off'}`);
    el.soundBtn.title = state.sound ? 'Firework sound is on' : 'Firework sound is off';
  }

  function applyText() {
    el.eyebrow.textContent = celebrating ? 'Welcome to' : state.eyebrow;
    el.headline.textContent = state.headline;
    el.subtitle.textContent = state.subtitle;
    document.title = state.headline || 'New Year Countdown';
  }

  function syncControls() {
    el.presetRadios.forEach((radio) => {
      radio.checked = radio.value === state.bgPreset;
    });
    el.overlayRange.value = String(state.overlay);
    el.overlayValue.textContent = `${state.overlay}%`;
    el.logoSizeRange.value = String(state.logoHeight);
    el.logoSizeValue.textContent = `${state.logoHeight} px`;
    el.logoOpacityRange.value = String(state.logoOpacity);
    el.logoOpacityValue.textContent = `${state.logoOpacity}%`;
    el.eyebrowInput.value = state.eyebrow;
    el.headlineInput.value = state.headline;
    el.subtitleInput.value = state.subtitle;
    el.targetInput.value = state.target;
    el.intensitySelect.value = state.intensity;
    el.scaleHeadlineRange.value = String(state.scaleHeadline);
    el.scaleHeadlineValue.textContent = `${state.scaleHeadline}%`;
    el.scaleNumbersRange.value = String(state.scaleNumbers);
    el.scaleNumbersValue.textContent = `${state.scaleNumbers}%`;
    el.scaleEyebrowRange.value = String(state.scaleEyebrow);
    el.scaleEyebrowValue.textContent = `${state.scaleEyebrow}%`;
    el.scaleSubtitleRange.value = String(state.scaleSubtitle);
    el.scaleSubtitleValue.textContent = `${state.scaleSubtitle}%`;
  }

  function applyAll() {
    applyBackground();
    applyLogos();
    applyTextScales();
    applySoundButton();
    applyText();
    syncControls();
  }

  function setStatus(message) {
    el.statusLine.textContent = message;
  }

  function update(patch) {
    Object.assign(state, patch);
    saveState();
  }

  /* ------------------------------------------------------------------------
     Countdown
     ------------------------------------------------------------------------ */

  let celebrating = false;
  let targetDate = null;

  function readTarget() {
    const parsed = new Date(state.target);
    return Number.isNaN(parsed.getTime()) ? nextNewYearDate() : parsed;
  }

  function refreshTargetLabel() {
    if (!targetDate) return;
    el.countdown.setAttribute(
      'aria-label',
      `Time remaining until ${state.headline || 'New Year'}: ${targetDate.toLocaleString()}`
    );
  }

  function setDigits(days, hours, minutes, seconds) {
    const d = String(days).padStart(2, '0');
    const h = pad2(hours);
    const m = pad2(minutes);
    const s = pad2(seconds);
    if (el.days.textContent !== d) el.days.textContent = d;
    if (el.hours.textContent !== h) el.hours.textContent = h;
    if (el.minutes.textContent !== m) el.minutes.textContent = m;
    if (el.seconds.textContent !== s) el.seconds.textContent = s;

    // A unit disappears once it and every larger unit have reached zero.
    el.days.parentElement.hidden = days === 0;
    el.hours.parentElement.hidden = days === 0 && hours === 0;
    el.minutes.parentElement.hidden = days === 0 && hours === 0 && minutes === 0;
  }

  function tick() {
    targetDate = readTarget();
    const now = Date.now();
    const diff = targetDate.getTime() - now;

    if (diff <= 0) {
      setDigits(0, 0, 0, 0);
      if (!celebrating) startCelebration();
      return;
    }

    if (celebrating) endCelebration();

    // Round up, so the count ends on 1 and never sits on 00 before midnight.
    const totalSeconds = Math.ceil(diff / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    setDigits(days, hours, minutes, seconds);

    // Rapid-fire pre-show during the last 10 seconds.
    if (totalSeconds <= 10) finaleUntil = Math.max(finaleUntil, performance.now() + 1100);
  }

  function startCelebration() {
    celebrating = true;
    document.body.classList.add('celebrating');
    el.party.hidden = false;
    applyText();
    triggerFinale(45000);
  }

  function endCelebration() {
    celebrating = false;
    document.body.classList.remove('celebrating');
    el.party.hidden = true;
    applyText();
  }

  /* ------------------------------------------------------------------------
     Fireworks engine
     ------------------------------------------------------------------------ */

  const canvas = el.canvas;
  const ctx = canvas.getContext('2d');
  let W = window.innerWidth;
  let H = window.innerHeight;
  let DPR = 1;

  const GRAVITY_ROCKET = 0.12;
  const MAX_PARTICLES = 3200;
  const rockets = [];
  const particles = [];
  let finaleUntil = 0;

  function resizeCanvas() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.max(1, Math.round(W * DPR));
    canvas.height = Math.max(1, Math.round(H * DPR));
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function pickHue() {
    return HUE_PALETTE[Math.floor(Math.random() * HUE_PALETTE.length)];
  }

  function isFinale() {
    return performance.now() < finaleUntil;
  }

  function addParticle(p) {
    if (particles.length >= MAX_PARTICLES) return;
    p.maxLife = p.life;
    particles.push(p);
  }

  function launchRocket(options = {}) {
    if (document.hidden) return;
    const hue = options.hue ?? pickHue();
    const x = options.x ?? W * (0.12 + Math.random() * 0.76);
    const startY = H + 10;
    const targetY = options.targetY ?? H * (0.14 + Math.random() * 0.3);
    const rise = Math.max(80, startY - targetY);
    const vy = -Math.sqrt(2 * GRAVITY_ROCKET * rise);
    const vx = ((W * 0.5 - x) / W) * 1.1 + (Math.random() - 0.5) * 0.9;

    rockets.push({
      x,
      y: startY,
      vx,
      vy,
      targetY,
      hue,
      big: Boolean(options.big),
      age: 0,
    });
    playLaunchSound();
  }

  function explode(x, y, hue, big) {
    const count = big ? 170 : 85 + Math.floor(Math.random() * 55);
    const baseSpeed = big ? 6.4 : 4.4 + Math.random() * 1.8;
    const ring = Math.random() < 0.38;
    const dualHue = pickHue();
    const dualMode = Math.random() < 0.45;

    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = ring ? baseSpeed * (0.88 + Math.random() * 0.18) : baseSpeed * Math.pow(Math.random(), 0.55);
      const life = (big ? 85 : 65) + Math.random() * 55;
      addParticle({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        hue: (dualMode && i % 4 === 0 ? dualHue : hue) + (Math.random() - 0.5) * 24,
        sat: 100,
        light: 55 + Math.random() * 25,
        life,
        size: (big ? 2.2 : 1.8) + Math.random() * 0.9,
        drag: 0.984,
        gravity: 0.045,
        glitter: Math.random() < 0.22,
      });
    }

    // Bright core flash.
    addParticle({
      x,
      y,
      vx: 0,
      vy: 0,
      hue,
      sat: 100,
      light: 92,
      life: 9,
      size: big ? 7 : 5,
      drag: 1,
      gravity: 0,
      glitter: false,
    });

    playBoom(big);
  }

  function updateWorld(f) {
    // Rockets
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.age += f;
      r.x += r.vx * f;
      r.y += r.vy * f;
      r.vy += GRAVITY_ROCKET * f;

      // Trail sparks behind the rocket.
      if (particles.length < MAX_PARTICLES) {
        addParticle({
          x: r.x + (Math.random() - 0.5) * 2,
          y: r.y + (Math.random() - 0.5) * 2,
          vx: (Math.random() - 0.5) * 0.6 - r.vx * 0.15,
          vy: (Math.random() * 0.8) - r.vy * 0.08,
          hue: r.hue,
          sat: 100,
          light: 72 + Math.random() * 18,
          life: 16 + Math.random() * 18,
          size: 1.1 + Math.random() * 0.9,
          drag: 0.95,
          gravity: 0.025,
          glitter: false,
        });
      }

      if (r.vy >= -0.7 || r.y <= r.targetY) {
        explode(r.x, r.y, r.hue, r.big);
        rockets.splice(i, 1);
      }
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      const drag = Math.pow(p.drag, f);
      p.vx *= drag;
      p.vy = p.vy * drag + p.gravity * f;
      p.x += p.vx * f;
      p.y += p.vy * f;
      p.life -= f;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  function drawWorld() {
    // Fade previous frame slightly to create glowing trails.
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    ctx.fillRect(0, 0, W, H);

    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    for (const p of particles) {
      const ratio = Math.max(0, p.life / p.maxLife);
      let alpha = Math.min(1, ratio * 1.35);
      if (p.glitter) alpha *= 0.55 + 0.45 * Math.abs(Math.sin(p.life * 0.55));
      if (alpha <= 0.01) continue;

      const tail = p.drag === 1 ? 0 : 2.4;
      ctx.strokeStyle = `hsla(${p.hue}, ${p.sat}%, ${p.light}%, ${alpha.toFixed(3)})`;
      ctx.lineWidth = p.size * (0.5 + ratio * 0.5);
      ctx.beginPath();
      ctx.moveTo(p.x - p.vx * tail, p.y - p.vy * tail);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }

    ctx.globalCompositeOperation = 'source-over';
  }

  function intensityInterval() {
    if (isFinale()) return prefersReducedMotion ? 420 : 115;
    const base = state.intensity === 'low' ? 1250 : state.intensity === 'high' ? 300 : 620;
    return base * (prefersReducedMotion ? 2.4 : 1);
  }

  let lastFrame = performance.now();
  let launchCountdown = 500;

  function frame(now) {
    const dt = Math.min(60, now - lastFrame);
    lastFrame = now;
    const f = dt / 16.6667;

    launchCountdown -= dt;
    if (launchCountdown <= 0) {
      if (particles.length < MAX_PARTICLES - 300 && rockets.length < 28) {
        if (isFinale()) {
          const burst = prefersReducedMotion ? 1 : 1 + Math.floor(Math.random() * 3);
          for (let i = 0; i < burst; i++) {
            launchRocket({ big: Math.random() < 0.4, hue: pickHue(), x: W * (0.1 + Math.random() * 0.8) });
          }
        } else {
          launchRocket({ hue: pickHue() });
        }
      }
      launchCountdown = intensityInterval() * (0.65 + Math.random() * 0.7);
    }

    updateWorld(f);
    drawWorld();
    requestAnimationFrame(frame);
  }

  function triggerFinale(durationMs) {
    finaleUntil = Math.max(finaleUntil, performance.now() + durationMs);

    if (!prefersReducedMotion) {
      document.body.classList.remove('finale-flash');
      // Force reflow so the flash animation restarts.
      void document.body.offsetWidth;
      document.body.classList.add('finale-flash');
    }

    if (state.sound) ensureAudio();

    const shells = prefersReducedMotion ? 4 : 16;
    for (let i = 0; i < shells; i++) {
      setTimeout(() => launchRocket({ big: i % 3 === 0, hue: pickHue(), x: W * (0.1 + Math.random() * 0.8) }), i * 85);
    }
    if (!prefersReducedMotion) {
      setTimeout(() => {
        if (!isFinale()) return;
        for (let i = 0; i < 10; i++) {
          setTimeout(() => launchRocket({ big: true, hue: pickHue(), x: W * (0.1 + Math.random() * 0.8) }), i * 70);
        }
      }, 1800);
    }
  }

  /* ------------------------------------------------------------------------
     Optional firework sound (Web Audio, synthesized — no audio files)
     ------------------------------------------------------------------------ */

  let audioCtx = null;
  let noiseBuffer = null;
  let lastBoomAt = 0;

  function ensureAudio() {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    if (!audioCtx) {
      try {
        audioCtx = new AudioCtor();
      } catch {
        audioCtx = null;
        return null;
      }
    }
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  }

  function getNoiseBuffer(ctxInstance) {
    if (noiseBuffer) return noiseBuffer;
    const length = Math.floor(ctxInstance.sampleRate * 1.2);
    noiseBuffer = ctxInstance.createBuffer(1, length, ctxInstance.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return noiseBuffer;
  }

  function audioReady() {
    return state.sound && audioCtx && audioCtx.state === 'running';
  }

  function playLaunchSound() {
    if (!audioReady() || finaleUntil < performance.now() && Math.random() < 0.35) return;
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(760, t + 0.42);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.018, t + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + 0.5);
  }

  function playBoom(big) {
    if (!audioReady()) return;
    const nowMs = performance.now();
    if (nowMs - lastBoomAt < 70) return;
    lastBoomAt = nowMs;

    const t = audioCtx.currentTime;
    const volume = big ? 0.3 : 0.2;

    // Low thump.
    const thump = audioCtx.createOscillator();
    const thumpGain = audioCtx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(big ? 74 : 62, t);
    thump.frequency.exponentialRampToValueAtTime(36, t + 0.3);
    thumpGain.gain.setValueAtTime(volume, t);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    thump.connect(thumpGain).connect(audioCtx.destination);
    thump.start(t);
    thump.stop(t + 0.42);

    // Noise crackle.
    const src = audioCtx.createBufferSource();
    src.buffer = getNoiseBuffer(audioCtx);
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(big ? 1400 : 1000, t);
    filter.frequency.exponentialRampToValueAtTime(220, t + (big ? 0.85 : 0.6));
    const noiseGain = audioCtx.createGain();
    noiseGain.gain.setValueAtTime(volume * 0.85, t);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, t + (big ? 0.9 : 0.65));
    src.connect(filter).connect(noiseGain).connect(audioCtx.destination);
    src.start(t);
    src.stop(t + 1);
  }

  /* ------------------------------------------------------------------------
     Dialog wiring
     ------------------------------------------------------------------------ */

  function wireDialog() {
    // Fallback for browsers without Invoker Commands (command / commandfor).
    if (!('commandForElement' in HTMLButtonElement.prototype)) {
      document.querySelectorAll('[commandfor]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const dialog = document.getElementById(btn.getAttribute('commandfor'));
          if (!dialog) return;
          const command = btn.getAttribute('command');
          if (command === 'show-modal') dialog.showModal();
          else if (command === 'close') dialog.close();
        });
      });
    }

    // Fallback for light dismiss on browsers without `closedby`.
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
        const outside = (event) => {
          const rect = dialog.getBoundingClientRect();
          return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
        };
        let pressedOutside = false;
        dialog.addEventListener('pointerdown', (event) => {
          pressedOutside = outside(event);
        });
        dialog.addEventListener('pointerup', (event) => {
          if (pressedOutside && outside(event)) dialog.close();
          pressedOutside = false;
        });
      }
    }

    el.dialog.addEventListener('close', () => {
      setStatus('');
    });

    el.doneBtn.addEventListener('click', () => el.dialog.close());
    el.settingsBtn.addEventListener('click', () => setStatus(''));
  }

  function readFileAsDataURL(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Could not read the file.'));
      reader.readAsDataURL(file);
    });
  }

  function wireSettings() {
    // Background preset swatches
    el.presetRadios.forEach((radio) => {
      radio.addEventListener('change', () => {
        if (!radio.checked) return;
        update({ bgPreset: radio.value });
        applyBackground();
        setStatus('');
      });
    });

    el.overlayRange.addEventListener('input', () => {
      state.overlay = clampNumber(el.overlayRange.value, 0, 85, 42);
      el.overlayValue.textContent = `${state.overlay}%`;
      applyBackground();
      saveState();
    });

    el.logoSizeRange.addEventListener('input', () => {
      state.logoHeight = clampNumber(el.logoSizeRange.value, 50, 340, 150);
      el.logoSizeValue.textContent = `${state.logoHeight} px`;
      document.documentElement.style.setProperty('--logo-h', `${state.logoHeight}px`);
      saveState();
    });

    el.logoOpacityRange.addEventListener('input', () => {
      state.logoOpacity = clampNumber(el.logoOpacityRange.value, 20, 100, 100);
      el.logoOpacityValue.textContent = `${state.logoOpacity}%`;
      document.documentElement.style.setProperty('--logo-opacity', (state.logoOpacity / 100).toFixed(2));
      saveState();
    });

    const bindText = (input, key) => {
      input.addEventListener('input', () => {
        update({ [key]: input.value });
        applyText();
      });
    };
    bindText(el.eyebrowInput, 'eyebrow');
    bindText(el.headlineInput, 'headline');
    bindText(el.subtitleInput, 'subtitle');

    el.targetInput.addEventListener('change', () => {
      if (!el.targetInput.value || Number.isNaN(new Date(el.targetInput.value).getTime())) {
        el.targetInput.value = state.target;
        return;
      }
      update({ target: el.targetInput.value });
      targetDate = readTarget();
      refreshTargetLabel();
      tick();
      setStatus('Countdown target updated.');
    });

    el.intensitySelect.addEventListener('change', () => {
      update({ intensity: el.intensitySelect.value });
    });

    // Text & number size sliders (percent of default size)
    const wireScale = (range, valueLabel, key, cssVar, suffix = '%') => {
      range.addEventListener('input', () => {
        const max = Number(range.max);
        const min = Number(range.min);
        state[key] = clampNumber(range.value, min, max, 100);
        valueLabel.textContent = `${state[key]}${suffix}`;
        document.documentElement.style.setProperty(cssVar, (state[key] / 100).toFixed(2));
        saveState();
      });
    };
    wireScale(el.scaleHeadlineRange, el.scaleHeadlineValue, 'scaleHeadline', '--headline-scale');
    wireScale(el.scaleNumbersRange, el.scaleNumbersValue, 'scaleNumbers', '--num-scale');
    wireScale(el.scaleEyebrowRange, el.scaleEyebrowValue, 'scaleEyebrow', '--eyebrow-scale');
    wireScale(el.scaleSubtitleRange, el.scaleSubtitleValue, 'scaleSubtitle', '--subtitle-scale');

    // Background upload
    el.bgFile.addEventListener('change', async () => {
      const file = el.bgFile.files && el.bgFile.files[0];
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        setStatus('Please choose an image file.');
        el.bgFile.value = '';
        return;
      }
      if (file.size > MAX_BG_BYTES) {
        setStatus('That image is larger than 12 MB. Please pick a smaller one.');
        el.bgFile.value = '';
        return;
      }
      try {
        setStatus('Loading background…');
        const dataUrl = await readFileAsDataURL(file);
        const saved = await idbSet('bgImage', dataUrl);
        if (!saved) {
          setStatus('Browser storage is unavailable, so the background could not be saved.');
          return;
        }
        assets.bgImage = dataUrl;
        update({ bgPreset: 'custom' });
        el.presetRadios.forEach((radio) => {
          radio.checked = false;
        });
        applyBackground();
        setStatus('Background updated.');
      } catch {
        setStatus('Could not load that image.');
      } finally {
        el.bgFile.value = '';
      }
    });

    el.bgClear.addEventListener('click', async () => {
      assets.bgImage = null;
      await idbDel('bgImage');
      if (state.bgPreset === 'custom') update({ bgPreset: 'midnight-gold' });
      syncControls();
      applyBackground();
      setStatus('Custom background removed.');
    });

    // Side logos
    const wireLogo = (fileInput, key, label) => {
      fileInput.addEventListener('change', async () => {
        const file = fileInput.files && fileInput.files[0];
        if (!file) return;
        if (!file.type.startsWith('image/')) {
          setStatus('Please choose an image file.');
          fileInput.value = '';
          return;
        }
        if (file.size > MAX_LOGO_BYTES) {
          setStatus('That logo is larger than 5 MB. Please pick a smaller one.');
          fileInput.value = '';
          return;
        }
        try {
          setStatus(`Loading ${label.toLowerCase()}…`);
          const dataUrl = await readFileAsDataURL(file);
          const saved = await idbSet(key, dataUrl);
          if (!saved) {
            setStatus('Browser storage is unavailable, so the logo could not be saved.');
            return;
          }
          assets[key] = dataUrl;
          applyLogos();
          setStatus(`${label} updated.`);
        } catch {
          setStatus('Could not load that image.');
        } finally {
          fileInput.value = '';
        }
      });
    };

    wireLogo(el.logoLeftFile, 'logoLeft', 'Left logo');
    wireLogo(el.logoRightFile, 'logoRight', 'Right logo');

    const wireLogoClear = (button, key, label) => {
      button.addEventListener('click', async () => {
        assets[key] = '';
        await idbSet(key, '');
        applyLogos();
        setStatus(`${label} removed.`);
      });
    };
    wireLogoClear(el.logoLeftClear, 'logoLeft', 'Left logo');
    wireLogoClear(el.logoRightClear, 'logoRight', 'Right logo');

    // Put both logos back on the sides.
    el.logoPositionsReset.addEventListener('click', () => {
      update({ logoLeftPos: null, logoRightPos: null });
      applyMovablePositions();
      setStatus('Logo positions reset to the sides.');
    });

    // Put all text and number blocks back in the center.
    el.textPositionsReset.addEventListener('click', () => {
      update({ eyebrowPos: null, headlinePos: null, countdownPos: null, subtitlePos: null });
      applyMovablePositions();
      setStatus('Text and number positions reset to the center.');
    });

    // Preview finale (closes the dialog so the show is visible)
    el.testFinale.addEventListener('click', () => {
      el.dialog.close();
      triggerFinale(18000);
    });

    // Reset everything
    el.resetBtn.addEventListener('click', async () => {
      state = defaultState();
      saveState();
      assets.bgImage = null;
      assets.logoLeft = DEFAULT_LOGO_LEFT;
      assets.logoRight = DEFAULT_LOGO_RIGHT;
      await Promise.all([idbDel('bgImage'), idbDel('logoLeft'), idbDel('logoRight')]);
      finaleUntil = 0;
      targetDate = readTarget();
      refreshTargetLabel();
      applyAll();
      tick();
      setStatus('Everything reset to defaults.');
    });
  }

  /* ------------------------------------------------------------------------
     Free logo placement (drag anywhere on the screen, position saved as %)
     ------------------------------------------------------------------------ */

  function centerPositionOf(img) {
    const rect = img.getBoundingClientRect();
    return {
      x: ((rect.left + rect.width / 2) / window.innerWidth) * 100,
      y: ((rect.top + rect.height / 2) / window.innerHeight) * 100,
    };
  }

  function wireFreeDrag(img, key) {
    let drag = null;

    const setPosition = (pos) => {
      img.classList.add('placed');
      img.style.left = `${pos.x}%`;
      img.style.top = `${pos.y}%`;
      img.style.right = 'auto';
    };

    const commit = (pos) => {
      update({ [key]: { x: Math.round(pos.x * 10) / 10, y: Math.round(pos.y * 10) / 10 } });
    };

    img.addEventListener('pointerdown', (event) => {
      if (img.hidden) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.preventDefault();

      const rect = img.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      drag = {
        pointerId: event.pointerId,
        offsetX: event.clientX - centerX,
        offsetY: event.clientY - centerY,
        halfW: rect.width / 2,
        halfH: rect.height / 2,
        last: { x: (centerX / window.innerWidth) * 100, y: (centerY / window.innerHeight) * 100 },
      };
      try {
        img.setPointerCapture(event.pointerId);
      } catch {
        /* pointer capture not available — dragging still works inside the logo */
      }
      img.classList.add('dragging');
      setPosition(drag.last);
    });

    img.addEventListener('pointermove', (event) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      // Keep the whole logo inside the screen.
      const x = Math.min(vw - drag.halfW, Math.max(drag.halfW, event.clientX - drag.offsetX));
      const y = Math.min(vh - drag.halfH, Math.max(drag.halfH, event.clientY - drag.offsetY));
      const pos = { x: (x / vw) * 100, y: (y / vh) * 100 };
      drag.last = pos;
      setPosition(pos);
    });

    const finish = (event) => {
      if (!drag || (event && event.pointerId !== drag.pointerId)) return;
      const pos = drag.last;
      try {
        img.releasePointerCapture(drag.pointerId);
      } catch {
        /* already released */
      }
      drag = null;
      img.classList.remove('dragging');
      commit(pos);
    };

    img.addEventListener('pointerup', finish);
    img.addEventListener('pointercancel', finish);

    // Keyboard: focus a logo and nudge it with the arrow keys (Shift = 5%), Home = back to side.
    img.addEventListener('keydown', (event) => {
      if (img.hidden) return;
      const current = state[key] || centerPositionOf(img);
      const step = event.shiftKey ? 5 : 1;
      let next = null;

      if (event.key === 'ArrowLeft') next = { x: current.x - step, y: current.y };
      else if (event.key === 'ArrowRight') next = { x: current.x + step, y: current.y };
      else if (event.key === 'ArrowUp') next = { x: current.x, y: current.y - step };
      else if (event.key === 'ArrowDown') next = { x: current.x, y: current.y + step };
      else if (event.key === 'Home') {
        event.preventDefault();
        update({ [key]: null });
        applyMovablePositions();
        return;
      }
      if (!next) return;

      event.preventDefault();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const rect = img.getBoundingClientRect();
      const minX = (rect.width / 2 / vw) * 100;
      const maxX = 100 - minX;
      const minY = (rect.height / 2 / vh) * 100;
      const maxY = 100 - minY;
      next.x = Math.min(Math.max(next.x, minX), Math.max(minX, maxX));
      next.y = Math.min(Math.max(next.y, minY), Math.max(minY, maxY));
      setPosition(next);
      commit(next);
    });
  }

  /* ------------------------------------------------------------------------
     Top bar controls & keyboard
     ------------------------------------------------------------------------ */

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      const root = document.documentElement;
      if (root.requestFullscreen) root.requestFullscreen().catch(() => {});
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }

  // In fullscreen, hide the buttons and the mouse pointer after a short pause.
  let idleTimer = 0;

  function showControls() {
    document.body.classList.remove('idle');
    clearTimeout(idleTimer);
    if (!document.fullscreenElement) return;
    idleTimer = setTimeout(() => {
      if (!el.dialog.open) document.body.classList.add('idle');
    }, 3000);
  }

  // Keep the screen from sleeping while the countdown is visible.
  let wakeLock = null;

  async function keepScreenAwake() {
    if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
    if (wakeLock && !wakeLock.released) return;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
    } catch {
      /* not allowed right now, such as on battery saver */
    }
  }

  function syncFullscreenButton() {
    const active = Boolean(document.fullscreenElement);
    document.body.classList.toggle('is-fullscreen', active);
    el.fsBtn.setAttribute('aria-label', active ? 'Exit fullscreen' : 'Enter fullscreen');
    el.fsBtn.title = active ? 'Exit fullscreen (F)' : 'Fullscreen (F)';
    showControls();
  }

  function wireTopBar() {
    el.soundBtn.addEventListener('click', () => {
      state.sound = !state.sound;
      saveState();
      applySoundButton();
      if (state.sound) ensureAudio();
    });

    el.fsBtn.addEventListener('click', toggleFullscreen);
    document.addEventListener('fullscreenchange', syncFullscreenButton);
    syncFullscreenButton();

    ['pointermove', 'pointerdown', 'keydown'].forEach((type) => {
      document.addEventListener(type, showControls, { passive: true });
    });
    document.addEventListener('visibilitychange', keepScreenAwake);
    document.addEventListener('pointerdown', keepScreenAwake, { passive: true });
    keepScreenAwake();

    document.addEventListener('keydown', (event) => {
      if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return;
      const target = event.target;
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
      if (typing || el.dialog.open) return;
      if (event.key === 'f' || event.key === 'F') {
        event.preventDefault();
        toggleFullscreen();
      }
    });

    // Audio needs a user gesture in most browsers; unlock it on the first interaction.
    document.addEventListener(
      'pointerdown',
      () => {
        if (state.sound) ensureAudio();
      },
      { passive: true }
    );

    // Keep multiple open tabs in sync with saved settings.
    window.addEventListener('storage', (event) => {
      if (event.key !== STORAGE_KEY) return;
      state = loadState();
      targetDate = readTarget();
      refreshTargetLabel();
      applyAll();
      tick();
    });
  }

  /* ------------------------------------------------------------------------
     Init
     ------------------------------------------------------------------------ */

  async function init() {
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    wireDialog();
    wireSettings();
    wireTopBar();
    wireFreeDrag(el.logoLeft, 'logoLeftPos');
    wireFreeDrag(el.logoRight, 'logoRightPos');
    wireFreeDrag(el.eyebrow, 'eyebrowPos');
    wireFreeDrag(el.headline, 'headlinePos');
    wireFreeDrag(el.countdown, 'countdownPos');
    wireFreeDrag(el.party, 'countdownPos');
    wireFreeDrag(el.subtitle, 'subtitlePos');

    await loadAssets();
    targetDate = readTarget();
    refreshTargetLabel();
    applyAll();
    tick();
    setInterval(tick, 250);

    requestAnimationFrame((now) => {
      lastFrame = now;
      requestAnimationFrame(frame);
    });

    // Gentle opening volley so the page feels alive right away.
    if (!prefersReducedMotion) {
      setTimeout(() => launchRocket(), 450);
      setTimeout(() => launchRocket(), 1150);
      setTimeout(() => launchRocket({ big: true }), 1900);
    }
  }

  init();
})();
