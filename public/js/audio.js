export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.bgmVol = 0.45;
    this.sfxVol = 0.7;
    this.mode = 'normal';
    this.bgmTimer = null;
    this.step = 0;
    this.started = false;
    this.lastAtkSfxAt = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.started) {
      this.started = true;
      this._startBgmLoop();
    }
  }

  setMode(nextMode) {
    if (this.mode === nextMode) return;
    this.mode = nextMode;
    this.step = 0;
    if (this.started) this._startBgmLoop();
  }

  setVolumes(bgmVol, sfxVol) {
    this.bgmVol = Math.max(0, Math.min(1, Number(bgmVol)));
    this.sfxVol = Math.max(0, Math.min(1, Number(sfxVol)));
  }

  _startBgmLoop() {
    if (this.bgmTimer) clearInterval(this.bgmTimer);
    const intervalMs = this.mode === 'boss' ? 165 : 280;
    this.bgmTimer = setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || this.bgmVol <= 0.01) return;
      this._playBgmStep();
    }, intervalMs);
  }

  _playBgmStep() {
    const t = this.ctx.currentTime;
    const isBoss = this.mode === 'boss';
    const bassNotes = isBoss
      ? [65.41, 65.41, 77.78, 65.41, 98.0, 92.5, 77.78, 61.74]
      : [82.41, 82.41, 98.0, 82.41, 110.0, 98.0, 73.42, 82.41];

    const note = bassNotes[this.step % bassNotes.length];
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isBoss ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(note, t);

    const vol = this.bgmVol * (isBoss ? 0.14 : 0.1);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (isBoss ? 0.14 : 0.23));

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.25);

    if (isBoss && this.step % 2 === 0) {
      const kick = this.ctx.createOscillator();
      const kGain = this.ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(125, t);
      kick.frequency.exponentialRampToValueAtTime(38, t + 0.1);
      kGain.gain.setValueAtTime(this.bgmVol * 0.22, t);
      kGain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      kick.connect(kGain);
      kGain.connect(this.ctx.destination);
      kick.start(t);
      kick.stop(t + 0.12);
    }

    this.step++;
  }

  playShot(tier = 1) {
    if (!this.ctx || this.sfxVol <= 0.01) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = tier >= 4 ? 'sawtooth' : tier === 3 ? 'square' : 'triangle';
    const startFreq = tier >= 6 ? 640 : tier >= 4 ? 520 : tier === 3 ? 420 : 340;
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(75, t + 0.11);
    gain.gain.setValueAtTime(this.sfxVol * 0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.13);
  }

  playReload() {
    if (!this.ctx || this.sfxVol <= 0.01) return;
    const t = this.ctx.currentTime;
    const stages = [
      { delay: 0.0, freq: 310, endFreq: 180, type: 'square', dur: 0.06, vol: 0.16 },
      { delay: 0.24, freq: 520, endFreq: 680, type: 'triangle', dur: 0.09, vol: 0.18 },
      { delay: 0.56, freq: 760, endFreq: 980, type: 'sawtooth', dur: 0.07, vol: 0.15 }
    ];
    stages.forEach((st) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = st.type;
      osc.frequency.setValueAtTime(st.freq, t + st.delay);
      osc.frequency.exponentialRampToValueAtTime(st.endFreq, t + st.delay + st.dur);
      gain.gain.setValueAtTime(this.sfxVol * st.vol, t + st.delay);
      gain.gain.exponentialRampToValueAtTime(0.001, t + st.delay + st.dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t + st.delay);
      osc.stop(t + st.delay + st.dur + 0.01);
    });
  }

  playHit() {
    if (!this.ctx || this.sfxVol <= 0.01) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(980, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.05);
    gain.gain.setValueAtTime(this.sfxVol * 0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.07);
  }

  playMonsterAttack(isBoss = false) {
    if (!this.ctx || this.sfxVol <= 0.01) return;
    const now = performance.now();
    if (now - this.lastAtkSfxAt < 180) return;
    this.lastAtkSfxAt = now;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isBoss ? 140 : 185, t);
    osc.frequency.exponentialRampToValueAtTime(isBoss ? 48 : 68, t + 0.16);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, t);
    gain.gain.setValueAtTime(this.sfxVol * (isBoss ? 0.16 : 0.09), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.19);
  }

  playPlayerDown() {
    if (!this.ctx || this.sfxVol <= 0.01) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.exponentialRampToValueAtTime(88, t + 0.28);
    gain.gain.setValueAtTime(this.sfxVol * 0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.32);
  }

  playStep() {
    if (!this.ctx || this.sfxVol <= 0.01) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.045);
    gain.gain.setValueAtTime(this.sfxVol * 0.06, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.055);
  }

  playExplosion(isBoss = false) {
    if (!this.ctx || this.sfxVol <= 0.01) return;
    const t = this.ctx.currentTime;
    const dur = isBoss ? 0.45 : 0.2;
    const bufferSize = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isBoss ? 280 : 420, t);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(this.sfxVol * (isBoss ? 0.28 : 0.14), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(t);
  }

  playGacha() {
    if (!this.ctx || this.sfxVol <= 0.01) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + i * 0.06);
      gain.gain.setValueAtTime(this.sfxVol * 0.15, t + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.06 + 0.18);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t + i * 0.06);
      osc.stop(t + i * 0.06 + 0.2);
    });
  }
}
