// Procedural WebAudio: granite rumble that follows the fastest stone, brush
// swish while sweeping, stone clacks, a small dockside cheer when points land,
// and a quiet night-market pad underneath. No audio files, no network. The
// context is only created after the first user gesture.

export function createAudio() {
  let ctx = null;
  let master = null;
  let rumbleGain = null;
  let rumbleFilter = null;
  let sweepGain = null;
  let muted = false;
  let musicTimer = 0;
  let chordStep = 0;

  function noiseBuffer(seconds) {
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28; // brownish, for granite on pebbled ice
      data[i] = last * 2.4;
    }
    return buffer;
  }

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.9;
      master.connect(ctx.destination);
      // Stone rumble loop, gain driven by stone speed each frame.
      const rumble = ctx.createBufferSource();
      rumble.buffer = noiseBuffer(2);
      rumble.loop = true;
      rumbleFilter = ctx.createBiquadFilter();
      rumbleFilter.type = 'lowpass';
      rumbleFilter.frequency.value = 240;
      rumbleGain = ctx.createGain();
      rumbleGain.gain.value = 0;
      rumble.connect(rumbleFilter).connect(rumbleGain).connect(master);
      rumble.start();
      // Brush swish loop, band-passed noise.
      const sweep = ctx.createBufferSource();
      sweep.buffer = noiseBuffer(1.5);
      sweep.loop = true;
      sweep.playbackRate.value = 1.7;
      const sweepFilter = ctx.createBiquadFilter();
      sweepFilter.type = 'bandpass';
      sweepFilter.frequency.value = 2600;
      sweepFilter.Q.value = 0.7;
      sweepGain = ctx.createGain();
      sweepGain.gain.value = 0;
      sweep.connect(sweepFilter).connect(sweepGain).connect(master);
      sweep.start();
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  function tone(freq, at, dur, type, gain, slideTo) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(gain, at + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(env).connect(master);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }

  return {
    ensure,
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.9;
    },
    get muted() { return muted; },
    /** Per-frame: fastest stone speed and whether a brush is down. */
    update(dt, stoneSpeed, sweeping) {
      if (!ctx || muted) return;
      const now = ctx.currentTime;
      const rumbleTarget = Math.min(0.5, stoneSpeed / 900);
      rumbleGain.gain.setTargetAtTime(rumbleTarget, now, 0.08);
      rumbleFilter.frequency.setTargetAtTime(180 + stoneSpeed * 0.55, now, 0.1);
      sweepGain.gain.setTargetAtTime(sweeping ? 0.16 : 0, now, 0.05);
      // Quiet pentatonic pad, one soft pluck every couple of seconds.
      musicTimer -= dt;
      if (musicTimer <= 0) {
        musicTimer = 2.1;
        const scale = [220, 261.63, 293.66, 329.63, 392, 440];
        const note = scale[[0, 2, 4, 3, 5, 4, 2, 1][chordStep % 8]];
        chordStep++;
        tone(note, now, 1.9, 'sine', 0.035);
        tone(note * 2, now + 0.02, 1.2, 'triangle', 0.012);
      }
    },
    clack(power) {
      if (!ctx || muted) return;
      const now = ctx.currentTime;
      tone(1900 + power * 900, now, 0.09, 'triangle', 0.05 + power * 0.16, 900);
      tone(320, now, 0.12, 'sine', 0.04 + power * 0.1, 140);
    },
    release() {
      if (!ctx || muted) return;
      tone(520, ctx.currentTime, 0.16, 'sine', 0.05, 260);
    },
    click() {
      if (!ctx || muted) return;
      tone(880, ctx.currentTime, 0.06, 'triangle', 0.05);
    },
    cheer(big) {
      if (!ctx || muted) return;
      const now = ctx.currentTime;
      const notes = big ? [523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25, 783.99];
      notes.forEach((n, i) => tone(n, now + i * 0.11, 0.5, 'triangle', 0.07));
      // Crowd swell: filtered noise rising and falling.
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(1.2);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1100;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0, now);
      env.gain.linearRampToValueAtTime(big ? 0.14 : 0.08, now + 0.25);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
      src.connect(filter).connect(env).connect(master);
      src.start(now);
    },
    groan() {
      if (!ctx || muted) return;
      const now = ctx.currentTime;
      tone(196, now, 0.55, 'triangle', 0.06, 147);
    },
  };
}
