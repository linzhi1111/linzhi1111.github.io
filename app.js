/* Rendering has no external dependencies. MediaPipe is loaded only after camera opt-in. */
(() => {
  'use strict';
  const cover = document.getElementById('christmas-cover');
  const experience = document.getElementById('christmas-experience');
  let entered = false;
  document.getElementById('enter-christmas').addEventListener('click', () => {
    if (entered) return;
    entered = true;
    experience.hidden = false; experience.inert = false;
    document.body.classList.remove('cover-active');
    cover.inert = true; cover.classList.add('cover-leaving');
    startChristmas();
    document.getElementById('camera').focus({ preventScroll: true });
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || typeof cover.animate !== 'function') cover.hidden = true;
    else {
      const transition = cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 850, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'forwards' });
      transition.finished.catch(() => {}).then(() => { cover.hidden = true; transition.cancel(); });
    }
  });
  function startChristmas() {
  const $ = id => document.getElementById(id);
  const canvas = $('scene'), ctx = canvas.getContext('2d', { alpha: false });
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const state = { spread: 0, targetSpread: 0, yaw: 0, targetYaw: 0, zoom: 1, targetZoom: 1, panX: 0, panY: 0, targetPanX: 0, targetPanY: 0, snow: true, theme: 'festive', dragging: false };
  const palettes = {
    festive: { gold: '#ffe19a', green: '#91bd41', red: '#ff334f', white: '#fffbe1', blue: '#89d7ef', violet: '#c98adb', halo: '124,135,44' },
    aurora: { gold: '#ffdc89', green: '#42e8ae', red: '#ff6bb2', white: '#edfaff', blue: '#64bfff', violet: '#b48aff', halo: '106,103,218' },
    gold: { gold: '#efcc85', green: '#6d9a72', red: '#dc7971', white: '#fff1d0', halo: '143,110,49' },
    ice: { gold: '#b7e3ff', green: '#5a9bba', red: '#b0a0e6', white: '#edfaff', halo: '65,126,165' },
    rose: { gold: '#efb3c7', green: '#9e718e', red: '#e3937e', white: '#fff0e7', halo: '151,82,108' }
  };
  let w = 0, h = 0, mobile = false, scale = 1, centerX = 0, centerY = 0, baseCenterX = 0, baseCenterY = 0;
  let seed = 251225;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const mix = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const points = [], snowflakes = [], dust = [], sparks = [], branches = [];
  const backdrop = document.createElement('canvas');
  let burstAt = -Infinity;
  let fireworks = [], toastTimer = null;
  const sprites = {};
  const photoOrnaments = TreePhotos.create({ announce });
  function makeDecorations() {
    const theme = palettes[state.theme];
    for (let variant = 0; variant < 3; variant++) {
      const twig = document.createElement('canvas'); twig.width = 160; twig.height = 80;
      const c = twig.getContext('2d');
      const natural = ['festive', 'gold', 'aurora'].includes(state.theme);
      const greens = natural ? ['#244e27', '#3d722b', '#81a63b', '#a5ba51'] : ['#253e4c', theme.green, theme.gold, theme.white];
      c.strokeStyle = natural ? '#746a30' : theme.green; c.lineWidth = 1.1;
      c.beginPath(); c.moveTo(5, 40); c.quadraticCurveTo(70, 46, 151, 31); c.stroke();
      for (let i = 0; i < 38; i++) {
        const x = 11 + i * 3.6, y = 40 - Math.pow(x / 155, 2) * 9;
        const length = (1 - x / 180) * (17 + ((i * 17 + variant * 7) % 11));
        for (const sign of [-1, 1]) {
          c.strokeStyle = greens[(i + variant) % greens.length]; c.lineWidth = .8;
          c.beginPath(); c.moveTo(x - 5, y); c.lineTo(x + length * .68, y + sign * length); c.stroke();
          c.globalAlpha = .48; c.beginPath(); c.moveTo(x - 4, y); c.lineTo(x + length * .85, y + sign * length * .72); c.stroke(); c.globalAlpha = 1;
        }
      }
      sprites['branch' + variant] = twig;
    }
    const colors = ['festive', 'gold', 'aurora'].includes(state.theme) ? ['#df173c', '#e8b849', '#a967c2'] : [theme.red, theme.gold, theme.blue || theme.white];
    colors.forEach((color, index) => {
      const ball = document.createElement('canvas'); ball.width = 72; ball.height = 84;
      const c = ball.getContext('2d');
      c.strokeStyle = '#d8bd75'; c.lineWidth = 1.6; c.beginPath(); c.arc(36, 9, 4, Math.PI, Math.PI * 2); c.stroke();
      c.fillStyle = '#d8b868'; c.fillRect(30, 10, 12, 7);
      const gradient = c.createRadialGradient(26, 29, 2, 38, 47, 34);
      gradient.addColorStop(0, '#fff5dd'); gradient.addColorStop(.1, color); gradient.addColorStop(.55, color); gradient.addColorStop(1, '#230f20');
      c.fillStyle = gradient; c.beginPath(); c.arc(36, 47, 29, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#fff1bb99'; c.lineWidth = .7; c.beginPath(); c.arc(36, 47, 28, .9, 3.9); c.stroke();
      c.fillStyle = '#ffffffc0'; c.beginPath(); c.ellipse(26, 30, 3.5, 6, .5, 0, Math.PI * 2); c.fill();
      for (let i = 0; i < 22; i++) {
        const a = i * 2.39996, r = Math.sqrt(i / 22) * 25;
        c.fillStyle = i % 2 ? '#ffe4b16b' : '#460b2688'; c.beginPath(); c.arc(36 + Math.cos(a) * r, 47 + Math.sin(a) * r, 1.1, 0, Math.PI * 2); c.fill();
      }
      sprites['ball' + index] = ball;
    });
  }
  function makeSprites() {
    makeDecorations();
    const p = palettes[state.theme];
    for (const name of ['gold', 'green', 'red', 'white', 'blue', 'violet']) {
      const c = document.createElement('canvas'); c.width = c.height = 48;
      const cctx = c.getContext('2d');
      const g = cctx.createRadialGradient(24, 24, 0, 24, 24, 24);
      const color = p[name] || p.gold;
      g.addColorStop(0, '#ffffff'); g.addColorStop(.07, color + 'ff');
      g.addColorStop(.2, color + 'a0'); g.addColorStop(.48, color + '28'); g.addColorStop(1, color + '00');
      cctx.fillStyle = g; cctx.fillRect(0, 0, 48, 48); sprites[name] = c;
    }
  }
  function addPoint(x, y, z, type, size) {
    const angle = random() * Math.PI * 2, cy = random() * 2 - 1;
    const r = 1.15 + random() * 1.35, ring = Math.sqrt(1 - cy * cy);
    points.push({ x, y, z, ex: Math.cos(angle) * ring * r, ey: cy * r * .85, ez: Math.sin(angle) * ring * r,
      tint: Math.floor(random() * 6), ribbon: null, glint: random() < .022, type, size, phase: random() * Math.PI * 2, speed: .7 + random(), sx: 0, sy: 0, depth: 0, radius: 1 });
  }
  for (let i = 0; i < 2350; i++) {
    const q = random(), a = random() * Math.PI * 2;
    const branch = .88 + .12 * Math.sin(q * Math.PI * 22);
    const r = (1 - q) * .94 * (.45 + .55 * Math.sqrt(random())) * branch;
    addPoint(Math.cos(a) * r, q * 2.5 - 1.25, Math.sin(a) * r, random() < .27 ? 'gold' : 'green', .6 + random() * .7);
  }
  for (let lane = 0; lane < 2; lane++) {
    for (let i = 0; i < 600; i++) {
      const q = i / 600, a = q * Math.PI * 2 * 4.4 + lane * Math.PI;
      const r = (1 - q) * 1.01 + .018;
      addPoint(Math.cos(a) * r, q * 2.5 - 1.25, Math.sin(a) * r, lane ? 'white' : 'gold', .85 + random() * .65);
      points[points.length - 1].ribbon = { q, angle: a, r, lane };
    }
  }
  for (let i = 0; i < 86; i++) {
    const q = .05 + random() * .88, a = random() * Math.PI * 2;
    const r = (1 - q) * .9;
    addPoint(Math.cos(a) * r, q * 2.5 - 1.25, Math.sin(a) * r, i % 3 ? 'red' : 'white', 2 + random() * 1.5);
    points[points.length - 1].ornament = i % 7 < 5 ? 0 : i % 7 === 5 ? 1 : 2;
  }
  // Layered radial boughs supply the photographic reference's uneven, needle-rich silhouette.
  for (let tier = 0; tier < 21; tier++) {
    const q = tier / 21, count = 9 + (tier % 3);
    for (let i = 0; i < count; i++) {
      const angle = i / count * Math.PI * 2 + tier * 1.73;
      const r = (1 - q) * (.87 + random() * .20);
      const y = q * 2.5 - 1.22;
      branches.push({ x: Math.cos(angle) * r, y: y + .035 + random() * .06, z: Math.sin(angle) * r,
        bx: Math.cos(angle) * r * .025, by: y + .11, bz: Math.sin(angle) * r * .025, variant: i % 3, angle, depth: 0 });
    }
  }
  for (let i = 0; i < 100; i++) snowflakes.push({ x: random(), y: random(), size: .4 + random() * 1.5, speed: .015 + random() * .025, phase: random() * 7 });
  for (let i = 0; i < 145; i++) dust.push({ angle: random() * Math.PI * 2, radius: 1.15 + random() * .8, height: random() * 2.8 - 1.4, phase: random() * 7, size: .4 + random() * 1.4, tint: Math.floor(random() * 6) });
  for (let i = 0; i < 74; i++) sparks.push({ angle: random() * Math.PI * 2, radius: .7 + random() * 1.2, phase: random() * 6, tint: Math.floor(random() * 6) });
  function rebuildBackdrop() {
    backdrop.width = Math.max(1, Math.round(w * .5)); backdrop.height = Math.max(1, Math.round(h * .5));
    const b = backdrop.getContext('2d');
    b.scale(.5, .5); b.fillStyle = '#050c13'; b.fillRect(0, 0, w, h);
    const color = state.theme === 'aurora' ? ['32,132,107', '93,56,157', '26,102,158'] : [palettes[state.theme].halo, palettes[state.theme].halo, '32,78,78'];
    for (const [index, x, y, radius, alpha] of [[0,.51,.38,.43,.17],[1,.84,.46,.39,.23],[2,.67,.73,.35,.13]]) {
      const g = b.createRadialGradient(w * x, h * y, 0, w * x, h * y, Math.max(w, h) * radius);
      g.addColorStop(0, 'rgba(' + color[index] + ',' + alpha + ')'); g.addColorStop(1, 'rgba(' + color[index] + ',0)');
      b.fillStyle = g; b.fillRect(0, 0, w, h);
    }
  }
  function resize() {
    w = innerWidth; h = innerHeight; mobile = w <= 760;
    const ratio = Math.min(devicePixelRatio || 1, 1.75);
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    centerX = w * (mobile ? .5 : .66); centerY = h * .465;
    scale = Math.min(h * .227, w * .235);
    if (mobile) {
      const treeTop = h < 740 ? 211 : h * .285;
      scale = Math.max(36, Math.min((h * .70 - treeTop) / 2.64, w * .39, h * .143));
      centerY = treeTop + scale * 1.49;
      scale *= .95;
    }
    baseCenterX = centerX; baseCenterY = centerY;
    rebuildBackdrop();
  }
  addEventListener('resize', resize); resize(); makeSprites();
  // 云端投稿照片：先等本地照片就绪，再拉取云端投稿并定时增量刷新（每 30 秒）。
  let cloudSyncAt = 0;
  let cloudSyncing = false;
  async function syncCloudPhotos() {
    if (cloudSyncing || typeof globalThis.CloudPhotos === 'undefined') return;
    cloudSyncing = true;
    try {
      await globalThis.CloudPhotos.ready();
      const { photos, serverTime } = await globalThis.CloudPhotos.listPhotos(cloudSyncAt);
      if (serverTime) cloudSyncAt = serverTime;
      if (Array.isArray(photos) && photos.length) await photoOrnaments.mergeRemote(photos);
    } catch (error) {
      console.warn('[cloud] 拉取投稿照片失败：', error && error.message);
    } finally {
      cloudSyncing = false;
    }
  }
  if (photoOrnaments && typeof photoOrnaments.ready === 'object') {
    Promise.resolve(photoOrnaments.ready).then(syncCloudPhotos).catch(() => {});
  }
  setInterval(syncCloudPhotos, 30000);
  function project(x, y, z, yaw) {
    const rx = x * Math.cos(yaw) + z * Math.sin(yaw);
    const rz = -x * Math.sin(yaw) + z * Math.cos(yaw);
    const perspective = 4.5 / (4.5 + rz);
    return { x: centerX + rx * scale * state.zoom * perspective, y: centerY - y * scale * state.zoom * perspective, z: rz, perspective };
  }
  const spectrum = ['gold', 'green', 'red', 'white', 'blue', 'violet'];
  const tintFor = (tint, fallback = 'gold') => state.theme === 'aurora' ? spectrum[tint % spectrum.length] : fallback;
  function drawGlint(x, y, radius, color, opacity, rotation = 0) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rotation); ctx.globalAlpha = opacity;
    ctx.fillStyle = color; ctx.beginPath();
    ctx.moveTo(0, -radius); ctx.quadraticCurveTo(radius * .12, -radius * .12, radius * .65, 0);
    ctx.quadraticCurveTo(radius * .12, radius * .12, 0, radius);
    ctx.quadraticCurveTo(-radius * .12, radius * .12, -radius * .65, 0);
    ctx.quadraticCurveTo(-radius * .12, -radius * .12, 0, -radius); ctx.fill(); ctx.restore();
  }
  function drawBranches() {
    const opacity = Math.pow(1 - state.spread, 2);
    if (opacity < .015) return;
    for (const b of branches) {
      b.start = project(b.bx, b.by, b.bz, state.yaw);
      b.end = project(b.x, b.y, b.z, state.yaw); b.depth = b.end.z;
    }
    branches.sort((a, b) => b.depth - a.depth);
    ctx.save(); ctx.globalCompositeOperation = 'source-over';
    // A softly shaded interior joins the needle boughs into a full evergreen canopy.
    const natural = ['festive', 'gold', 'aurora'].includes(state.theme);
    for (let layer = 0; layer < 26; layer++) {
      const q = layer / 26, radius = (1 - q) * .77;
      const center = project(0, q * 2.5 - 1.22, 0, state.yaw);
      const rx = radius * scale * state.zoom, ry = scale * .095 * state.zoom;
      const fill = ctx.createLinearGradient(center.x - rx, 0, center.x + rx, 0);
      fill.addColorStop(0, natural ? '#173b20' : '#182c38');
      fill.addColorStop(.45, natural ? '#33572b' : '#29404b');
      fill.addColorStop(1, natural ? '#0d291b' : '#11212e');
      ctx.globalAlpha = opacity * .74; ctx.fillStyle = fill; ctx.beginPath();
      ctx.ellipse(center.x, center.y, Math.max(rx, .1), ry, 0, 0, Math.PI * 2); ctx.fill();
    }
    for (const b of branches) {
      const dx = b.end.x - b.start.x, dy = b.end.y - b.start.y, length = Math.hypot(dx, dy);
      ctx.save(); ctx.translate(b.start.x, b.start.y); ctx.rotate(Math.atan2(dy, dx));
      ctx.globalAlpha = opacity * (b.depth > 0 ? .67 : .96);
      ctx.drawImage(sprites['branch' + b.variant], 0, -length * .25, length * 1.09, length * .5); ctx.restore();
    }
    ctx.restore();
  }
  function drawStar(time) {
    if (state.spread > .99) return;
    const pos = project(0, 1.37, 0, state.yaw), r = scale * .125 * state.zoom;
    ctx.save(); ctx.globalAlpha = 1 - state.spread; ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (1 - state.spread) * .09;
    ctx.drawImage(sprites.gold, pos.x - r * 1.8, pos.y - r * 1.8, r * 3.6, r * 3.6);
    ctx.globalAlpha = 1 - state.spread;
    ctx.translate(pos.x, pos.y); ctx.rotate(Math.sin(time * .4) * .035);
    function starPath(radius) {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = i * Math.PI / 5 - Math.PI / 2, length = radius * (i % 2 ? .43 : 1);
        ctx.lineTo(Math.cos(a) * length, Math.sin(a) * length);
      }
      ctx.closePath();
    }
    ctx.lineJoin = 'round'; ctx.shadowBlur = 3; ctx.shadowColor = '#ffe998';
    for (const ratio of [1, .62]) {
      starPath(r * ratio); ctx.strokeStyle = '#ffe78b'; ctx.lineWidth = Math.max(1.1, scale * .008); ctx.stroke();
      ctx.strokeStyle = '#fffbe9'; ctx.lineWidth = .65; ctx.stroke();
    }
    ctx.shadowBlur = 0; ctx.globalAlpha = (1 - state.spread) * .55;
    ctx.strokeStyle = '#eac770'; ctx.beginPath(); ctx.moveTo(0, r * .8); ctx.lineTo(0, r * 1.25); ctx.stroke();
    ctx.restore();
  }
  function drawOrbits(t, foreground) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const alpha = 1 - state.spread * .65;
    for (let lane = 0; lane < 3; lane++) {
      const radius = 1.05 + lane * .20;
      ctx.strokeStyle = palettes[state.theme][state.theme === 'aurora' ? ['gold','blue','violet'][lane] : 'gold'];
      ctx.lineWidth = lane === 0 ? .8 : .5; ctx.globalAlpha = alpha * (lane === 0 ? .25 : .13);
      ctx.beginPath();
      for (let i = 0; i <= 120; i++) {
        const a = i / 120 * Math.PI + (foreground ? 0 : Math.PI);
        const pos = project(Math.cos(a) * radius, -1.30 + Math.sin(a) * .015, Math.sin(a) * radius, 0);
        if (!i) ctx.moveTo(pos.x, pos.y); else ctx.lineTo(pos.x, pos.y);
      }
      ctx.stroke();
      for (let i = 0; i < 25; i++) {
        const a = (i / 25 * Math.PI * 2 + t * (.14 + lane * .04)) % (Math.PI * 2);
        if ((a < Math.PI) !== foreground) continue;
        const pos = project(Math.cos(a) * radius, -1.30, Math.sin(a) * radius, 0);
        const size = (i % 7 === 0 ? 9 : 4) * state.zoom;
        ctx.globalAlpha = alpha * .65; ctx.drawImage(sprites[lane === 1 && state.theme === 'aurora' ? 'blue' : 'gold'], pos.x - size / 2, pos.y - size / 2, size, size);
      }
    }
    ctx.restore();
  }
  function drawAtmosphere(t) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const d of dust) {
      const a = d.angle + t * .035, radius = d.radius + state.spread * .35;
      const pos = project(Math.cos(a) * radius, d.height + Math.sin(t * .3 + d.phase) * .08, Math.sin(a) * radius, state.yaw * .4);
      const size = d.size * 4 * pos.perspective * state.zoom;
      ctx.globalAlpha = (.16 + (Math.sin(t * .8 + d.phase) + 1) * .14);
      ctx.drawImage(sprites[tintFor(d.tint)], pos.x - size / 2, pos.y - size / 2, size, size);
    }
    ctx.restore();
  }
  function drawBurst(t) {
    const age = t - burstAt;
    if (reducedMotion || age < 0 || age > 1.55) return;
    const progress = age / 1.55, radius = .25 + (1 - (1 - progress) ** 3) * 1.9;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const s of sparks) {
      const pos = project(Math.cos(s.angle) * radius * s.radius, Math.sin(s.angle) * radius * .77, Math.sin(s.phase) * .5, 0);
      const size = (1 - progress) * 10 * state.zoom;
      ctx.globalAlpha = (1 - progress) ** 2 * .7;
      ctx.drawImage(sprites[tintFor(s.tint)], pos.x - size / 2, pos.y - size / 2, size, size);
    }
    ctx.restore();
  }
  function announce(message) {
    clearTimeout(toastTimer); $('gesture-toast').textContent = message;
    $('gesture-toast').hidden = false;
    toastTimer = setTimeout(() => { $('gesture-toast').hidden = true; }, 2200);
  }
  function launchFireworks() {
    const started = performance.now() / 1000;
    const origins = [{ x: -.77, y: .67 }, { x: .73, y: .95 }, { x: 0, y: 1.28 }];
    // Replace rather than append, so repeated button presses have a fixed drawing budget.
    fireworks = origins.flatMap((origin, group) => Array.from({ length: 54 }, (_, i) => ({
      x: origin.x, y: origin.y, start: started + group * .19,
      a: i / 54 * Math.PI * 2, speed: .35 + random() * .68,
      z: (random() - .5) * .25, color: state.theme === 'aurora' ? spectrum[i % spectrum.length] : i % 4 ? 'gold' : 'white'
    })));
    announce('✦ 星光烟花 · 愿你的心愿闪闪发光');
  }
  function drawFireworks(now) {
    if (!fireworks.length) return;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const f of fireworks) {
      const age = now - f.start;
      if (age < 0 || age > 2.3) continue;
      const fade = Math.pow(1 - age / 2.3, 1.3);
      const travel = reducedMotion ? .55 : age;
      const px = f.x + Math.cos(f.a) * travel * f.speed;
      const py = f.y + Math.sin(f.a) * travel * f.speed - (reducedMotion ? 0 : .22 * age * age);
      const head = project(px, py, f.z, 0);
      const tail = project(px - Math.cos(f.a) * f.speed * .10, py - Math.sin(f.a) * f.speed * .10 + .025 * age, f.z, 0);
      ctx.globalAlpha = fade * .75; ctx.strokeStyle = palettes[state.theme][f.color]; ctx.lineWidth = 1;
      if (!reducedMotion) { ctx.beginPath(); ctx.moveTo(tail.x, tail.y); ctx.lineTo(head.x, head.y); ctx.stroke(); }
      const size = (4 + fade * 3) * state.zoom;
      ctx.drawImage(sprites[f.color], head.x - size / 2, head.y - size / 2, size, size);
    }
    ctx.restore();
    if (now > fireworks[fireworks.length - 1].start + 2.3) fireworks = [];
  }
  let last = performance.now();
  function render(now) {
    const dt = Math.min((now - last) / 1000, .05); last = now;
    const t = reducedMotion ? 0 : now / 1000, smooth = 1 - Math.exp(-dt * 4);
    state.spread = mix(state.spread, state.targetSpread, smooth);
    state.zoom = mix(state.zoom, state.targetZoom, smooth);
    state.panX = mix(state.panX, state.targetPanX, 1 - Math.exp(-dt * 9));
    state.panY = mix(state.panY, state.targetPanY, 1 - Math.exp(-dt * 9));
    centerX = baseCenterX + state.panX * w; centerY = baseCenterY + state.panY * h;
    if (!state.dragging && !handPresent && !reducedMotion && !photoOrnaments.isViewing()) state.targetYaw += dt * .10;
    state.yaw = mix(state.yaw, state.targetYaw, 1 - Math.exp(-dt * 6));
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, w, h);
    const floor = ctx.createRadialGradient(centerX, 0, 0, centerX, 0, scale * 1.5 * state.zoom);
    floor.addColorStop(0, 'rgba(' + palettes[state.theme].halo + ',' + .29 * (1 - state.spread * .6) + ')'); floor.addColorStop(1, 'transparent');
    ctx.save(); ctx.translate(0, centerY + scale * 1.32 * state.zoom); ctx.scale(1, .19);
    ctx.fillStyle = floor; ctx.fillRect(centerX - scale * 2.1, -scale * 2.1, scale * 4.2, scale * 4.2); ctx.restore();
    if (state.snow) {
      ctx.fillStyle = '#dfebff';
      for (const f of snowflakes) {
        if (!reducedMotion) { f.y += f.speed * dt; f.x += Math.sin(t * .3 + f.phase) * dt * .003; }
        if (f.y > 1.02) { f.y = -.02; f.x = random(); }
        ctx.globalAlpha = .12 + f.size * .12;
        ctx.beginPath(); ctx.arc(f.x * w, f.y * h, f.size, 0, Math.PI * 2); ctx.fill();
      }
    }
    drawAtmosphere(t); drawOrbits(t, false); drawBranches();
    const drift = Math.sin(t * .55) * .012;
    for (const p of points) {
      const s = state.spread;
      let x = p.x, y = p.y, z = p.z;
      if (p.ribbon) {
        const a = p.ribbon.angle + t * (p.ribbon.lane ? -.12 : .15);
        x = Math.cos(a) * p.ribbon.r; z = Math.sin(a) * p.ribbon.r;
      }
      // A rotating spiral disk makes the open-hand state read as a miniature galaxy.
      const a = p.phase + Math.hypot(p.ex, p.ez) * .65 + t * .045;
      const r = Math.hypot(p.ex, p.ez);
      const ex = Math.cos(a) * r, ez = Math.sin(a) * r;
      const ey = p.ey * .58 + Math.sin(a) * r * .28;
      const pos = project(mix(x, ex, s), mix(y, ey, s) + drift, mix(z, ez, s), state.yaw);
      p.sx = pos.x; p.sy = pos.y; p.depth = pos.z; p.radius = p.size * pos.perspective * state.zoom;
      p.color = state.theme === 'festive' ? (p.ribbon ? 'gold' : p.tint < 3 ? 'gold' : p.tint === 3 ? 'green' : p.tint === 4 ? 'white' : 'blue') : tintFor(p.tint, p.type);
      p.wave = p.ribbon ? .65 + .35 * Math.sin(p.ribbon.q * 32 - t * 2.4 + p.ribbon.lane * 2) : 1;
    }
    points.sort((a, b) => b.depth - a.depth);
    ctx.globalCompositeOperation = 'lighter';
    for (const p of points) {
      const flicker = reducedMotion ? .85 : .73 + Math.sin(t * p.speed + p.phase) * .23;
      if (p.ornament !== undefined && state.spread < .99) {
        const radius = scale * .026 * (p.size / 2.5) * state.zoom * (4.5 / (4.5 + p.depth));
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1 - state.spread;
        ctx.drawImage(sprites['ball' + p.ornament], p.sx - radius, p.sy - radius * 1.35, radius * 2, radius * 2.34);
        ctx.globalCompositeOperation = 'lighter';
        if (state.spread < .05) continue;
      }
      ctx.globalAlpha = flicker * p.wave * (p.type === 'green' ? .71 : .94);
      const size = p.radius * (p.type === 'red' ? 7.3 : p.ribbon ? 6.2 : 5.3);
      ctx.drawImage(sprites[p.color], p.sx - size / 2, p.sy - size / 2, size, size);
      if (p.glint) {
        const shine = reducedMotion ? .2 : Math.max(0, Math.sin(t * .9 + p.phase)) ** 8;
        if (shine > .05) drawGlint(p.sx, p.sy, p.radius * 4.8 + 2, palettes[state.theme][p.color], shine * .75, p.phase + t * .06);
      }
    }
    photoOrnaments.draw(ctx, project, state, scale, t, reducedMotion, { width: w, height: h });
    drawOrbits(t, true); drawStar(t); drawBurst(now / 1000); drawFireworks(now / 1000);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    requestAnimationFrame(render);
  }
  function setSpread(value) {
    if (value !== state.targetSpread) burstAt = performance.now() / 1000;
    state.targetSpread = value;
    $('shape').setAttribute('aria-pressed', String(value > .5));
    $('shape-label').textContent = value > .5 ? '聚成圣诞树' : '散开星光';
  }
  $('shape').addEventListener('click', () => setSpread(state.targetSpread > .5 ? 0 : 1));
  const themeLabels = { festive: '璀璨圣诞', aurora: '极光幻彩', gold: '暖金色', ice: '冰蓝色', rose: '玫瑰色' };
  function selectTheme(theme) {
    if (!palettes[theme]) return;
    state.theme = theme; makeSprites(); rebuildBackdrop(); burstAt = performance.now() / 1000;
    document.querySelectorAll('.swatch').forEach(button => {
      const on = button.dataset.theme === theme;
      button.classList.toggle('active', on); button.setAttribute('aria-pressed', String(on));
    });
  }
  function toggleSnow() {
    state.snow = !state.snow; $('snow').setAttribute('aria-pressed', String(state.snow));
    announce(state.snow ? '❄ 飘雪已开启' : '❄ 飘雪已暂停');
  }
  $('snow').addEventListener('click', toggleSnow);
  $('fireworks').addEventListener('click', launchFireworks);
  $('gesture-help').addEventListener('click', () => {
    const panel = $('gesture-panel'), open = panel.hidden;
    panel.hidden = !open; $('gesture-help').setAttribute('aria-expanded', String(open));
  });
  $('close-gesture-help').addEventListener('click', () => { $('gesture-panel').hidden = true; $('gesture-help').setAttribute('aria-expanded', 'false'); $('gesture-help').focus(); });
  document.querySelectorAll('.swatch').forEach(button => button.addEventListener('click', () => selectTheme(button.dataset.theme)));
  let pointerX = 0, pointerY = 0, pointerStartX = 0, pointerStartY = 0, tapAt = 0, tapX = 0, tapY = 0, moved = false;
  canvas.addEventListener('pointerdown', e => { state.dragging = true; pointerX = e.clientX; pointerY = e.clientY; pointerStartX = e.clientX; pointerStartY = e.clientY; moved = false; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!state.dragging) return;
    if (Math.hypot(e.clientX - pointerStartX, e.clientY - pointerStartY) > 5) moved = true;
    state.targetYaw += (e.clientX - pointerX) * .008; pointerX = e.clientX; pointerY = e.clientY;
  });
  canvas.addEventListener('pointerup', e => {
    state.dragging = false;
    const now = performance.now();
    if (!moved && photoOrnaments.openAt(e.clientX, e.clientY)) { tapAt = 0; return; }
    if (!moved && now - tapAt < 330 && Math.hypot(e.clientX - tapX, e.clientY - tapY) < 24) { setSpread(state.targetSpread > .5 ? 0 : 1); tapAt = 0; }
    else if (!moved) { tapAt = now; tapX = e.clientX; tapY = e.clientY; }
  });
  canvas.addEventListener('pointercancel', () => { state.dragging = false; });
  canvas.addEventListener('lostpointercapture', () => { state.dragging = false; });
  canvas.addEventListener('wheel', e => { e.preventDefault(); state.targetZoom = clamp(state.targetZoom * Math.exp(-e.deltaY * .001), TreeGestures.ZOOM_MIN, TreeGestures.ZOOM_MAX); }, { passive: false });
  async function fullscreen() {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); }
    catch { $('interaction-hint').lastElementChild.textContent = '当前浏览器不支持全屏，仍可正常互动'; }
  }
  $('fullscreen').addEventListener('click', fullscreen);
  // Background music: 'Felicity' by Scott Buckley (CC BY 4.0). Autoplay on enter, toggle via button.
  const bgm = $('bgm'), musicBtn = $('music');
  let musicOn = false, musicUserToggled = false;
  function setMusicUI() {
    musicBtn.textContent = musicOn ? '♫' : '♪';
    musicBtn.setAttribute('aria-pressed', String(musicOn));
    musicBtn.title = musicOn ? '关闭背景音乐 · Felicity' : '开启背景音乐 · Felicity';
    musicBtn.classList.toggle('active', musicOn);
  }
  async function playMusic() {
    try { bgm.volume = 0.45; await bgm.play(); musicOn = true; }
    catch { musicOn = false; }
    setMusicUI();
  }
  function stopMusic() { bgm.pause(); musicOn = false; setMusicUI(); }
  musicBtn.addEventListener('click', () => {
    musicUserToggled = true;
    if (musicOn) stopMusic(); else { bgm.volume = 0.45; playMusic(); }
  });
  setMusicUI();
  // Entering the experience is a user gesture, so autoplay is usually allowed here.
  playMusic();
  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || e.target.closest('button,input,textarea,a') || e.repeat) return;
    if (e.code === 'Space') { e.preventDefault(); setSpread(state.targetSpread > .5 ? 0 : 1); }
    if (e.code === 'KeyF') fullscreen();
    if (e.code === 'Escape' && cameraSession.wanted) cameraSession.stop();
  });

  let handPresent = false, lastSeen = 0, handX = null, pose = '', poseFrames = 0;
  let lastTrackingFeedback = -Infinity, trackingStarted = 0;
  const actionGate = new TreeGestures.ActionGate();
  const panGesture = new TreeGestures.PanGesture();
  const zoomGesture = new TreeGestures.ZoomGesture();
  $('recenter').addEventListener('click', () => {
    panGesture.reset(); zoomGesture.reset(); handX = null;
    state.targetPanX = 0; state.targetPanY = 0; state.targetZoom = 1;
    announce('圣诞树已回到原位');
  });
  const video = $('webcam'), overlay = $('landmarks'), overlayCtx = overlay.getContext('2d');
  // 手势模型和识别库全部本地托管，国内网络无需访问 Google / jsDelivr。
  const MODEL = './mediapipe/hand_landmarker.task';
  const visionBase = './mediapipe';
  let visionFiles = null;
  async function loadModel(delegate = 'GPU') {
    let expired = false, timer;
    const loading = (async () => {
      const { FilesetResolver, HandLandmarker } = await import(/* @vite-ignore */ `${visionBase}/vision_bundle.mjs`);
      if (!visionFiles) visionFiles = await FilesetResolver.forVisionTasks(`${visionBase}/wasm`);
      const options = { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numHands: 1,
        minHandDetectionConfidence: .55, minHandPresenceConfidence: .55, minTrackingConfidence: .55 };
      let model;
      try { model = await HandLandmarker.createFromOptions(visionFiles, options); }
      catch (error) {
        if (delegate === 'CPU') throw error;
        options.baseOptions.delegate = 'CPU'; model = await HandLandmarker.createFromOptions(visionFiles, options);
      }
      if (expired) { model.close(); throw new Error('模型加载超时'); }
      return model;
    })();
    try { return await Promise.race([loading, new Promise((_, reject) => { timer = setTimeout(() => { expired = true; reject(new Error('模型加载超时，请检查网络后重试')); }, 240000); })]); }
    finally { clearTimeout(timer); }
  }
  const cameraSession = new TreeCameraSession({
    video, createModel: loadModel,
    onState({ phase, message, error, wanted, hasStream }) {
      $('camera').disabled = false;
      $('camera').querySelector('span').textContent = wanted ? '关闭手势魔法' : '开启手势魔法';
      $('camera-status').textContent = message;
      $('camera-status').classList.toggle('error', error);
      $('camera-compat').hidden = !wanted || !['running', 'paused'].includes(phase);
      $('camera-preview').hidden = !wanted || !hasStream;
      $('interaction-hint').lastElementChild.textContent = wanted ? '张手散开 · 握拳聚拢 · 收指捏住平移 · 展指捏合缩放' : '拖动旋转 · 滚轮缩放 · 双击散开';
      handPresent = false; handX = null; pose = ''; poseFrames = 0; actionGate.reset(); panGesture.reset(); zoomGesture.reset(); photoOrnaments.resetGesture();
      if (phase === 'running') {
        overlay.width = video.videoWidth || 640; overlay.height = video.videoHeight || 480;
        lastSeen = trackingStarted = performance.now(); lastTrackingFeedback = -Infinity;
      }
      $('gesture-status').textContent = phase === 'recovering' ? '手势引擎恢复中…' : phase === 'starting' ? (hasStream ? '相机已连接 · 手势模型加载中…' : '相机连接中…') : phase === 'paused' ? '返回页面自动继续' : phase === 'running' ? '模型已就绪 · 请张开手掌' : '识别尚未开启';
    },
    onResults(result, now) {
      overlayCtx.clearRect(0, 0, overlay.width, overlay.height);
      if (result.landmarks.length) {
        const lm = result.landmarks[0]; lastSeen = now; handPresent = true;
        handleGesture(lm, now); drawLandmarks(lm);
        if (now - lastTrackingFeedback > 600) {
          $('camera-status').textContent = '已检测到手掌 · ' + $('gesture-status').textContent;
          lastTrackingFeedback = now;
        }
      } else {
        panGesture.reset(); zoomGesture.reset(); handX = null;
        photoOrnaments.resetGesture();
        if (now - lastSeen > 800) {
        handPresent = false; handX = null; pose = ''; poseFrames = 0; actionGate.reset();
        $('gesture-status').textContent = '尚未检测到手 · 掌心朝向镜头';
        if (now - lastTrackingFeedback > 1000) {
          $('camera-status').textContent = now - trackingStarted > 5000 ? '识别运行中 · 尚未检测到手，请把整只手放进画面并保持明亮；也可切换兼容模式' : '模型已就绪 · 正在寻找手掌';
          lastTrackingFeedback = now;
        }
        }
      }
    }
  });
  function handleGesture(lm, now) {
    const detected = TreeGestures.classify(lm), nextPose = detected.pose;
    if (nextPose === pose) poseFrames++; else { pose = nextPose; poseFrames = 1; }
    const action = actionGate.update(nextPose, now);
    const photoMessage = photoOrnaments.handleGesture(nextPose, now, action, { x: 1 - (lm[0].x + lm[9].x) / 2, y: (lm[0].y + lm[9].y) / 2, size: detected.palmSize });
    if (photoMessage) {
      handX = null; panGesture.reset(); zoomGesture.reset(); $('gesture-status').textContent = photoMessage;
      return;
    }
    const motion = { x: 1 - (lm[4].x + lm[8].x) / 2, y: (lm[4].y + lm[8].y) / 2 };
    const pan = panGesture.update(state.dragging ? '' : nextPose, motion, now,
      { x: state.targetPanX, y: state.targetPanY },
      TreeGestures.panBounds(state.targetZoom, scale, w, h, baseCenterX, baseCenterY));
    const zoom = zoomGesture.update(state.dragging ? '' : nextPose, detected.palmSize, now, state.targetZoom);
    if (zoom !== null) state.targetZoom = zoom;
    if (nextPose === 'grab') {
      if (pan) { state.targetPanX = pan.x; state.targetPanY = pan.y; }
      handX = null;
      $('gesture-status').textContent = pan ? '捏住拖动 · 松开停在这里' : '捏住保持片刻 · 准备移动整棵树';
      return;
    }
    if (action === 'victory') {
      const themes = Object.keys(themeLabels);
      selectTheme(themes[(themes.indexOf(state.theme) + 1) % themes.length]);
      announce('✌ 配色已切换 · ' + themeLabels[state.theme]);
    } else if (action === 'thumbsUp') launchFireworks();
    else if (action === 'rock') toggleSnow();
    if (poseFrames >= 3) {
      if (pose === 'open') setSpread(1);
      if (pose === 'fist') setSpread(0);
      const labels = {
        point: '食指 · 保持半秒打开中央亮框照片', open: '张手 · 星光散开', fist: '握拳 · 圣诞树聚拢', pinch: '捏合靠近镜头放大 · 松开重捏可继续（' + state.targetZoom.toFixed(1) + '×）', move: '移动手掌 · 旋转星光',
        victory: actionGate.armed ? '剪刀手 · 保持半秒换色' : '已换色 · 松开再试',
        thumbsUp: actionGate.armed ? '点赞 · 保持半秒放烟花' : '烟花绽放 · 松开再试',
        rock: actionGate.armed ? '食指小指 · 保持半秒切飘雪' : '已切换飘雪 · 松开再试'
      };
      $('gesture-status').textContent = labels[pose];
    }
    const x = 1 - (lm[0].x + lm[9].x) / 2;
    if (handX !== null && !state.dragging && nextPose !== 'pinch' && !TreeGestures.ACTIONS.has(nextPose)) state.targetYaw += clamp(x - handX, -.12, .12) * 10;
    handX = x;
  }
  function drawLandmarks(lm) {
    const links = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[0,17],[17,18],[18,19],[19,20]];
    overlayCtx.strokeStyle = '#e9d09988'; overlayCtx.lineWidth = 2;
    for (const [a,b] of links) { overlayCtx.beginPath(); overlayCtx.moveTo(lm[a].x * overlay.width,lm[a].y * overlay.height); overlayCtx.lineTo(lm[b].x * overlay.width,lm[b].y * overlay.height); overlayCtx.stroke(); }
    overlayCtx.fillStyle = '#ffe2a5';
    for (const p of lm) { overlayCtx.beginPath(); overlayCtx.arc(p.x * overlay.width, p.y * overlay.height, 3, 0, Math.PI * 2); overlayCtx.fill(); }
  }
  const openedAsFile = location.protocol === 'file:';
  function explainLocalOpen() {
    $('local-open-notice').hidden = false;
    $('camera-status').textContent = '请双击「启动圣诞树.cmd」，在 localhost 页面允许摄像头';
    $('camera-status').classList.add('error');
  }
  $('camera').addEventListener('click', () => {
    if (openedAsFile) { explainLocalOpen(); return; }
    if (cameraSession.wanted) cameraSession.stop(); else cameraSession.start();
  });
  $('camera-compat').addEventListener('click', () => cameraSession.useCompatibilityMode());
  $('close-camera').addEventListener('click', () => cameraSession.stop());
  document.addEventListener('visibilitychange', () => cameraSession.visibilityChanged());
  // Release hardware when leaving, but preserve this tab's explicit opt-in across refresh/BFCache.
  addEventListener('pagehide', () => cameraSession.stop({ preserveIntent: true }));
  addEventListener('pageshow', () => { if (!openedAsFile) cameraSession.restore(); });
  if (openedAsFile) explainLocalOpen(); else cameraSession.restore();
  requestAnimationFrame(render);

  // 后台预热：一进网站就开始下载手势模型与 wasm（约 27MB），
  // 让朋友点「开启手势魔法」时模型多半已就绪。失败也不影响其他功能。
  if (!openedAsFile && 'requestIdleCallback' in window) {
    const warmUp = async () => {
      try {
        const urls = [
          './mediapipe/vision_bundle.mjs',
          './mediapipe/hand_landmarker.task',
          './mediapipe/wasm/vision_wasm_internal.wasm'
        ];
        await Promise.all(urls.map(u => fetch(u, { priority: 'low' }).catch(() => {})));
        const mod = await import(/* @vite-ignore */ './mediapipe/vision_bundle.mjs').catch(() => null);
        if (mod && !visionFiles) visionFiles = await mod.FilesetResolver.forVisionTasks('./mediapipe/wasm').catch(() => null);
      } catch (e) { /* 预热失败无所谓 */ }
    };
    requestIdleCallback(warmUp, { timeout: 3000 });
  }
  }
})();
