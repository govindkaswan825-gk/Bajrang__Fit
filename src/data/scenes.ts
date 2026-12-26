import type {
  ComputedSceneSegment,
  SceneAudioState,
  SceneDefinition,
  TimelinePlan,
  VoiceOption,
} from '../types/studio';

export const TAIL_FADE_DURATION = 1.5; // Mandatory 1.5s quiet ambient fade-out after final spoken word
export const DEFAULT_MUSIC_VOLUME = 0.14; // 14% sits centered in the 12-15% target range
export const INTER_SCENE_BREATH = 0.35; // Slight dramatic pause between spoken sentences
export const VIDEO_WIDTH = 1080;
export const VIDEO_HEIGHT = 1920;
export const VIDEO_FPS = 30;

export const VOICE_OPTIONS: VoiceOption[] = [
  {
    id: 'Charon',
    label: 'Charon',
    tone: 'Deep, calm documentary baritone',
  },
  {
    id: 'Fenrir',
    label: 'Fenrir',
    tone: 'Warm, resonant storyteller',
  },
  {
    id: 'Puck',
    label: 'Puck',
    tone: 'Clear, crisp conversational voice',
  },
];

export const INITIAL_SCENES: SceneDefinition[] = [
  {
    id: 'scene-01',
    index: 1,
    title: 'Ancient Mohenjo-daro',
    eraLabel: 'c. 2500 BCE',
    imageUrl: '/src/assets/images/scene_01_mohenjo_daro_1798261270945.jpg',
    visualDescription:
      'Aerial drone shot of the ancient ruins of Mohenjo-daro at golden hour, dusty wind blowing over old brick walls.',
    narration:
      'क्या आप जानते हैं? आज से करीब चार हज़ार साल पहले, हड़प्पा और मोहनजोदड़ो के लोग बिना किसी आधुनिक मशीन के दुनिया के सबसे साफ़ और व्यवस्थित शहरों में रहते थे।',
    defaultDuration: 6.0,
    transitionDuration: 0,
    camera: {
      scaleStart: 1.04,
      scaleEnd: 1.15,
      panXStart: -0.06,
      panXEnd: 0.06,
      panYStart: -0.1,
      panYEnd: 0.08,
      label: 'Slow aerial push-in',
    },
    atmosphere: {
      kind: 'dust',
      vignetteStrength: 0.28,
    },
    narrationStyle:
      'Calm, intriguing male Hindi documentary narrator with a slight pause after "क्या आप जानते हैं?", warm baritone, clear pure Hindi diction.',
    windLevel: 0.55,
    waterLevel: 0.0,
  },
  {
    id: 'scene-02',
    index: 2,
    title: 'Engineered Drainage',
    eraLabel: 'Indus Infrastructure',
    imageUrl: '/src/assets/images/scene_02_indus_drainage_1798261271129.jpg',
    visualDescription:
      'Close-up realistic shot of ancient brick-lined covered drainage systems and straight wide streets of the Indus Valley Civilization, clean flowing water, warm sunlight.',
    narration:
      'उनके पास चौड़ी सड़कें थीं, पक्के घर थे, और ढकी हुई नालियों का ऐसा सिस्टम था, जैसा आज भी कई जगहों पर नहीं मिलता।',
    defaultDuration: 7.0,
    transitionDuration: 0.85,
    camera: {
      scaleStart: 1.05,
      scaleEnd: 1.16,
      panXStart: 0.08,
      panXEnd: -0.04,
      panYStart: 0.14,
      panYEnd: -0.08,
      label: 'Slow tracking rise',
    },
    atmosphere: {
      kind: 'sunlight',
      vignetteStrength: 0.24,
    },
    narrationStyle:
      'Calm, authoritative male Hindi documentary narrator, steady admiring tone, clear pronunciation, gentle pause before "जैसा आज भी".',
    windLevel: 0.25,
    waterLevel: 0.45,
  },
  {
    id: 'scene-03',
    index: 3,
    title: 'Harappa Evolved',
    eraLabel: 'Alternate Present',
    imageUrl: '/src/assets/images/scene_03_harappa_evolution_1798261273277.jpg',
    visualDescription:
      'Seamless cinematic transition from ancient ruins to a thriving, grand version of Harappa evolving through centuries into a majestic modern-ancient Indian metropolis with terracotta-toned towers, wide clean boulevards, canals, and lush greenery.',
    narration:
      'पर ज़रा सोचिए... अगर बाढ़ या मौसम के बदलाव से ये सभ्यता कभी ख़त्म न हुई होती, तो आज का भारत कैसा दिखता?',
    defaultDuration: 8.0,
    transitionDuration: 1.15,
    camera: {
      scaleStart: 1.14,
      scaleEnd: 1.03,
      panXStart: -0.05,
      panXEnd: 0.05,
      panYStart: 0.12,
      panYEnd: -0.06,
      label: 'Grand reveal pullback',
    },
    atmosphere: {
      kind: 'golden-bloom',
      exposurePeak: 0.28,
      vignetteStrength: 0.22,
    },
    narrationStyle:
      'Thoughtful, wondrous male Hindi documentary narrator, dramatic quiet pause after "पर ज़रा सोचिए...", building gentle intrigue into the question.',
    windLevel: 0.2,
    waterLevel: 0.35,
  },
  {
    id: 'scene-04',
    index: 4,
    title: 'Planned Modern Streets',
    eraLabel: 'Terracotta Metropolis',
    imageUrl: '/src/assets/images/scene_04_modern_indus_street_1798261273971.jpg',
    visualDescription:
      'Realistic street-level view of a breathtaking modern Indian city inspired by Indus Valley geometry—symmetric terracotta and sandstone skyscrapers, spotless pedestrian streets, solar-lit courtyards, and people walking calmly in contemporary Indian attire.',
    narration:
      'शायद भारत के शहर आज दुनिया के सबसे साफ़ और प्लान्ड शहर होते। न ट्रैफिक का शोर, न बारिश में सड़कों पर भरता पानी।',
    defaultDuration: 9.0,
    transitionDuration: 0.9,
    camera: {
      scaleStart: 1.03,
      scaleEnd: 1.14,
      panXStart: 0.04,
      panXEnd: -0.04,
      panYStart: 0.04,
      panYEnd: -0.06,
      label: 'Forward street glide',
    },
    atmosphere: {
      kind: 'clean-air',
      vignetteStrength: 0.18,
    },
    narrationStyle:
      'Warm, reflective male Hindi documentary narrator, composed relaxed cadence, subtle emphasis on "सबसे साफ़ और प्लान्ड".',
    windLevel: 0.1,
    waterLevel: 0.15,
  },
  {
    id: 'scene-05',
    index: 5,
    title: 'Lothal Maritime Hub',
    eraLabel: 'Gujarat Coast',
    imageUrl: '/src/assets/images/scene_05_lothal_port_1798261273315.jpg',
    visualDescription:
      'Realistic wide shot of an ancient-inspired harbor port in Gujarat (like Lothal evolved into the future) with sleek modern cargo ships, clean stone docks, and golden sunset reflecting on calm sea water.',
    narration:
      'और लोथल जैसे बंदरगाह, सदियों पहले से ही भारत को दुनिया का सबसे बड़ा व्यापारिक केंद्र बना चुके होते।',
    defaultDuration: 8.0,
    transitionDuration: 0.9,
    camera: {
      scaleStart: 1.08,
      scaleEnd: 1.15,
      panXStart: -0.14,
      panXEnd: 0.14,
      panYStart: 0.04,
      panYEnd: -0.02,
      label: 'Slow horizon pan',
    },
    atmosphere: {
      kind: 'water-sunset',
      vignetteStrength: 0.25,
    },
    narrationStyle:
      'Confident, monumental male Hindi documentary narrator, calm steady pacing with subtle pride on "सबसे बड़ा व्यापारिक केंद्र".',
    windLevel: 0.3,
    waterLevel: 0.65,
  },
  {
    id: 'scene-06',
    index: 6,
    title: 'Indus Twilight',
    eraLabel: 'Closing Reflection',
    imageUrl: '/src/assets/images/scene_06_twilight_finale_1798261275312.jpg',
    visualDescription:
      'Slow cinematic pullback of the glowing futuristic-ancient Indus Valley city at twilight with warm golden lights reflecting in a wide river. Hold for 1.5 seconds as audio fades out gently.',
    narration:
      'आपको क्या लगता है—आज हम और कितनी तरक्की कर चुके होते? अपनी राय नीचे कमेंट में ज़रूर बताइए।',
    defaultDuration: 7.0,
    transitionDuration: 1.0,
    camera: {
      scaleStart: 1.16,
      scaleEnd: 1.01,
      panXStart: 0.03,
      panXEnd: -0.03,
      panYStart: 0.06,
      panYEnd: -0.08,
      label: 'Slow twilight pullback',
    },
    atmosphere: {
      kind: 'twilight-river',
      vignetteStrength: 0.34,
    },
    narrationStyle:
      'Warm, inviting, contemplative male Hindi narrator, gentle lingering tone at the end leaving space for silence.',
    windLevel: 0.18,
    waterLevel: 0.55,
  },
];

/**
 * Computes exact start/end timings for every scene.
 * When real Hindi voiceover clips are generated, each scene gently expands/fits
 * its clip duration with a natural breathing pause while holding the final 1.5s fade tail.
 */
export function buildTimelinePlan(
  scenes: SceneDefinition[],
  audioMap: Record<string, SceneAudioState>,
): TimelinePlan {
  const segments: ComputedSceneSegment[] = [];
  let cursor = 0;

  for (let i = 0; i < scenes.length; i++) {
    const scene = scenes[i];
    const audio = audioMap[scene.id];
    const hasAudio = audio?.status === 'ready' && audio.duration > 0.2;
    const isFirst = i === 0;
    const isLast = i === scenes.length - 1;

    const leadIn = isFirst ? 0.25 : 0.3;
    const tailPad = isLast ? 0.2 : INTER_SCENE_BREATH;

    let duration: number;
    let voiceDuration = 0;

    if (hasAudio) {
      voiceDuration = audio.duration;
      // Fit cleanly to real spoken clip + natural breathing room
      duration = Math.max(4.5, leadIn + voiceDuration + tailPad);
    } else {
      duration = scene.defaultDuration;
      voiceDuration = Math.max(0, scene.defaultDuration - leadIn - tailPad);
    }

    segments.push({
      scene,
      startTime: cursor,
      endTime: cursor + duration,
      duration,
      voiceStartTime: cursor + leadIn,
      voiceDuration,
    });

    cursor += duration;
  }

  return {
    segments,
    contentEndTime: cursor,
    tailFadeDuration: TAIL_FADE_DURATION,
    totalDuration: cursor + TAIL_FADE_DURATION,
  };
}

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function formatShortTimestamp(seconds: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
