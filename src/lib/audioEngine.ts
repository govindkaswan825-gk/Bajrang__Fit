import type { SceneAudioState, TimelinePlan } from '../types/studio';

/**
 * Generates a smooth synthetic hall/valley convolution reverb impulse response
 * so the ancient Bansuri flute sounds natural and documentary-grade.
 */
function createReverbImpulse(ctx: AudioContext, duration = 2.6, decay = 2.4): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * duration);
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, decay);
      // Warm softly filtered noise tail
      data[i] = (Math.random() * 2 - 1) * env * 0.55;
    }
  }
  return impulse;
}

/**
 * Creates a seamless looping pink-ish noise buffer used for gentle desert wind,
 * distant water ambience, and soft breath noise inside the Bansuri flute.
 */
function createWarmNoiseBuffer(ctx: AudioContext, duration = 4): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const output = buffer.getChannelData(0);

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.950 * b2 + white * 0.048;
    output[i] = (b0 + b1 + b2 + white * 0.015) * 0.8;
  }
  return buffer;
}

interface FluteNote {
  time: number; // seconds relative to score start
  freq: number; // Hz (Raag Bhupali / D major pentatonic)
  glideFrom?: number;
  duration: number;
  gain: number;
}

// Contemplative Raag Bhupali phrases (D4, E4, F#4, A4, B4, D5)
function buildBansuriPhrases(totalDuration: number): FluteNote[] {
  const D4 = 293.66;
  const E4 = 329.63;
  const Fs4 = 369.99;
  const A4 = 440.0;
  const B4 = 493.88;
  const D5 = 587.33;
  const A3 = 220.0;

  const pattern: FluteNote[] = [
    // Opening invocation over Mohenjo-daro
    { time: 0.9, freq: A3, duration: 2.3, gain: 0.24 },
    { time: 3.1, freq: D4, glideFrom: A3, duration: 2.4, gain: 0.28 },
    // Engineering & drainage stillness
    { time: 7.4, freq: E4, glideFrom: D4, duration: 1.9, gain: 0.24 },
    { time: 9.2, freq: Fs4, glideFrom: E4, duration: 2.5, gain: 0.26 },
    { time: 11.7, freq: D4, glideFrom: Fs4, duration: 1.9, gain: 0.21 },
    // Harappa evolution swell
    { time: 14.8, freq: A4, glideFrom: Fs4, duration: 2.4, gain: 0.30 },
    { time: 17.1, freq: B4, glideFrom: A4, duration: 1.8, gain: 0.26 },
    { time: 18.8, freq: D5, glideFrom: B4, duration: 2.6, gain: 0.29 },
    // Calm planned modern city
    { time: 23.0, freq: A4, glideFrom: D5, duration: 2.2, gain: 0.25 },
    { time: 25.1, freq: Fs4, glideFrom: A4, duration: 2.4, gain: 0.24 },
    { time: 27.5, freq: E4, glideFrom: Fs4, duration: 2.0, gain: 0.21 },
    // Lothal golden sunset harbor
    { time: 31.2, freq: Fs4, glideFrom: E4, duration: 2.0, gain: 0.25 },
    { time: 33.1, freq: A4, glideFrom: Fs4, duration: 2.4, gain: 0.28 },
    { time: 35.4, freq: B4, glideFrom: A4, duration: 2.1, gain: 0.26 },
    { time: 37.3, freq: A4, glideFrom: B4, duration: 1.9, gain: 0.22 },
    // Closing twilight reflection & lingering final note
    { time: 40.0, freq: Fs4, glideFrom: A4, duration: 2.1, gain: 0.25 },
    { time: 42.0, freq: E4, glideFrom: Fs4, duration: 1.8, gain: 0.22 },
    { time: 43.6, freq: D4, glideFrom: E4, duration: 3.1, gain: 0.26 },
  ];

  // Scale timing gently if actual voiceover timeline differs slightly from 46.5s
  const scale = Math.max(0.85, Math.min(1.25, totalDuration / 46.5));
  return pattern
    .map((n) => ({
      ...n,
      time: n.time * scale,
      duration: n.duration * Math.min(1.12, scale),
    }))
    .filter((n) => n.time < totalDuration - 0.8);
}

export interface ScheduledPlaybackHandle {
  stop: () => void;
  setMusicVolume: (vol: number) => void;
  setMuted: (muted: boolean) => void;
}

/**
 * Schedules the complete synchronized mix — Hindi voiceovers + Ancient Flute &
 * Cinematic Drone ambient score (or custom uploaded music) — into any AudioNode
 * destination (either `ctx.destination` for playback or a MediaStreamDestination for export).
 */
export function scheduleTimelineAudio(params: {
  ctx: AudioContext;
  destination: AudioNode;
  timeline: TimelinePlan;
  audioMap: Record<string, SceneAudioState>;
  customMusicBuffer: AudioBuffer | null;
  musicEnabled: boolean;
  musicVolume: number; // 0..0.4 (default 0.14 = 14%)
  muted: boolean;
  startOffset: number; // timeline seconds to start from
}): ScheduledPlaybackHandle {
  const {
    ctx,
    destination,
    timeline,
    audioMap,
    customMusicBuffer,
    musicEnabled,
    musicVolume,
    muted,
    startOffset,
  } = params;

  const now = ctx.currentTime + 0.03;
  const remaining = Math.max(0.1, timeline.totalDuration - startOffset);
  const fadeDuration = Math.min(timeline.tailFadeDuration, remaining);
  const endTime = now + remaining;
  const fadeStartTime = Math.max(now, endTime - fadeDuration);

  // Master output node
  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(muted ? 0 : 1, now);
  masterGain.connect(destination);

  // Voice bus (100% crisp clarity, gentle presence boost)
  const voiceGain = ctx.createGain();
  voiceGain.gain.setValueAtTime(1.0, now);
  const voicePresence = ctx.createBiquadFilter();
  voicePresence.type = 'peaking';
  voicePresence.frequency.setValueAtTime(2800, now);
  voicePresence.Q.setValueAtTime(1.2, now);
  voicePresence.gain.setValueAtTime(1.8, now);
  voiceGain.connect(voicePresence);
  voicePresence.connect(masterGain);

  // Music bus (strictly kept around 12–15% by default + smooth 1.5s fade-out)
  const musicBus = ctx.createGain();
  musicBus.gain.setValueAtTime(musicEnabled ? musicVolume : 0, now);
  const musicFade = ctx.createGain();
  musicFade.gain.setValueAtTime(0.0001, now);
  musicFade.gain.linearRampToValueAtTime(1.0, Math.min(now + 0.85, fadeStartTime));
  musicFade.gain.setValueAtTime(1.0, fadeStartTime);
  musicFade.gain.exponentialRampToValueAtTime(0.0001, endTime);
  musicBus.connect(musicFade);
  musicFade.connect(masterGain);

  const stoppableNodes: Array<{ stop: (when?: number) => void; disconnect: () => void }> = [];

  // 1. Schedule all Hindi TTS voiceover clips accurately
  for (const segment of timeline.segments) {
    const state = audioMap[segment.scene.id];
    if (!state || state.status !== 'ready' || !state.buffer) continue;

    const clipStart = segment.voiceStartTime;
    const clipEnd = clipStart + state.buffer.duration;

    if (clipEnd <= startOffset) continue;

    const src = ctx.createBufferSource();
    src.buffer = state.buffer;
    src.connect(voiceGain);

    if (startOffset > clipStart) {
      const offsetIntoClip = startOffset - clipStart;
      src.start(now, offsetIntoClip);
    } else {
      src.start(now + (clipStart - startOffset));
    }
    stoppableNodes.push(src);
  }

  // 2. Schedule Music (either user's custom track or synthesized Bansuri + cinematic drone)
  if (musicEnabled) {
    if (customMusicBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = customMusicBuffer;
      src.loop = true;
      src.connect(musicBus);
      const offset = startOffset % customMusicBuffer.duration;
      src.start(now, offset);
      src.stop(endTime + 0.05);
      stoppableNodes.push(src);
    } else {
      // Reverb bus for rich documentary spaciousness
      const reverb = ctx.createConvolver();
      reverb.buffer = createReverbImpulse(ctx, 2.7, 2.3);
      const reverbWet = ctx.createGain();
      reverbWet.gain.setValueAtTime(0.42, now);
      reverb.connect(reverbWet);
      reverbWet.connect(musicBus);

      // Low cinematic drone (D2 + A2 + warm subtle D3 octave)
      const droneFilter = ctx.createBiquadFilter();
      droneFilter.type = 'lowpass';
      droneFilter.frequency.setValueAtTime(210, now);
      droneFilter.Q.setValueAtTime(1.1, now);
      droneFilter.frequency.linearRampToValueAtTime(290, now + Math.min(remaining * 0.45, 18));
      droneFilter.frequency.linearRampToValueAtTime(175, endTime);

      const droneGain = ctx.createGain();
      droneGain.gain.setValueAtTime(0.55, now);
      droneFilter.connect(droneGain);
      droneGain.connect(musicBus);
      droneGain.connect(reverb);

      const droneFreqs: Array<{ freq: number; type: OscillatorType; gain: number }> = [
        { freq: 73.42, type: 'sine', gain: 0.48 }, // D2
        { freq: 73.55, type: 'triangle', gain: 0.14 }, // subtle warm shimmer
        { freq: 110.0, type: 'sine', gain: 0.25 }, // A2 fifth
        { freq: 146.83, type: 'sine', gain: 0.12 }, // D3 soft octave
      ];

      for (const spec of droneFreqs) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = spec.type;
        osc.frequency.setValueAtTime(spec.freq, now);
        g.gain.setValueAtTime(spec.gain, now);
        osc.connect(g);
        g.connect(droneFilter);
        osc.start(now);
        osc.stop(endTime + 0.08);
        stoppableNodes.push(osc);
      }

      // Subtle atmospheric wind/river texture bed
      const noiseBuf = createWarmNoiseBuffer(ctx, 4.5);
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.setValueAtTime(340, now);
      windFilter.Q.setValueAtTime(0.9, now);
      const windGain = ctx.createGain();
      windGain.gain.setValueAtTime(0.11, now);
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(musicBus);
      windSrc.start(now);
      windSrc.stop(endTime + 0.08);
      stoppableNodes.push(windSrc);

      // Gentle Bansuri flute notes in Raag Bhupali
      const fluteBus = ctx.createGain();
      fluteBus.gain.setValueAtTime(0.82, now);
      const fluteWarmFilter = ctx.createBiquadFilter();
      fluteWarmFilter.type = 'lowpass';
      fluteWarmFilter.frequency.setValueAtTime(1650, now);
      fluteBus.connect(fluteWarmFilter);
      fluteWarmFilter.connect(musicBus);
      fluteWarmFilter.connect(reverb);

      const notes = buildBansuriPhrases(timeline.totalDuration);
      for (const note of notes) {
        const noteEnd = note.time + note.duration;
        if (noteEnd <= startOffset + 0.05) continue;

        const playAt = Math.max(now, now + (note.time - startOffset));
        const dur = Math.max(0.25, noteEnd - Math.max(startOffset, note.time));

        // Flute harmonic core
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        if (note.glideFrom && note.time >= startOffset) {
          osc.frequency.setValueAtTime(note.glideFrom, playAt);
          osc.frequency.exponentialRampToValueAtTime(note.freq, playAt + 0.24);
        } else {
          osc.frequency.setValueAtTime(note.freq, playAt);
        }

        // Gentle organic vibrato
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.frequency.setValueAtTime(4.8, playAt);
        lfoGain.gain.setValueAtTime(0, playAt);
        lfoGain.gain.linearRampToValueAtTime(3.2, playAt + Math.min(0.45, dur * 0.4));
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);

        // Soft breath attack and lingering taper
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, playAt);
        env.gain.linearRampToValueAtTime(note.gain, playAt + Math.min(0.32, dur * 0.25));
        env.gain.setValueAtTime(note.gain * 0.88, playAt + Math.max(0.35, dur * 0.72));
        env.gain.exponentialRampToValueAtTime(0.0001, playAt + dur);

        // Subtle bamboo breathiness layer
        const breathSrc = ctx.createBufferSource();
        breathSrc.buffer = noiseBuf;
        breathSrc.loop = true;
        const breathFilter = ctx.createBiquadFilter();
        breathFilter.type = 'bandpass';
        breathFilter.frequency.setValueAtTime(note.freq * 2.1, playAt);
        breathFilter.Q.setValueAtTime(3.2, playAt);
        const breathEnv = ctx.createGain();
        breathEnv.gain.setValueAtTime(0.0001, playAt);
        breathEnv.gain.linearRampToValueAtTime(note.gain * 0.26, playAt + Math.min(0.25, dur * 0.2));
        breathEnv.gain.exponentialRampToValueAtTime(0.0001, playAt + dur);

        osc.connect(env);
        env.connect(fluteBus);
        breathSrc.connect(breathFilter);
        breathFilter.connect(breathEnv);
        breathEnv.connect(fluteBus);

        osc.start(playAt);
        osc.stop(playAt + dur + 0.05);
        lfo.start(playAt);
        lfo.stop(playAt + dur + 0.05);
        breathSrc.start(playAt);
        breathSrc.stop(playAt + dur + 0.05);

        stoppableNodes.push(osc, lfo, breathSrc);
      }
    }
  }

  let stopped = false;

  return {
    stop: () => {
      if (stopped) return;
      stopped = true;
      const t = ctx.currentTime;
      try {
        masterGain.gain.cancelScheduledValues(t);
        masterGain.gain.setTargetAtTime(0.0001, t, 0.03);
      } catch {
        // Ignore teardown errors if context closed
      }
      setTimeout(() => {
        for (const node of stoppableNodes) {
          try {
            node.stop();
          } catch {
            // Already stopped
          }
          try {
            node.disconnect();
          } catch {
            // Already disconnected
          }
        }
        try {
          masterGain.disconnect();
        } catch {
          // Ignore
        }
      }, 90);
    },
    setMusicVolume: (vol: number) => {
      const t = ctx.currentTime;
      try {
        musicBus.gain.cancelScheduledValues(t);
        musicBus.gain.setTargetAtTime(musicEnabled ? vol : 0, t, 0.08);
      } catch {
        // Ignore
      }
    },
    setMuted: (isMuted: boolean) => {
      const t = ctx.currentTime;
      try {
        masterGain.gain.cancelScheduledValues(t);
        masterGain.gain.setTargetAtTime(isMuted ? 0 : 1, t, 0.04);
      } catch {
        // Ignore
      }
    },
  };
}
