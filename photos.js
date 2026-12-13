/* Local photo ornaments. No uploads or third-party image requests. */
(function (root, factory) {
  const api = factory(root.TreeSharedPhotos);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TreePhotos = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (sharedPhotos) {
  'use strict';
  const MAX = 60, KEY = 'christmas-photo-ornaments-v1';
  const defaults = sharedPhotos ? validate(sharedPhotos) : [];
  const isRetiredPreset = p => /^photos\/ornament-[1-5]\.jpg$/.test(p?.src || '');
  // 照片地址：本地为 data URI，云端投稿照片为 https 直链。
  function validSrc(src) {
    if (typeof src !== 'string') return false;
    if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(src) && src.length < 200000) return true;
    if (/^https:\/\/.+/i.test(src) && src.length < 2000) return true;
    return false;
  }
  function validate(value) {
    if (!Array.isArray(value) || value.length > MAX) throw new Error('照片记录无效');
    const seen = new Set();
    return value.map(p => {
      if (!p || typeof p.id !== 'string' || !p.id || p.id.length > 100 || seen.has(p.id) || typeof p.name !== 'string' || !validSrc(p.src)) throw new Error('照片记录无效');
      seen.add(p.id); return { id: p.id, name: p.name.slice(0, 120), src: p.src };
    });
  }
  function encodeAlbum(records) {
    return JSON.stringify({ format: 'christmas-photo-album', version: 1, photos: validate(records) });
  }
  function decodeAlbum(text) {
    if (typeof text !== 'string' || text.length > 13000000) throw new Error('相册文件过大或无效');
    const data = JSON.parse(text.replace(/^\uFEFF/, ''));
    if (data?.format !== 'christmas-photo-album' || data.version !== 1) throw new Error('请选择本页面导出的圣诞相册文件');
    return validate(data.photos);
  }
  function mergeAlbum(current, incoming) {
    const result = validate(current), known = new Set(result.map(p => p.src)), ids = new Set(result.map(p => p.id));
    let suffix = 0;
    for (const photo of validate(incoming)) {
      if (known.has(photo.src)) continue;
      let id = photo.id;
      while (ids.has(id)) id = photo.id.slice(0, 80) + '-import-' + (++suffix);
      result.push({ ...photo, id }); ids.add(id); known.add(photo.src);
    }
    return validate(result);
  }
  function repository({ indexedDB = globalThis.indexedDB, storage } = {}) {
    if (storage === undefined) { try { storage = globalThis.localStorage; } catch { storage = null; } }
    let opening;
    function database() {
      if (!indexedDB) return Promise.resolve(null);
      if (!opening) opening = new Promise((resolve, reject) => {
        const request = indexedDB.open('christmas-photo-ornaments', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('albums');
        request.onerror = () => reject(request.error || new Error('照片数据库不可用'));
        request.onblocked = () => reject(new Error('请关闭其他圣诞树页面后重试'));
        request.onsuccess = () => { const db = request.result; db.onversionchange = () => db.close(); resolve(db); };
      });
      return opening;
    }
    function transact(db, mode, records) {
      return new Promise((resolve, reject) => {
        const tx = db.transaction('albums', mode), store = tx.objectStore('albums');
        const request = mode === 'readonly' ? store.get(KEY) : store.put(records, KEY);
        let result;
        request.onsuccess = () => { result = request.result; };
        tx.oncomplete = () => resolve(result);
        tx.onabort = tx.onerror = () => reject(tx.error || request.error || new Error('照片保存失败'));
      });
    }
    return {
      async load() {
        const db = await database();
        const saved = db ? await transact(db, 'readonly') : undefined;
        if (saved !== undefined) {
          const records = validate(Array.isArray(saved) ? saved.filter(p => !isRetiredPreset(p)) : saved);
          // Remove retired bundled photos without changing custom photo order or IDs.
          if (records.length !== saved.length) {
            try { await transact(db, 'readwrite', records); } catch { /* Filtering also applies on the next load. */ }
          }
          return records;
        }
        const legacy = storage?.getItem(KEY);
        if (legacy == null) return defaults;
        const previous = JSON.parse(legacy);
        const records = validate(Array.isArray(previous) ? previous.filter(p => !isRetiredPreset(p)) : previous);
        if (db) { await transact(db, 'readwrite', records); try { storage?.removeItem?.(KEY); } catch {} }
        else if (records.length !== previous.length) { try { storage?.setItem(KEY, JSON.stringify(records)); } catch {} }
        return records;
      },
      async save(records) {
        records = validate(records);
        const db = await database();
        if (db) { await transact(db, 'readwrite', records); try { storage?.removeItem?.(KEY); } catch {} }
        else storage.setItem(KEY, JSON.stringify(records));
      }
    };
  }
  function clipboardImages(data) {
    if (!data) return [];
    // items and files can describe the same image; never import both lists.
    const items = Array.from(data.items || []).filter(item => item.kind === 'file' && String(item.type || '').toLowerCase().startsWith('image/'));
    const images = items.map(item => item.getAsFile?.()).filter(Boolean);
    return images.length ? images : Array.from(data.files || []).filter(file => String(file.type || '').toLowerCase().startsWith('image/'));
  }
  function position(index, count, spread, time) {
    const row = Math.floor((index + 1) / 2), y = .78 - row * (1.60 / Math.max(1, Math.ceil((count - 1) / 2)));
    const radius = Math.max(.16, (1.25 - y) / 2.5 * .92);
    let x = index === 0 ? 0 : (index % 2 ? -1 : 1) * radius * .7;
    let z = -Math.sqrt(radius * radius - x * x) - .06;
    let treeY = y;
    if (count > 12) {
      treeY = .84 - index / Math.max(1, count - 1) * 1.82;
      const ring = (1.25 - treeY) / 2.5 * .98, angle = index * 2.399963229728653;
      x = Math.sin(angle) * ring; z = -Math.cos(angle) * ring;
    }
    const a = -Math.PI / 2 + index * Math.PI * 2 / Math.max(1, count) + time * .045;
    const r = 1.05 + (index % 2) * .48;
    return { x: x * (1 - spread) + Math.cos(a) * r * spread, y: treeY * (1 - spread) + Math.sin(a) * .55 * spread, z: z * (1 - spread) + Math.sin(a) * r * spread };
  }
  function contain(iw, ih, width, height) {
    const scale = Math.min(width / iw, height / ih);
    return { width: iw * scale, height: ih * scale };
  }
  function hitTest(frames, x, y) {
    for (let i = frames.length - 1; i >= 0; i--) {
      const f = frames[i], dx = x - f.x, dy = y - f.y;
      const px = dx * Math.cos(f.angle) + dy * Math.sin(f.angle), py = -dx * Math.sin(f.angle) + dy * Math.cos(f.angle);
      if (Math.abs(px) <= f.width / 2 && Math.abs(py) <= f.height / 2) return f.id;
    }
    return null;
  }
  // Smaller camera-space z is closer, matching project() and the painter's order.
  function frontmost(frames) {
    return frames.reduce((nearest, frame) => !nearest || frame.depth < nearest.depth ? frame : nearest, null);
  }
  function centerTarget(frames, viewport) {
    if (!viewport || !viewport.width || !viewport.height) return null;
    const x = viewport.width / 2, y = viewport.height / 2;
    // The top visible frame under the reticle wins; otherwise accept a nearby center.
    const hit = hitTest(frames, x, y);
    if (hit) return frames.find(frame => frame.id === hit);
    const radius = Math.min(viewport.width, viewport.height) * .14;
    let target = null, best = radius;
    for (const frame of frames) {
      const distance = Math.hypot(frame.x - x, frame.y - y);
      if (distance < best || (target && Math.abs(distance - best) < .001 && frame.depth < target.depth)) { target = frame; best = distance; }
    }
    return target;
  }
  function layout(entries, project, state, scale, time, reducedMotion, viewport) {
    return entries.map((entry, i) => {
      const p = position(i, entries.length, state.spread, reducedMotion ? 0 : time);
      const pos = project(p.x, p.y, p.z, state.yaw);
      const width = scale * .30 * Math.min(1, Math.sqrt(12 / entries.length)) * state.zoom * pos.perspective, height = width * 1.20;
      const angle = reducedMotion ? 0 : Math.sin(time * .85 + i * 1.7) * .055;
      return { id: entry.id, entry, x: pos.x, y: pos.y, depth: pos.z, width, height, angle };
    }).filter(frame => {
      if (frame.depth > .1 && state.spread < .55) return false;
      if (!viewport) return true;
      const rx = (Math.abs(Math.cos(frame.angle)) * frame.width + Math.abs(Math.sin(frame.angle)) * frame.height) / 2;
      const ry = (Math.abs(Math.sin(frame.angle)) * frame.width + Math.abs(Math.cos(frame.angle)) * frame.height) / 2;
      return frame.x + rx > 0 && frame.x - rx < viewport.width && frame.y + ry > 0 && frame.y - ry < viewport.height;
    }).sort((a, b) => b.depth - a.depth);
  }
  function previewTransform(source, target) {
    if (!source || !target.width || !target.height) return 'translate(0px, 18px) scale(.90)';
    const sx = Math.max(.025, Math.min(1, source.width / target.width));
    const sy = Math.max(.025, Math.min(1, source.height / target.height));
    const scale = Math.min(sx, sy);
    return 'translate(' + (source.x - target.left - target.width / 2) + 'px, ' + (source.y - target.top - target.height / 2) + 'px) scale(' + scale + ') rotate(' + (source.angle || 0) + 'rad)';
  }
  function swipeDirection(start, end, threshold = 48) {
    if (!start || !end) return 0;
    const dx = end.x - start.x, dy = end.y - start.y, duration = end.time - start.time;
    return duration >= 60 && duration <= 1200 && Math.abs(dx) >= threshold && Math.abs(dx) > Math.abs(dy) * 1.6 ? (dx < 0 ? 1 : -1) : 0;
  }
  class HandSwipe {
    constructor() { this.lastFired = -Infinity; this.reset(); }
    reset() { this.anchor = null; this.previous = null; this.stillSince = null; this.armed = true; }
    update(sample, now) {
      if (!sample || !Number.isFinite(sample.x) || !Number.isFinite(sample.y) || !Number.isFinite(sample.size) || sample.size < .025) { this.reset(); return 0; }
      const current = { ...sample, time: now };
      if (!this.previous || now - this.previous.time > 200) { this.anchor = current; this.previous = current; this.stillSince = null; return 0; }
      if (!this.armed) {
        const speed = Math.hypot(current.x - this.previous.x, current.y - this.previous.y) / Math.max(1, now - this.previous.time);
        if (speed < .00025) { if (this.stillSince === null) this.stillSince = now; }
        else this.stillSince = null;
        this.previous = current;
        if (now - this.lastFired >= 900 && this.stillSince !== null && now - this.stillSince >= 250) { this.armed = true; this.anchor = current; }
        return 0;
      }
      this.previous = current;
      if (!this.anchor || now - this.anchor.time > 650 || Math.abs(sample.size / this.anchor.size - 1) > .4) { this.anchor = current; return 0; }
      const direction = swipeDirection(this.anchor, current, .18);
      if (direction && now - this.anchor.time >= 120 && now - this.lastFired >= 900) {
        this.lastFired = now; this.armed = false; this.stillSince = null; return direction;
      }
      return 0;
    }
  }
  function loadImage(src) {
    return new Promise((resolve, reject) => { const image = new Image(); image.onload = () => resolve(image); image.onerror = () => reject(new Error('无法读取这张图片，请使用 JPG、PNG 或 WebP')); image.src = src; });
  }
  function create({ announce }) {
    const $ = id => document.getElementById(id);
    const manager = $('photo-manager'), preview = $('photo-preview'), grid = $('photo-grid'), picker = $('photo-picker');
    let entries = [], frames = [], busy = true, generation = 0, activeId = null, selectedFrame = null;
    const handSwipe = new HandSwipe();
    let pointerStart = null, suppressClickUntil = 0, slideAnimation = null;
    let fistSince = null, fistSamples = 0, lastFistAt = null;
    let previewAnimation = null, closing = false, openingSource = null, settledRect = null;
    const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    function sourceFrame(id) { return frames.find(frame => frame.id === id) || null; }
    function animateOpen(source) {
      if (reducedMotion() || typeof preview.animate !== 'function') return;
      const target = preview.getBoundingClientRect(); settledRect = target;
      preview.setAttribute('data-transition', 'opening');
      const animation = preview.animate([
        { transform: previewTransform(source, target), opacity: .12, borderRadius: '0px' },
        { transform: 'none', opacity: 1, borderRadius: '0px' }
      ], { duration: 680, easing: 'cubic-bezier(.22, 1, .36, 1)' });
      previewAnimation = animation;
      animation.finished.catch(() => {}).then(() => {
        if (previewAnimation !== animation) return;
        previewAnimation = null; preview.removeAttribute('data-transition');
      });
    }
    function closePreview() {
      if (!preview.open || closing) return;
      resetGesture();
      if (slideAnimation) { slideAnimation.cancel(); slideAnimation = null; }
      if (reducedMotion() || typeof preview.animate !== 'function') { preview.close(); return; }
      closing = true;
      const target = previewAnimation && settledRect ? settledRect : preview.getBoundingClientRect();
      const source = manager.open ? openingSource : sourceFrame(activeId) || openingSource;
      const current = typeof getComputedStyle === 'function' ? getComputedStyle(preview) : null;
      const from = { transform: current ? current.transform : 'none', opacity: current ? current.opacity : 1 };
      if (previewAnimation) previewAnimation.cancel();
      preview.setAttribute('data-transition', 'closing');
      const animation = preview.animate([from, { transform: previewTransform(source, target), opacity: 0, borderRadius: '0px' }],
        { duration: 460, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' });
      previewAnimation = animation;
      animation.finished.catch(() => {}).then(() => {
        if (previewAnimation !== animation) return;
        preview.close(); animation.cancel(); previewAnimation = null; closing = false;
        preview.removeAttribute('data-transition');
      });
    }
    function resetGesture() { fistSince = null; fistSamples = 0; lastFistAt = null; handSwipe.reset(); }
    function resetFist() { fistSince = null; fistSamples = 0; lastFistAt = null; }
    const status = message => { $('photo-status').textContent = message; $('photo-paste-status').textContent = message; };
    let album;
    try { album = repository(); } catch { album = { load: async () => defaults, save: async () => { throw new Error('本地存储不可用'); } }; }
    async function save() {
      try { await album.save(entries.filter(e => !e.remote).map(({ id, name, src }) => ({ id, name, src }))); return true; }
      catch { status('浏览器未能保存改动，刷新后可能恢复旧照片。可删除一些照片后重试。'); announce('照片已显示，但本次改动未能保存'); return false; }
    }
    function show(id, source = sourceFrame(id)) {
      if (closing) return false;
      const p = entries.find(e => e.id === id); if (!p) return false;
      if (!preview.open && document.body.classList) document.body.classList.add('photo-viewing');
      $('photo-full').width = p.image.naturalWidth; $('photo-full').height = p.image.naturalHeight;
      $('photo-full').src = p.src; $('photo-full').alt = p.name; $('photo-title').textContent = p.name;
      activeId = p.id;
      $('photo-position').textContent = (entries.indexOf(p) + 1) + ' / ' + entries.length;
      $('photo-previous').disabled = $('photo-next').disabled = entries.length < 2;
      if (!preview.open) { resetGesture(); openingSource = source; preview.showModal(); animateOpen(source); }
      return true;
    }
    function step(direction = 1) {
      if (busy) { announce('照片正在载入，请稍候再试'); return false; }
      if (!entries.length) { announce('先在「照片挂饰」中添加一张照片吧'); return false; }
      const current = preview.open ? entries.findIndex(p => p.id === activeId) : -1;
      const next = current < 0 ? 0 : (current + direction + entries.length) % entries.length;
      if (closing || previewAnimation || (slideAnimation && slideAnimation.playState === 'running')) return false;
      if (!show(entries[next].id)) return false;
      const image = $('photo-full');
      if (entries.length > 1 && !reducedMotion() && typeof image.animate === 'function') {
        if (slideAnimation) slideAnimation.cancel();
        slideAnimation = image.animate([
          { transform: 'translateX(' + (direction > 0 ? 55 : -55) + 'px)', opacity: .35 },
          { transform: 'none', opacity: 1 }
        ], { duration: 300, easing: 'cubic-bezier(.22, 1, .36, 1)' });
      }
      return true;
    }
    function handleGesture(pose, now, action, motion) {
      if (closing) return '正在收起照片…';
      if (manager.open && !preview.open) { resetGesture(); return '正在挑选照片 · 点击想看的缩略图'; }
      if (action === 'point' && !preview.open) {
        if (busy) { announce('照片正在载入，请稍候再试'); return '照片载入中 · 稍候再试'; }
        if (!entries.length) { announce('先在「照片挂饰」中添加一张照片吧'); return '请先添加照片挂饰'; }
        if (!selectedFrame) { announce('请旋转或捏住拖动，把想看的照片移到中央准星，再伸食指'); return '对准中央 · 让照片来到准星处'; }
        show(selectedFrame.id);
      }
      if (!preview.open) { resetGesture(); return ''; }
      if (pose === 'fist') {
        handSwipe.reset();
        if (fistSince === null || lastFistAt === null || now - lastFistAt > 250) { fistSince = now; fistSamples = 0; }
        lastFistAt = now; fistSamples++;
        if (fistSamples >= 3 && now - fistSince >= 450) { closePreview(); return '照片已收起 · 继续圣诞魔法'; }
        return '握拳保持半秒 · 收起照片';
      }
      resetFist();
      if (!previewAnimation && (pose === 'open' || pose === 'move')) {
        const direction = handSwipe.update(motion, now);
        if (direction) step(direction);
      } else handSwipe.reset();
      return '看照片 · 左划下一张 / 右划上一张 / 握拳关闭';
    }
    function update() {
      grid.replaceChildren(); $('photo-count').textContent = entries.length + ' / ' + MAX;
      $('export-album').disabled = busy || !entries.length;
      $('import-album').disabled = busy;
      $('choose-photos').disabled = busy || entries.length >= MAX;
      $('choose-local-photos').disabled = busy || entries.length >= MAX;
      for (const [index, p] of entries.entries()) {
        const card = document.createElement('div'); card.className = 'photo-card';
        const open = document.createElement('button'); open.className = 'photo-thumb'; open.type = 'button'; open.setAttribute('aria-label', '放大' + p.name); open.title = '第 ' + (index + 1) + ' 张 · ' + p.name;
        const number = document.createElement('span'); number.className = 'photo-number'; number.textContent = String(index + 1).padStart(2, '0'); number.setAttribute('aria-hidden', 'true');
        const image = document.createElement('img'); image.loading = 'lazy'; image.decoding = 'async'; image.src = p.src; image.alt = p.name; open.append(image, number); open.onclick = () => {
          const r = typeof open.getBoundingClientRect === 'function' ? open.getBoundingClientRect() : null;
          show(p.id, r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, width: r.width, height: r.height, angle: 0 } : null);
        };
        const remove = document.createElement('button'); remove.className = 'photo-remove'; remove.type = 'button'; remove.textContent = '移除'; remove.setAttribute('aria-label', '移除' + p.name);
        remove.disabled = busy; remove.onclick = async () => { if (busy) return; busy = true; entries = entries.filter(e => e.id !== p.id); frames = []; update(); const ok = await save(); busy = false; update(); if (ok) status('已移除；原始照片仍保留在电脑中。'); };
        card.append(open, remove); grid.append(card);
      }
    }
    async function restore(records) {
      const version = ++generation;
      const results = await Promise.allSettled(records.map(async p => ({ ...p, image: await loadImage(p.src) })));
      if (version !== generation) return;
      entries = results.filter(p => p.status === 'fulfilled').map(p => p.value);
      update();
      if (entries.length < records.length) status('部分照片未能载入，请刷新重试，或重新添加对应照片。');
      else status(entries.length ? '照片仅保存在当前浏览器，可用手势或点相框查看。' : '选几张喜欢的照片，挂上你的圣诞树。');
    }
    // 合并云端投稿照片：按 id 去重；已存在但地址变化（临时 URL 刷新）则更新；都不写入本地相册。
    async function mergeRemote(records) {
      if (!Array.isArray(records) || !records.length) return 0;
      const version = ++generation;
      const byId = new Map(entries.map(e => [e.id, e]));
      const targets = [];
      for (const r of records) {
        if (!r || typeof r.id !== 'string' || !r.id || typeof r.name !== 'string' || !validSrc(r.src)) continue;
        const existing = byId.get(r.id);
        if (existing && existing.src === r.src) continue;
        targets.push({ id: r.id, name: r.name.slice(0, 120), src: r.src, remote: true });
      }
      if (!targets.length) { update(); return 0; }
      const results = await Promise.allSettled(targets.map(async p => ({ ...p, image: await loadImage(p.src) })));
      if (version !== generation) return 0;
      let added = 0;
      for (const r of results) {
        if (r.status !== 'fulfilled') continue;
        const p = r.value;
        const idx = entries.findIndex(e => e.id === p.id);
        if (idx >= 0) entries[idx] = p; else { entries.push(p); added++; }
      }
      update();
      return added;
    }
    let browsing = false;
    function setManagerMode(browse) {
      browsing = browse;
      manager.setAttribute('data-mode', browse ? 'browse' : 'manage');
      $('photo-manager-title').textContent = browse ? '挑一张，慢慢看。' : '把回忆，挂上枝头。';
      $('photo-manager-description').textContent = browse
        ? '所有照片都在这里，按添加顺序编号。点哪张就放大哪张，不受树上位置和遮挡影响；按 Escape 或握拳收起后，可继续挑选。'
        : '点击“添加照片”，在自定义区域粘贴你选好的照片，无需先保存到电脑。点击已有相框可放大查看。';
      $('photo-manager-mode').textContent = browse ? '＋ 添加与管理照片' : '▦ 挑选照片';
      resetGesture();
    }
    $('photos-button').onclick = () => { setManagerMode(false); manager.showModal(); };
    $('browse-photos').onclick = () => { setManagerMode(true); manager.showModal(); };
    $('photo-manager-mode').onclick = () => setManagerMode(!browsing);
    $('close-photos').onclick = () => manager.close();
    $('close-photo-preview').onclick = closePreview;
    preview.addEventListener('cancel', e => { e.preventDefault(); closePreview(); });
    $('photo-previous').onclick = () => step(-1);
    $('photo-next').onclick = () => step(1);
    preview.addEventListener('close', () => {
      resetGesture(); pointerStart = null;
      if (document.body.classList) document.body.classList.remove('photo-viewing');
    });
    preview.addEventListener('keydown', e => {
      if (e.repeat) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
    });
    preview.addEventListener('pointerdown', e => {
      if (e.isPrimary === false || e.button !== 0 || closing || previewAnimation) { pointerStart = null; return; }
      pointerStart = { x: e.clientX, y: e.clientY, time: e.timeStamp, id: e.pointerId };
      if (typeof preview.setPointerCapture === 'function') preview.setPointerCapture(e.pointerId);
    });
    preview.addEventListener('pointerup', e => {
      if (!pointerStart || pointerStart.id !== e.pointerId) return;
      const start = pointerStart; pointerStart = null;
      const end = { x: e.clientX, y: e.clientY, time: e.timeStamp };
      if (Math.hypot(end.x - start.x, end.y - start.y) > 12) suppressClickUntil = e.timeStamp + 450;
      const threshold = Math.max(45, Math.min(90, (typeof innerWidth === 'number' ? innerWidth : 400) * .12));
      const direction = swipeDirection(start, end, threshold);
      if (direction) step(direction);
    });
    preview.addEventListener('pointercancel', () => { pointerStart = null; });
    preview.addEventListener('lostpointercapture', () => { pointerStart = null; });
    for (const dialog of [manager, preview]) {
      dialog.addEventListener('click', e => { if (e.target === dialog && !(dialog === preview && e.timeStamp < suppressClickUntil)) { const r = dialog.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) { if (dialog === preview) closePreview(); else dialog.close(); } } });
      dialog.addEventListener('keydown', e => e.stopPropagation());
    }
    $('choose-photos').onclick = () => {
      $('photo-add-panel').hidden = false;
      $('choose-photos').setAttribute('aria-expanded', 'true');
      $('photo-paste-zone').focus();
    };
    $('photo-paste-zone').onclick = () => {
      $('photo-paste-zone').focus();
      $('photo-paste-status').textContent = '现在按 Ctrl + V（Mac：Command + V）即可添加已复制的照片。';
    };
    $('choose-local-photos').onclick = () => picker.click();
    $('export-album').onclick = () => {
      if (busy || !entries.length) return;
      let url;
      try {
        const text = encodeAlbum(entries);
        url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url; link.download = '2302圣诞相册-' + entries.length + '张.json';
        document.body.append(link); link.click(); link.remove();
        status('已请求下载含 ' + entries.length + ' 张真实照片的相册文件。请在浏览器中完成保存；把文件交给我，可制作带照片的成品。');
        announce('请保存相册文件 · 照片不会从当前网页删除');
      } catch { status('相册导出未完成，请重试或检查浏览器下载设置。'); }
      finally { if (url) setTimeout(() => URL.revokeObjectURL(url), 60000); }
    };
    $('import-album').onclick = () => { if (!busy) $('album-picker').click(); };
    $('album-picker').onchange = async () => {
      const file = $('album-picker').files?.[0]; $('album-picker').value = '';
      if (!file || busy) return;
      busy = true; update();
      try {
        if (file.size > 13000000) throw new Error('相册文件不能超过13MB');
        const records = mergeAlbum(entries, decodeAlbum(await file.text()));
        const loaded = await Promise.all(records.map(async p => ({ ...p, image: await loadImage(p.src) })));
        await album.save(records);
        entries = loaded; frames = []; selectedFrame = null;
        status('相册已导入并保存，共 ' + entries.length + ' 张；原有照片保留。'); announce('照片已一起带到这个浏览器');
      } catch (error) { status('导入未完成，原相册未改动：' + error.message); }
      finally { busy = false; update(); }
    };

    async function importFiles(files, pasted = false) {
      if (!files.length) return;
      const report = message => { status(message); announce(message); };
      if (busy) { report('照片正在处理，请稍候再粘贴或添加。'); return; }
      const available = MAX - entries.length;
      if (available <= 0) { report('已挂满60张照片，请先移除几张再添加。'); return; }
      busy = true; update(); let added = 0, failed = 0;
      for (const file of files.slice(0, available)) {
        status('正在处理照片 ' + (added + failed + 1) + ' / ' + Math.min(files.length, available) + '…');
        let url;
        try {
          if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 25 * 1024 * 1024) throw new Error('不支持的图片');
          url = URL.createObjectURL(file); const image = await loadImage(url);
          if (!image.naturalWidth || !image.naturalHeight) throw new Error('图片无尺寸');
          const fit = contain(image.naturalWidth, image.naturalHeight, 640, 640);
          const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(fit.width)); canvas.height = Math.max(1, Math.round(fit.height));
          const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
          let src = canvas.toDataURL('image/jpeg', .8);
          if (src.length >= 200000) src = canvas.toDataURL('image/jpeg', .55);
          if (src.length >= 200000) throw new Error('照片压缩失败');
          const name = pasted ? '粘贴照片 ' + new Date().toLocaleString('zh-CN') + ' · ' + (added + 1) : (file.name || '照片');
          const p = { id: 'photo-' + crypto.randomUUID(), name: name.slice(0, 120), src };
          validate([p]); entries.push({ ...p, image: await loadImage(src) }); added++;
        } catch { failed++; } finally { if (url) URL.revokeObjectURL(url); }
      }
      const ok = added ? await save() : true; busy = false; update();
      if (ok) {
        const message = '已' + (pasted ? '粘贴添加 ' : '添加 ') + added + ' 张。' + (failed ? failed + ' 张读取失败，请用25MB以内的JPG/PNG/WebP。' : '') + (files.length > available ? '最多挂60张，其余未添加。' : '照片仅保存在当前浏览器。');
        status(message);
        announce(failed || files.length > available || !added ? message : '✧ ' + added + ' 张' + (pasted ? '粘贴照片' : '回忆') + '，已经挂上圣诞树');
      }
    }
    picker.onchange = () => {
      const files = Array.from(picker.files || []); picker.value = '';
      return importFiles(files);
    };
    document.addEventListener('paste', event => {
      const path = event.composedPath ? event.composedPath() : [event.target];
      if (path.some(node => node?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(node?.tagName || ''))) return;
      const files = clipboardImages(event.clipboardData);
      if (!files.length) {
        const message = '剪贴板里没有可读取的图片，请在微信照片上右键选择“复制”或“复制图片”，再回来粘贴。';
        $('photo-paste-status').textContent = message;
        announce(message);
        return;
      }
      event.preventDefault();
      return importFiles(files, true);
    });
    const ready = (async () => {
      let records = defaults;
      try { records = await album.load(); }
      catch { announce('照片记录读取失败，请刷新重试；原存储记录未被覆盖'); }
      await restore(records);
    })().finally(() => { busy = false; update(); });
    function draw(ctx, project, state, scale, time, reducedMotion, viewport) {
      frames = layout(entries, project, state, scale, time, reducedMotion, viewport);
      selectedFrame = centerTarget(frames, viewport);
      const nearest = selectedFrame;
      for (const frame of frames) {
        const { entry, x, y, width, height, angle } = frame;
        const selected = nearest === frame;
        ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
        ctx.translate(x, y); ctx.rotate(angle);
        ctx.strokeStyle = '#e7ce8d'; ctx.lineWidth = Math.max(.7, width * .018);
        ctx.beginPath(); ctx.moveTo(0, -height * .82); ctx.lineTo(-width * .28, -height / 2); ctx.moveTo(0, -height * .82); ctx.lineTo(width * .28, -height / 2); ctx.stroke();
        ctx.shadowColor = selected ? '#ffdf8dcc' : '#ffd57980'; ctx.shadowBlur = width * (selected ? .40 : .24);
        const gold = ctx.createLinearGradient(-width / 2, -height / 2, width / 2, height / 2);
        gold.addColorStop(0, '#fff2bc'); gold.addColorStop(.35, '#bc8642'); gold.addColorStop(.6, '#ffe6a4'); gold.addColorStop(1, '#8d5d2d');
        ctx.fillStyle = gold; ctx.fillRect(-width / 2, -height / 2, width, height); ctx.shadowBlur = 0;
        const inset = width * .075, iw = width - 2 * inset, ih = height - 2 * inset;
        ctx.fillStyle = '#19201d'; ctx.fillRect(-iw / 2, -ih / 2, iw, ih);
        const fit = contain(entry.image.naturalWidth, entry.image.naturalHeight, iw, ih);
        ctx.drawImage(entry.image, -fit.width / 2, -fit.height / 2, fit.width, fit.height);
        ctx.strokeStyle = '#fff1c777'; ctx.lineWidth = .7; ctx.strokeRect(-width / 2 + 2, -height / 2 + 2, Math.max(0, width - 4), Math.max(0, height - 4));
        ctx.fillStyle = '#cf3353'; ctx.beginPath(); ctx.ellipse(-width * .09, -height * .77, width * .11, width * .055, .4, 0, Math.PI * 2); ctx.ellipse(width * .09, -height * .77, width * .11, width * .055, -.4, 0, Math.PI * 2); ctx.fill();
        if (selected) {
          ctx.strokeStyle = '#fff0ba'; ctx.lineWidth = Math.max(1, width * .025);
          ctx.strokeRect(-width / 2 - 2, -height / 2 - 2, width + 4, height + 4);
        }
        ctx.restore();
      }
      if (viewport && !manager.open && !preview.open && entries.length) {
        const x = viewport.width / 2, y = viewport.height / 2;
        ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.strokeStyle = nearest ? '#fff1b8' : '#d7c99b88'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(x, y, 16, 0, Math.PI * 2); ctx.moveTo(x - 23, y); ctx.lineTo(x - 10, y); ctx.moveTo(x + 10, y); ctx.lineTo(x + 23, y); ctx.moveTo(x, y - 23); ctx.lineTo(x, y - 10); ctx.moveTo(x, y + 10); ctx.lineTo(x, y + 23); ctx.stroke();
        ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = nearest ? '#fff1b8' : '#d7c99b';
        ctx.shadowColor = '#000'; ctx.shadowBlur = 6;
        ctx.fillText(nearest ? '第 ' + (entries.indexOf(nearest.entry) + 1) + ' 张 · 食指保持半秒打开' : '把照片移到中央 · 捏合放大 / 收指捏住拖动', x, y + 43); ctx.restore();
      }
    }
    return { ready, draw, handleGesture, resetGesture, isViewing: () => preview.open, openAt(x, y) { const id = hitTest(frames, x, y); return id ? show(id) : false; }, mergeRemote };
  }
  return { MAX, KEY, defaults, validate, encodeAlbum, decodeAlbum, mergeAlbum, repository, clipboardImages, position, contain, hitTest, frontmost, centerTarget, layout, previewTransform, swipeDirection, HandSwipe, create };
});
