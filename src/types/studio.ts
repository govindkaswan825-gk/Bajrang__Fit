export type VoiceId = 'Charon' | 'Fenrir' | 'Puck';

export interface VoiceOption {
  id: VoiceId;
  label: string;
  tone: string;
}

export interface CameraKeyframe {
  scaleStart: number;
  scaleEnd: number;
  panXStart: number; // normalized fraction of frame overflow (-1..1)
  panXEnd: number;
  panYStart: number;
  panYEnd: number;
  label: string;
}

export interface SceneAtmosphere {
  kind: 'dust' | 'sunlight' | 'golden-bloom' | 'clean-air' | 'water-sunset' | 'twilight-river';
  exposurePeak?: number;
  vignetteStrength: number;
}

export interface SceneDefinition {
  id: string;
  index: number;
  title: string;
  eraLabel: string;
  imageUrl: string;
  visualDescription: string;
  narration: string;
  defaultDuration: number; // seconds, excluding tail fade on final scene
  transitionDuration: number; // cross-dissolve duration into this scene
  camera: CameraKeyframe;
  atmosphere: SceneAtmosphere;
  narrationStyle: string;
  windLevel: number; // 0..1 ambient wind bed
  waterLevel: number; // 0..1 ambient river/harbor bed
}

export interface ComputedSceneSegment {
  scene: SceneDefinition;
  startTime: number;
  endTime: number;
  duration: number;
  voiceStartTime: number;
  voiceDuration: number;
}

export interface TimelinePlan {
  segments: ComputedSceneSegment[];
  contentEndTime: number;
  tailFadeDuration: number;
  totalDuration: number;
}

export type SceneAudioStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface SceneAudioState {
  status: SceneAudioStatus;
  buffer: AudioBuffer | null;
  blobUrl: string | null;
  duration: number;
  error: string | null;
  voiceUsed: VoiceId | null;
  textUsed: string | null;
}

export interface ExportProgress {
  phase: 'preparing' | 'recording' | 'finalizing' | 'done' | 'error';
  progress: number; // 0..100
  currentSceneIndex: number;
  elapsedSeconds: number;
  totalSeconds: number;
  message: string;
}

export interface ExportedVideoResult {
  blob: Blob;
  url: string;
  mimeType: string;
  extension: 'mp4' | 'webm';
  filename: string;
  duration: number;
  sizeBytes: number;
}
