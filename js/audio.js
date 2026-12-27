// All sound is synthesized; nothing is loaded from disk.
const MELODY = [72, 76, 79, 76, 81, 79, 76, 0, 74, 77, 81, 77, 83, 81, 79, 0, 72, 76, 79, 84, 83, 79, 76, 79, 77, 74, 71, 74, 72, 0, 72, 0];
const BASS = [48, 48, 50, 50, 45, 45, 43, 43];
const hz = (note) => 440 * 2 ** ((note - 69) / 12);

export function createAudio() {
  let ctx;
  let master;
  let engine;
  let engineGain;
  let muted = false;
  let step = 0;
  let next = 0;

  function tone(freq, at, dur, type, gain, slide) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (slide) osc.frequency.exponentialRampToValueAtTime(slide, at + dur);
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + dur);
    osc.connect(g).connect(master);
    osc.start(at);
    osc.stop(at + dur);
  }

  function schedule() {
    if (ctx.state !== 'running') return;
    next = Math.max(next, ctx.currentTime);
    while (next < ctx.currentTime + 0.3) {
      const n = MELODY[step % MELODY.length];
      if (n) tone(hz(n), next, 0.17, 'triangle', 0.07);
      if (step % 2 === 0) tone(150, next, 0.11, 'sine', 0.3, 45); // kick
      if (step % 4 === 2) tone(2400, next, 0.05, 'square', 0.03, 900); // snare tick
      if (step % 2 === 0) tone(hz(BASS[Math.floor(step / 4) % BASS.length] + (step % 4 ? 12 : 0)), next, 0.2, 'sine', 0.14);
      next += 0.135;
      step++;
    }
  }

  return {
    // Browsers only allow sound after a user gesture.
    unlock() {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = muted ? 0 : 0.8;
        master.connect(ctx.destination);
        engine = ctx.createOscillator();
        engine.type = 'sawtooth';
        engineGain = ctx.createGain();
        engineGain.gain.value = 0;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 420;
        engine.connect(filter).connect(engineGain).connect(master);
        engine.start();
        setInterval(schedule, 100);
      }
      ctx.resume();
    },
    suspend() {
      ctx?.suspend();
    },
    resume() {
      ctx?.resume();
    },
    toggle() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.8;
      return muted;
    },
    engine(speed, on) {
      if (!ctx) return;
      engine.frequency.setTargetAtTime(55 + Math.abs(speed) * 3.2, ctx.currentTime, 0.08);
      engineGain.gain.setTargetAtTime(on ? 0.09 : 0, ctx.currentTime, 0.1);
    },
    play(name) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const notes = {
        count: () => tone(440, t, 0.25, 'square', 0.12),
        go: () => tone(880, t, 0.5, 'square', 0.14),
        fire: () => {
          tone(1150, t, 0.06, 'sawtooth', 0.09, 110);
          tone(180, t, 0.07, 'square', 0.12, 50);
        },
        boom: () => tone(130, t, 0.3, 'sawtooth', 0.16, 30),
        pickup: () => [76, 83, 88].forEach((n, i) => tone(hz(n), t + i * 0.06, 0.12, 'square', 0.08)),
        use: () => tone(300, t, 0.25, 'sawtooth', 0.12, 900),
        hit: () => tone(400, t, 0.45, 'sawtooth', 0.18, 60),
        lap: () => [72, 79, 84].forEach((n, i) => tone(hz(n), t + i * 0.1, 0.2, 'triangle', 0.2)),
        finish: () => [72, 76, 79, 84, 79, 84].forEach((n, i) => tone(hz(n), t + i * 0.13, 0.3, 'triangle', 0.22)),
      };
      notes[name]?.();
    },
  };
}
