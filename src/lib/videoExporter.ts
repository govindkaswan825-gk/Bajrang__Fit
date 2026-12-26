import { VIDEO_FPS, VIDEO_HEIGHT, VIDEO_WIDTH } from '../data/scenes';
import type {
  ExportedVideoResult,
  ExportProgress,
  SceneAudioState,
  TimelinePlan,
} from '../types/studio';
import { scheduleTimelineAudio } from './audioEngine';
import { renderCinemaFrame } from './videoRenderer';

function pickSupportedRecorderMime(): { mimeType: string; extension: 'mp4' | 'webm' } {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: 'video/webm', extension: 'webm' };
  }

  const candidates: Array<{ mimeType: string; extension: 'mp4' | 'webm' }> = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4' },
    { mimeType: 'video/mp4;codecs=h264,aac', extension: 'mp4' },
    { mimeType: 'video/mp4', extension: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm' },
    { mimeType: 'video/webm', extension: 'webm' },
  ];

  for (const candidate of candidates) {
    if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
      return candidate;
    }
  }
  return { mimeType: '', extension: 'webm' };
}

export async function exportShortVideo(params: {
  timeline: TimelinePlan;
  images: Record<string, HTMLImageElement>;
  audioMap: Record<string, SceneAudioState>;
  customMusicBuffer: AudioBuffer | null;
  musicEnabled: boolean;
  musicVolume: number;
  onProgress: (progress: ExportProgress) => void;
  signal: AbortSignal;
}): Promise<ExportedVideoResult> {
  const {
    timeline,
    images,
    audioMap,
    customMusicBuffer,
    musicEnabled,
    musicVolume,
    onProgress,
    signal,
  } = params;

  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video export is not supported in this browser. Please use Chrome, Edge, or Firefox.');
  }

  onProgress({
    phase: 'preparing',
    progress: 2,
    currentSceneIndex: 1,
    elapsedSeconds: 0,
    totalSeconds: timeline.totalDuration,
    message: 'Preparing 1080×1920 vertical cinema stream…',
  });

  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = VIDEO_WIDTH;
  exportCanvas.height = VIDEO_HEIGHT;
  const ctx = exportCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to initialize canvas graphics context for export.');
  }

  // Render initial frame before starting capture
  renderCinemaFrame({
    ctx,
    width: VIDEO_WIDTH,
    height: VIDEO_HEIGHT,
    timeSeconds: 0,
    timeline,
    images,
  });

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume();
  }

  const audioDestination = audioCtx.createMediaStreamDestination();
  const canvasStream = exportCanvas.captureStream(VIDEO_FPS);

  // Merge video track + mixed audio track into one export MediaStream
  const combinedStream = new MediaStream();
  for (const track of canvasStream.getVideoTracks()) {
    combinedStream.addTrack(track);
  }
  for (const track of audioDestination.stream.getAudioTracks()) {
    combinedStream.addTrack(track);
  }

  const { mimeType, extension } = pickSupportedRecorderMime();
  const recorderOptions: MediaRecorderOptions = {
    videoBitsPerSecond: 8_500_000,
    audioBitsPerSecond: 192_000,
  };
  if (mimeType) recorderOptions.mimeType = mimeType;

  const recorder = new MediaRecorder(combinedStream, recorderOptions);
  const chunks: Blob[] = [];

  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) {
      chunks.push(event.data);
    }
  };

  return new Promise<ExportedVideoResult>((resolve, reject) => {
    let rafId = 0;
    let finished = false;
    let audioHandle: ReturnType<typeof scheduleTimelineAudio> | null = null;

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      audioHandle?.stop();
      for (const track of canvasStream.getTracks()) track.stop();
      for (const track of audioDestination.stream.getTracks()) track.stop();
      if (audioCtx.state !== 'closed') {
        audioCtx.close().catch(() => {});
      }
    };

    const onAbort = () => {
      if (finished) return;
      finished = true;
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // Ignore
        }
      }
      cleanup();
      reject(new DOMException('Export cancelled by user.', 'AbortError'));
    };

    signal.addEventListener('abort', onAbort, { once: true });

    recorder.onerror = () => {
      if (finished) return;
      finished = true;
      signal.removeEventListener('abort', onAbort);
      cleanup();
      reject(new Error('MediaRecorder encountered an error while encoding the video.'));
    };

    recorder.onstop = () => {
      if (finished) return;
      finished = true;
      signal.removeEventListener('abort', onAbort);
      cleanup();

      onProgress({
        phase: 'finalizing',
        progress: 99,
        currentSceneIndex: timeline.segments.length,
        elapsedSeconds: timeline.totalDuration,
        totalSeconds: timeline.totalDuration,
        message: 'Packaging final video file…',
      });

      const finalMime = recorder.mimeType || mimeType || `video/${extension}`;
      const blob = new Blob(chunks, { type: finalMime });
      const url = URL.createObjectURL(blob);
      const filename = `alag-history-indus-valley-short.${extension}`;

      onProgress({
        phase: 'done',
        progress: 100,
        currentSceneIndex: timeline.segments.length,
        elapsedSeconds: timeline.totalDuration,
        totalSeconds: timeline.totalDuration,
        message: 'Your 9:16 YouTube Short is ready to download.',
      });

      resolve({
        blob,
        url,
        mimeType: finalMime,
        extension,
        filename,
        duration: timeline.totalDuration,
        sizeBytes: blob.size,
      });
    };

    recorder.start(250);

    // Schedule synchronized audio mix right as recording begins
    audioHandle = scheduleTimelineAudio({
      ctx: audioCtx,
      destination: audioDestination,
      timeline,
      audioMap,
      customMusicBuffer,
      musicEnabled,
      musicVolume,
      muted: false,
      startOffset: 0,
    });

    const startWallTime = performance.now();

    const tick = () => {
      if (finished) return;
      const elapsed = (performance.now() - startWallTime) / 1000;
      const clampedTime = Math.min(timeline.totalDuration, elapsed);

      renderCinemaFrame({
        ctx,
        width: VIDEO_WIDTH,
        height: VIDEO_HEIGHT,
        timeSeconds: clampedTime,
        timeline,
        images,
      });

      let currentSceneIndex = timeline.segments.length;
      for (const seg of timeline.segments) {
        if (clampedTime < seg.endTime) {
          currentSceneIndex = seg.scene.index;
          break;
        }
      }

      const pct = Math.min(98, Math.round((clampedTime / timeline.totalDuration) * 98));
      const inTail = clampedTime >= timeline.contentEndTime;

      onProgress({
        phase: 'recording',
        progress: pct,
        currentSceneIndex,
        elapsedSeconds: clampedTime,
        totalSeconds: timeline.totalDuration,
        message: inTail
          ? 'Recording final 1.5s ambient fade-out…'
          : `Recording Scene ${currentSceneIndex} of ${timeline.segments.length}…`,
      });

      if (elapsed >= timeline.totalDuration + 0.08) {
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  });
}
