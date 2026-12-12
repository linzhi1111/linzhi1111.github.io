/* Pure landmark rules and a one-shot gesture gate; shared by the page and regression tests. */
(function (root) {
  'use strict';
  const ACTIONS = new Set(['victory', 'thumbsUp', 'rock', 'point']);
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
  function classify(lm) {
    if (!Array.isArray(lm) || lm.length !== 21 || lm.some(p => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || (p.z !== undefined && !Number.isFinite(p.z)))) return { pose: 'move', palmSize: 0 };
    const palmSize = distance(lm[0], lm[9]);
    if (palmSize < .025) return { pose: 'move', palmSize };
    const up = [[8, 6], [12, 10], [16, 14], [20, 18]].map(([tip, pip]) => distance(lm[tip], lm[0]) > distance(lm[pip], lm[0]) * 1.16);
    const down = [[8, 6], [12, 10], [16, 14], [20, 18]].map(([tip, pip]) => distance(lm[tip], lm[0]) < distance(lm[pip], lm[0]) * 1.04);
    const [index, middle, ring, pinky] = up;
    const pinch = distance(lm[4], lm[8]) / palmSize;
    const isPinch = pinch < .44 && middle;
    const isGrab = pinch < .44 && !down[0] && down[1] && down[2] && down[3];
    // Screen-up thumb plus four folded fingers prevents sideways thumbs and fists from firing.
    const thumbUp = down.every(Boolean) && lm[4].y < lm[3].y - palmSize * .12 && lm[4].y < lm[2].y - palmSize * .35
      && distance(lm[4], lm[2]) > palmSize * .55 && lm[4].y < lm[6].y - palmSize * .15;
    const pose = isGrab ? 'grab' : isPinch ? 'pinch'
      : index && middle && down[2] && down[3] && distance(lm[8], lm[12]) > palmSize * .28 ? 'victory'
      : index && pinky && down[1] && down[2] ? 'rock'
      : index && down[1] && down[2] && down[3] ? 'point'
      : thumbUp ? 'thumbsUp'
      : up.filter(Boolean).length >= 3 ? 'open'
      : down.every(Boolean) ? 'fist' : 'move';
    return { pose, palmSize };
  }
  class PanGesture {
    constructor() { this.reset(); }
    reset() { this.anchor = null; this.last = null; this.samples = 0; this.active = false; }
    update(pose, point, now, position, bounds) {
      if (pose !== 'grab' || !point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) { this.reset(); return null; }
      if (this.last && (now - this.last.time > 250 || Math.hypot(point.x - this.last.x, point.y - this.last.y) > .20)) this.reset();
      this.last = { ...point, time: now };
      if (!this.anchor) this.anchor = { ...point, time: now, position: { ...position } };
      this.samples++;
      if (!this.active) {
        if (this.samples < 3 || now - this.anchor.time < 300) return null;
        // Acquire at the current hand position: entering drag never snaps the tree.
        this.active = true; this.anchor = { ...point, time: now, position: { ...position } };
      }
      const limit = (value, min, max) => Math.max(min, Math.min(max, value));
      return {
        x: limit(this.anchor.position.x + (point.x - this.anchor.x) * 1.5, bounds.minX, bounds.maxX),
        y: limit(this.anchor.position.y + (point.y - this.anchor.y) * 1.5, bounds.minY, bounds.maxY)
      };
    }
  }
  const ZOOM_MIN = .5, ZOOM_MAX = 12;
  class ZoomGesture {
    constructor() { this.reset(); }
    reset() { this.anchor = null; this.last = null; }
    update(pose, size, now, zoom) {
      if (pose !== 'pinch' || !Number.isFinite(size) || size < .025) { this.reset(); return null; }
      if (this.last && (now - this.last.time > 250 || size / this.last.size > 1.6 || size / this.last.size < .625)) this.reset();
      this.last = { size, time: now };
      if (!this.anchor) this.anchor = { size, zoom };
      // Regripping anchors at the retained zoom, so repeated strokes keep magnifying.
      return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, this.anchor.zoom * Math.pow(size / this.anchor.size, 2)));
    }
  }
  function panBounds(zoom, scale, width, height, centerX, centerY) {
    const extraX = Math.max(0, zoom - 1) * scale * 1.6 / width;
    const extraY = Math.max(0, zoom - 1) * scale * 1.6 / height;
    return { minX: .08 - centerX / width - extraX, maxX: .92 - centerX / width + extraX,
      minY: .12 - centerY / height - extraY, maxY: .88 - centerY / height + extraY };
  }
  class ActionGate {
    constructor({ holdMs = 450, releaseMs = 350, cooldownMs = 1500 } = {}) {
      this.holdMs = holdMs; this.releaseMs = releaseMs; this.cooldownMs = cooldownMs;
      this.lastFired = -Infinity; this.reset();
    }
    reset() { this.candidate = ''; this.since = 0; this.samples = 0; this.releaseSince = null; this.armed = true; }
    update(pose, now) {
      if (!ACTIONS.has(pose)) {
        this.candidate = ''; this.samples = 0;
        if (this.releaseSince === null) this.releaseSince = now;
        if (now - this.releaseSince >= this.releaseMs) this.armed = true;
        return null;
      }
      this.releaseSince = null;
      if (this.candidate !== pose) { this.candidate = pose; this.since = now; this.samples = 1; }
      else this.samples++;
      if (this.armed && this.samples >= 3 && now - this.since >= this.holdMs && now - this.lastFired >= this.cooldownMs) {
        this.armed = false; this.lastFired = now; return pose;
      }
      return null;
    }
  }
  const api = { classify, ActionGate, PanGesture, ZoomGesture, panBounds, ZOOM_MIN, ZOOM_MAX, ACTIONS };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TreeGestures = api;
})(globalThis);
