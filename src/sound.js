(() => {
  'use strict';

  // Bass, four string voices, then three notes for the glass motif.
  const score = [
    [38, 45, 53, 57, 64, 69, 76, 74], // Dm(add9)
    [34, 41, 50, 57, 60, 65, 69, 72], // Bbmaj9
    [33, 41, 48, 55, 60, 67, 72, 69], // F(add9)/A
    [36, 43, 52, 57, 62, 64, 67, 62], // C6/9
    [38, 45, 53, 60, 64, 65, 72, 69], // Dm9
    [31, 43, 50, 58, 62, 69, 74, 70], // Gm(add9)
    [34, 41, 50, 57, 64, 65, 69, 64], // Bbmaj7(#11)
    [33, 40, 52, 55, 62, 67, 64, 62], // A7sus4
  ];
  const bar = 14;
  const hz = midi => 440 * 2 ** ((midi - 69) / 12);
  const unit = n => Math.min(1, Math.max(0, n || 0));
  const connect = (node, output) => { node.connect(output); return node; };

  window.HorizonSound = class HorizonSound {
    constructor() {
      this.enabled = false;
      this.speed = 0;
      this.height = 0.5;
      this.ticket = 0;
    }

    async setEnabled(on) {
      const ticket = ++this.ticket;
      clearTimeout(this.sleep);
      if (!on) {
        this.enabled = false;
        clearInterval(this.clock);
        if (!this.ctx) return;
        this.volume.gain.setTargetAtTime(0, this.ctx.currentTime, 0.055);
        this.sleep = setTimeout(() => {
          if (ticket === this.ticket) this.ctx.suspend().catch(() => {});
        }, 480);
        return;
      }
      if (!this.ctx) {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        try { this.init(ctx); }
        catch (err) {
          ctx.close().catch(() => {});
          this.ctx = null;
          throw err;
        }
      }
      await this.ctx.resume();
      if (ticket !== this.ticket) return;
      if (this.ctx.state !== 'running') throw new Error('音频未能启动');
      this.enabled = true;
      this.tick();
      clearInterval(this.clock);
      this.clock = setInterval(() => this.tick(), 800);
      this.updateAt = 0;
      this.setMotion(this.speed, this.height);
      this.volume.gain.setTargetAtTime(0.64, this.ctx.currentTime, 0.32);
    }

    stop() { return this.setEnabled(false); }

    init(ctx) {
      this.ctx = ctx;
      this.next = 0;
      this.step = 0;
      this.cooldown = Object.create(null);
      this.volume = connect(ctx.createGain(), ctx.destination);
      this.volume.gain.value = 0;
      const limiter = connect(ctx.createDynamicsCompressor(), this.volume);
      limiter.threshold.value = -14;
      limiter.knee.value = 13;
      limiter.ratio.value = 6;
      limiter.attack.value = 0.008;
      limiter.release.value = 0.35;
      this.mix = this.filter('highpass', 26, 0.65, limiter);

      // Independent, diffuse stereo reflections with a short pre-delay.
      const air = connect(ctx.createGain(), this.mix);
      air.gain.value = 0.82;
      const hall = connect(ctx.createConvolver(), air);
      hall.buffer = this.noise(4.2, true);
      this.room = connect(ctx.createGain(), this.mix);
      this.room.connect(hall);
      this.strings = this.filter('lowpass', 620, 0.55, this.room);
      const breath = connect(ctx.createGain(), this.strings.frequency);
      breath.gain.value = 155;
      const drift = connect(ctx.createOscillator(), breath);
      drift.frequency.value = 0.041;
      drift.start();
      const harmonics = [0, 1, .44, .28, .18, .15, .11, .095, .08, .06, .05, .04];
      this.bow = ctx.createPeriodicWave(new Float32Array(harmonics.length), new Float32Array(harmonics));

      this.wind = connect(ctx.createGain(), this.room);
      this.wind.gain.value = 0;
      this.band = this.filter('bandpass', 160, 0.72, this.wind);
      const flow = connect(ctx.createBufferSource(), this.band);
      flow.buffer = this.noise(5, false);
      flow.loop = true;
      flow.start();
    }

    noise(seconds, tail) {
      const rate = this.ctx.sampleRate;
      const buffer = this.ctx.createBuffer(2, Math.round(rate * seconds), rate);
      for (let ch = 0; ch < 2; ch++) {
        const data = buffer.getChannelData(ch);
        for (let i = tail ? Math.floor(rate * .028) : 0; i < data.length; i++) {
          const decay = tail ? (1 - i / data.length) ** 3 : 1;
          data[i] = (Math.random() * 2 - 1) * decay;
        }
      }
      return buffer;
    }

    filter(type, freq, q, output) {
      const f = connect(this.ctx.createBiquadFilter(), output);
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      return f;
    }

    setMotion(intensity, elevation) {
      this.speed = unit(intensity);
      this.height = unit(elevation);
      if (!this.enabled) return;
      const t = this.ctx.currentTime;
      if (t < this.updateAt) return;
      this.updateAt = t + .075;
      const v = this.speed, h = this.height;
      this.strings.frequency.setTargetAtTime(460 + h * 470 + v * 880, t, .55);
      this.band.frequency.setTargetAtTime(100 + v * (320 + 380 * h), t, .31);
      this.wind.gain.setTargetAtTime(.026 + .33 * v * v, t, .36);
    }

    tone(freq, t, level, attack, hold, release, pan = 0, bowed = false, bend = 1) {
      const c = this.ctx;
      const stereo = connect(c.createStereoPanner(), bowed ? this.strings : this.room);
      stereo.pan.value = pan;
      const amp = connect(c.createGain(), stereo);
      const osc = connect(c.createOscillator(), amp);
      if (bowed) osc.setPeriodicWave(this.bow);
      osc.frequency.setValueAtTime(freq, t);
      if (bend !== 1) osc.frequency.exponentialRampToValueAtTime(freq * bend, t + attack);
      const peak = t + attack, end = peak + hold + release;
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(level, peak);
      if (hold) amp.gain.setValueAtTime(level, peak + hold);
      amp.gain.exponentialRampToValueAtTime(.00001, end);
      osc.start(t);
      osc.stop(end + .02);
    }

    glass(note, t, volume, pan, attack = .12) {
      const f = hz(note);
      this.tone(f, t, volume, attack, 0, 9, pan);
      this.tone(f * 2.003, t, volume * .24, attack * .72, 0, 5, pan * .6);
      this.tone(f * 3.012, t, volume * .068, attack * .42, 0, 2.3, -pan);
    }

    tick() {
      const now = this.ctx.currentTime;
      if (this.next > now + 2) return;
      const t = Math.max(now + .025, this.next);
      const n = this.step++;
      const notes = score[n % score.length];
      this.next = t + bar;
      this.tone(hz(notes[0] - 12), t, .083, 2.8, 11.5, 8);
      this.tone(hz(notes[0]), t, .087, 2.2, 12, 7, 0, true);
      for (let i = 1; i <= 4; i++) {
        for (const side of [-1, 1]) {
          const pitch = hz(notes[i] + side * (.019 + i * .004));
          this.tone(pitch, t + i * .12, .055 - i * .005, 3 + side * .4, 11.2, 10, side * (.26 + .14 * i), true);
        }
      }
      this.glass(notes[5], t + (n ? 2.6 : .65), .036, -.36, .4);
      if (n % 3 !== 1) this.glass(notes[6], t + 6.1, .026, .46, .26);
      this.glass(notes[7], t + 9.6, .032, .14, .52);
    }

    cue(type) {
      if (!this.enabled) return;
      const t = this.ctx.currentTime + .015;
      if (t < this.cooldown[type]) return;
      this.cooldown[type] = t + (type === 'fly' ? 2.8 : .52);
      const i = this.step - (t < this.next - bar ? 2 : 1);
      const notes = score[Math.max(0, i) % score.length];
      const bass = hz(notes[0]);
      if (type === 'fly') {
        this.tone(bass * .5, t, .105, 2.2, .28, 6, -.28, true, 2);
        this.tone(bass * .75, t + .4, .075, 2.35, .15, 5, .35, true, 2);
        this.glass(notes[6], t + 1.75, .046, .48, 1.35);
      } else if (type === 'pulse') {
        this.tone(bass * 1.5, t, .16, .18, 0, 3.6, 0, false, 1 / 3);
        this.glass(notes[5], t + .16, .045, -.32, .5);
      } else if (type === 'orbit') {
        this.glass(notes[3], t, .047, -.45);
        this.glass(notes[5], t + .54, .039, .42, .22);
      } else if (type === 'return') {
        this.glass(notes[4], t, .04, .28, .26);
        this.glass(notes[0] + 12, t + .58, .068, 0, .5);
      } else if (type === 'capture') {
        this.glass(notes[6], t, .032, .18, .035);
      }
    }
  };
})();
