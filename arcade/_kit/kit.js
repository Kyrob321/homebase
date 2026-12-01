// Homebase game kit: the shared polish every Arcade game gets. Copy this file into each game's
// folder as kit.js (games must be self-contained so they work offline). Plain script, no imports.
//   Kit.sound   iPhone-safe sound effects (unlocks on first tap, remembers mute)
//   Kit.tutorial spotlight walkthrough with a pointing hand; runs once, replayable
//   Kit.fx      particles, floating text, screen shake, easing
//   Kit.store   small save/load helper
(function () {
  const Kit = {};

  // ---------- save ----------
  Kit.store = (key, defaults) => {
    let data = { ...defaults };
    try { data = { ...defaults, ...JSON.parse(localStorage.getItem(key) || '{}') }; } catch {}
    return { data, save() { try { localStorage.setItem(key, JSON.stringify(data)); } catch {} } };
  };

  // ---------- sound ----------
  const AC = window.AudioContext || window.webkitAudioContext;
  const snd = { ctx: null, buffers: {}, files: {}, muted: localStorage.getItem('kit.muted') === '1' };
  Kit.sound = {
    load(map) { Object.assign(snd.files, map); },
    get muted() { return snd.muted; },
    toggle() { snd.muted = !snd.muted; localStorage.setItem('kit.muted', snd.muted ? '1' : '0'); return snd.muted; },
    async unlock() {
      if (snd.ctx || !AC) return;
      snd.ctx = new AC();
      if (snd.ctx.state === 'suspended') await snd.ctx.resume().catch(() => {});
      await Promise.all(Object.entries(snd.files).map(async ([name, url]) => {
        try { snd.buffers[name] = await snd.ctx.decodeAudioData(await (await fetch(url)).arrayBuffer()); } catch {}
      }));
    },
    play(name, { vol = 0.8, rate = 1 } = {}) {
      if (snd.muted || !snd.ctx || !snd.buffers[name]) return;
      const src = snd.ctx.createBufferSource();
      const gain = snd.ctx.createGain();
      src.buffer = snd.buffers[name]; src.playbackRate.value = rate; gain.gain.value = vol;
      src.connect(gain).connect(snd.ctx.destination); src.start();
    },
  };
  ['pointerdown', 'touchend', 'keydown'].forEach((ev) => addEventListener(ev, () => Kit.sound.unlock(), { once: true, passive: true }));

  // ---------- effects ----------
  const parts = [];
  let shakeT = 0, shakeA = 0;
  Kit.fx = {
    ease: { out: (t) => 1 - (1 - t) ** 3, back: (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2 },
    burst(x, y, { n = 18, img = null, colors = ['#ffd23f', '#fff', '#ff7a1a'], speed = 260, life = 0.8, size = 10 } = {}) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, v = speed * (0.4 + Math.random() * 0.6);
        parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, t: 0, life: life * (0.7 + Math.random() * 0.6), img, c: colors[i % colors.length], s: size * (0.6 + Math.random() * 0.8), r: Math.random() * 6 });
      }
    },
    text(x, y, str, color = '#ffd23f') { parts.push({ x, y, vx: 0, vy: -60, t: 0, life: 0.9, text: str, c: color }); },
    shake(amount = 8, time = 0.25) { shakeA = amount; shakeT = time; },
    // Call inside your frame: Kit.fx.update(dt) before drawing, Kit.fx.applyShake(ctx) after clearing, Kit.fx.draw(ctx) last.
    update(dt) {
      for (const p of parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (!p.text) p.vy += 600 * dt; }
      for (let i = parts.length - 1; i >= 0; i--) if (parts[i].t > parts[i].life) parts.splice(i, 1);
      shakeT = Math.max(0, shakeT - dt);
    },
    applyShake(ctx) { if (shakeT > 0) ctx.translate((Math.random() - 0.5) * shakeA, (Math.random() - 0.5) * shakeA); },
    draw(ctx, font = 'bold 22px sans-serif') {
      for (const p of parts) {
        const k = 1 - p.t / p.life;
        ctx.save(); ctx.globalAlpha = Math.max(0, k);
        if (p.text) { ctx.font = font; ctx.textAlign = 'center'; ctx.fillStyle = '#000a'; ctx.fillText(p.text, p.x + 2, p.y + 2); ctx.fillStyle = p.c; ctx.fillText(p.text, p.x, p.y); }
        else if (p.img?.complete) { ctx.translate(p.x, p.y); ctx.rotate(p.r + p.t * 4); ctx.drawImage(p.img, -p.s, -p.s, p.s * 2, p.s * 2); }
        else { ctx.fillStyle = p.c; ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s * 0.6); }
        ctx.restore();
      }
    },
    get busy() { return parts.length > 0; },
  };

  // ---------- tutorial ----------
  // steps: [{ text, at?: () => ({ x, y, r }) | 'css selector', button?: 'Next' }]
  // Resolves when finished or skipped. Shown once per `key` unless force is true.
  const css = `.kt{position:fixed;inset:0;z-index:50;touch-action:none}.kt-dim{position:absolute;inset:0;background:radial-gradient(circle at var(--x) var(--y),transparent var(--r),rgba(0,0,0,.72) calc(var(--r) + 2px))}
  .kt-ring{position:absolute;left:var(--x);top:var(--y);width:calc(var(--r)*2);height:calc(var(--r)*2);margin:calc(var(--r)*-1) 0 0 calc(var(--r)*-1);border:3px solid #ffd23f;border-radius:50%;animation:ktp 1.1s ease-in-out infinite}
  @keyframes ktp{50%{transform:scale(1.12);opacity:.6}}.kt-hand{position:absolute;left:var(--x);top:calc(var(--y) + var(--r));width:56px;height:56px;margin-left:-14px;animation:kth .9s ease-in-out infinite}
  @keyframes kth{50%{transform:translateY(-10px)}}.kt-box{position:absolute;left:50%;transform:translateX(-50%);width:min(360px,calc(100vw - 32px));background:#fff;color:#111;border-radius:16px;padding:14px 16px;font:600 17px/1.35 system-ui,sans-serif;box-shadow:0 10px 30px #0008}
  .kt-row{display:flex;justify-content:space-between;align-items:center;margin-top:10px}.kt-row button{font:700 16px system-ui,sans-serif;border:0;border-radius:10px;padding:10px 18px;min-height:44px}
  .kt-next{background:#1f7a3a;color:#fff}.kt-skip{background:none;color:#666}.kt-dots{color:#999;font-size:13px}
  @media (prefers-reduced-motion:reduce){.kt-ring,.kt-hand{animation:none}}`;
  const hand = '<svg class="kt-hand" viewBox="0 0 64 64" aria-hidden="true"><path d="M26 6c3 0 5 2 5 5v17l3-1c3-1 6 1 6 4v2l3-1c3-1 6 1 6 4v2l2-1c3-1 6 1 6 4v12c0 8-6 13-14 13H34c-5 0-9-2-12-6L10 44c-2-3-1-6 2-7 2-1 5 0 6 2l3 4V11c0-3 2-5 5-5z" fill="#fff" stroke="#111" stroke-width="3" stroke-linejoin="round"/></svg>';
  Kit.tutorial = (steps, { key, force = false, onStep } = {}) => new Promise((done) => {
    if (!force && key && localStorage.getItem(key) === '1') return done(false);
    if (!document.getElementById('kt-css')) { const s = document.createElement('style'); s.id = 'kt-css'; s.textContent = css; document.head.appendChild(s); }
    const el = document.createElement('div');
    el.className = 'kt';
    document.body.appendChild(el);
    let i = 0;
    const finish = () => { el.remove(); if (key) localStorage.setItem(key, '1'); done(true); };
    const show = () => {
      const st = steps[i];
      onStep?.(i);
      let spot = { x: innerWidth / 2, y: innerHeight / 2, r: 0 };
      if (typeof st.at === 'function') spot = st.at();
      else if (typeof st.at === 'string') { const b = document.querySelector(st.at)?.getBoundingClientRect(); if (b) spot = { x: b.left + b.width / 2, y: b.top + b.height / 2, r: Math.max(b.width, b.height) / 2 + 10 }; }
      el.style.setProperty('--x', `${spot.x}px`); el.style.setProperty('--y', `${spot.y}px`); el.style.setProperty('--r', `${spot.r}px`);
      const below = spot.r && spot.y < innerHeight * 0.55;
      el.innerHTML = `<div class="kt-dim"></div>${spot.r ? `<div class="kt-ring"></div>${hand}` : ''}
        <div class="kt-box" style="${below ? `top:${Math.min(innerHeight - 190, spot.y + spot.r + 70)}px` : `bottom:${Math.max(24, innerHeight - spot.y + spot.r + 24)}px`}">
          <div>${st.text}</div>
          <div class="kt-row"><button class="kt-skip" type="button">Skip</button><span class="kt-dots">${i + 1} of ${steps.length}</span><button class="kt-next" type="button">${st.button || (i === steps.length - 1 ? "Let's go" : 'Next')}</button></div>
        </div>`;
      el.querySelector('.kt-next').onclick = () => { Kit.sound.play('click'); i++; i < steps.length ? show() : finish(); };
      el.querySelector('.kt-skip').onclick = finish;
    };
    show();
  });

  window.Kit = Kit;
})();
