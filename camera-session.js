/* Camera lifetime is separate from the animation so recoverable failures do not end user intent. */
(function (root) {
  'use strict';
  const INTENT_KEY = 'christmas-camera-enabled';
  class CameraSession {
    constructor({ video, createModel, onState = () => {}, onResults = () => {}, mediaDevices, storage, clock = {}, maxRetries = 4 }) {
      this.video = video;
      this.createModel = createModel;
      this.onState = onState;
      this.onResults = onResults;
      this.mediaDevices = mediaDevices ?? root.navigator?.mediaDevices;
      try { this.storage = storage ?? root.sessionStorage; } catch { this.storage = null; }
      this.clock = {
        now: () => performance.now(), raf: callback => requestAnimationFrame(callback),
        caf: id => cancelAnimationFrame(id), setTimeout: (callback, delay) => setTimeout(callback, delay),
        clearTimeout: id => clearTimeout(id), isVisible: () => !root.document?.hidden, ...clock
      };
      this.maxRetries = maxRetries;
      this.wanted = false;
      this.phase = 'idle';
      this.generation = 0;
      this.stream = null;
      this.model = null;
      this.preferCPU = false;
      this.retries = 0;
      this.frameId = null;
      this.retryTimer = null;
      this.watchdog = null;
      this.lastTimestamp = -1;
    }
    remember(enabled) {
      try { if (enabled) this.storage?.setItem(INTENT_KEY, '1'); else this.storage?.removeItem(INTENT_KEY); } catch { /* Private storage can be unavailable. */ }
    }
    restore() {
      let enabled = false;
      try { enabled = this.storage?.getItem(INTENT_KEY) === '1'; } catch { /* First-time users still opt in manually. */ }
      if (enabled && !this.wanted) this.start();
    }
    notify(phase, message, error = false) {
      this.phase = phase;
      this.onState({ phase, message, error, wanted: this.wanted, hasStream: Boolean(this.stream) });
    }
    current(generation) { return this.wanted && this.generation === generation; }
    async start() {
      if (this.wanted) return;
      this.wanted = true; this.retries = 0; this.preferCPU = false;
      this.remember(true);
      return this.connect(++this.generation);
    }
    async useCompatibilityMode() {
      if (!this.wanted || !['running', 'paused'].includes(this.phase)) return;
      this.cancelWork(); this.closeModel(); this.preferCPU = true; this.retries = 0;
      return this.connect(++this.generation);
    }
    closeModel() {
      const model = this.model; this.model = null;
      try { model?.close(); } catch (error) { console.warn('Hand model cleanup:', error); }
    }
    releaseStream() {
      const stream = this.stream; this.stream = null;
      stream?.getTracks().forEach(track => track.stop());
      this.video.pause(); this.video.srcObject = null;
    }
    cancelWork() {
      this.clock.caf(this.frameId); this.frameId = null;
      this.clock.clearTimeout(this.retryTimer); this.retryTimer = null;
      this.clock.clearTimeout(this.watchdog); this.watchdog = null;
    }
    stop({ preserveIntent = false } = {}) {
      this.wanted = false; ++this.generation;
      this.cancelWork(); this.releaseStream(); this.closeModel();
      if (!preserveIntent) this.remember(false);
      this.notify('idle', '摄像头已关闭 · 画面仅在本机处理');
    }
    fail(error) {
      this.stop();
      const messages = {
        ModelLoadError: '相机可用，但手势模型加载失败；请检查网络能否访问 jsDelivr 和 Google 模型资源，再重新开启手势',
        NotAllowedError: '摄像头未获授权；可在地址栏允许后重试',
        SecurityError: '浏览器限制了摄像头访问，请检查权限后重试',
        NotFoundError: '没有检测到摄像头，仍可使用鼠标互动',
        NotReadableError: '摄像头暂时不可用或被占用，请检查后重试'
      };
      this.notify('error', messages[error.name] || `自动恢复未成功：${error.message || '请检查摄像头和网络后重试'}。仍可用按钮互动`, true);
    }
    async connect(generation) {
      this.notify(this.retries ? 'recovering' : 'starting', this.retries ? `正在自动恢复手势（${this.retries}/${this.maxRetries}）…` : '正在开启摄像头…');
      try {
        if (!this.mediaDevices?.getUserMedia) throw Object.assign(new Error('请使用 localhost 或 HTTPS 地址打开'), { name: 'SecurityError' });
        const track = this.stream?.getVideoTracks()[0];
        if (!track || track.readyState === 'ended') {
          this.releaseStream();
          const candidate = await this.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
          if (!this.current(generation)) { candidate.getTracks().forEach(item => item.stop()); return; }
          this.stream = candidate;
          candidate.getVideoTracks()[0].addEventListener('ended', () => {
            if (this.wanted && this.stream === candidate) this.recover(new Error('摄像头连接中断'), 'stream');
          });
        }
        this.video.srcObject = this.stream;
        await this.video.play();
        if (!this.current(generation)) return;
        if (!this.model) {
          this.notify(this.retries ? 'recovering' : 'starting', this.retries ? '正在恢复手势识别，请稍候…' : '正在加载手势模型，首次打开可能需要一点时间…');
          let model;
          try { model = await this.createModel(this.preferCPU ? 'CPU' : 'GPU'); }
          catch (error) { throw Object.assign(new Error(error.message || '手势模型不可用'), { name: 'ModelLoadError' }); }
          if (!this.current(generation)) { try { model.close(); } catch {} return; }
          this.model = model;
        }
        this.lastVideoTime = -1; this.lastDetection = -Infinity;
        this.lastProgress = this.runningSince = this.clock.now();
        this.notify(this.clock.isVisible() ? 'running' : 'paused', this.clock.isVisible() ? '手势已开启 · 把整只手放进镜头' : '手势已待命 · 返回页面自动继续');
        this.schedule(generation);
      } catch (error) {
        if (!this.current(generation)) return;
        if (['NotAllowedError', 'SecurityError', 'NotFoundError'].includes(error.name)) this.fail(error);
        else this.recover(error, error.name === 'ModelLoadError' ? 'model' : 'stream');
      }
    }
    recover(error, kind) {
      if (!this.wanted || this.retryTimer !== null) return;
      this.cancelWork();
      if (++this.retries > this.maxRetries) { this.fail(error); return; }
      const generation = ++this.generation;
      if (kind === 'model') { this.preferCPU = true; this.closeModel(); }
      if (kind === 'stream') this.releaseStream();
      this.notify('recovering', kind === 'model' ? `手势模型未就绪，正在以兼容模式重试（${this.retries}/${this.maxRetries}）…` : `连接短暂中断，正在自动恢复（${this.retries}/${this.maxRetries}）…`);
      console.warn(`Hand session recovery (${kind}, ${this.retries}):`, error);
      this.retryTimer = this.clock.setTimeout(() => {
        this.retryTimer = null;
        if (this.current(generation)) this.connect(generation);
      }, Math.min(500 * 2 ** (this.retries - 1), 4000));
    }
    schedule(generation) {
      if (!this.current(generation) || !this.clock.isVisible()) return;
      if (this.frameId === null) this.frameId = this.clock.raf(() => { this.frameId = null; this.tick(generation); });
      if (this.watchdog === null) this.watchdog = this.clock.setTimeout(() => {
        this.watchdog = null;
        if (!this.current(generation) || !this.clock.isVisible()) return;
        if (this.clock.now() - this.lastProgress > 8000) this.recover(new Error('摄像头画面暂时停滞'), 'stream');
        else this.schedule(generation);
      }, 1500);
    }
    tick(generation) {
      if (!this.current(generation) || !this.clock.isVisible()) return;
      const now = this.clock.now();
      if (this.video.readyState >= 2 && this.video.currentTime !== this.lastVideoTime && now - this.lastDetection >= 65) {
        this.lastVideoTime = this.video.currentTime; this.lastDetection = this.lastProgress = now;
        try {
          // A reused model must always receive a strictly increasing timestamp, including after resume.
          this.lastTimestamp = Math.max(now, this.lastTimestamp + .001);
          const results = this.model.detectForVideo(this.video, this.lastTimestamp);
          this.onResults(results, now);
          if (now - this.runningSince > 15000) this.retries = 0;
        } catch (error) { this.recover(error, 'model'); return; }
      }
      this.schedule(generation);
    }
    visibilityChanged() {
      if (!this.wanted || !['running', 'paused'].includes(this.phase)) return;
      if (!this.clock.isVisible()) {
        this.cancelWork();
        this.notify('paused', '手势已待命 · 返回页面自动继续');
        return;
      }
      const generation = this.generation;
      if (this.stream?.getVideoTracks()[0]?.readyState !== 'live') { this.recover(new Error('返回页面时重连摄像头'), 'stream'); return; }
      this.lastProgress = this.runningSince = this.clock.now();
      this.lastVideoTime = -1;
      this.notify('running', '手势已恢复 · 把整只手放进镜头');
      this.video.play().then(() => { if (this.current(generation)) this.schedule(generation); }).catch(error => { if (this.current(generation)) this.recover(error, 'stream'); });
    }
  }
  if (typeof module === 'object' && module.exports) module.exports = { CameraSession, INTENT_KEY };
  else root.TreeCameraSession = CameraSession;
})(globalThis);
