import {
  Check,
  Copy,
  Download,
  Loader2,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExportModal } from './components/ExportModal';
import { QualityChecklist } from './components/QualityChecklist';
import { SceneCard } from './components/SceneCard';
import {
  buildTimelinePlan,
  DEFAULT_MUSIC_VOLUME,
  formatTimecode,
  INITIAL_SCENES,
  VIDEO_HEIGHT,
  VIDEO_WIDTH,
  VOICE_OPTIONS,
} from './data/scenes';
import { scheduleTimelineAudio, type ScheduledPlaybackHandle } from './lib/audioEngine';
import { exportShortVideo } from './lib/videoExporter';
import { renderCinemaFrame } from './lib/videoRenderer';
import type {
  ExportedVideoResult,
  ExportProgress,
  SceneAudioState,
  SceneDefinition,
  VoiceId,
} from './types/studio';

const EMPTY_AUDIO_STATE: SceneAudioState = {
  status: 'idle',
  buffer: null,
  blobUrl: null,
  duration: 0,
  error: null,
  voiceUsed: null,
  textUsed: null,
};

const YOUTUBE_METADATA_TITLE = 'अगर सिंधु घाटी सभ्यता ख़त्म न हुई होती तो? | Alag History';
const YOUTUBE_METADATA_DESC =
  'चार हज़ार साल पहले मोहनजोदड़ो, हड़प्पा और लोथल में दुनिया के सबसे साफ़ और व्यवस्थित शहर मौजूद थे। सोचिए—अगर ये सभ्यता आज तक ज़िंदा रहती, तो भारत कैसा दिखता? अपनी राय कमेंट में बताइए।\n\n#AlagHistory #IndusValley #AlternateHistory #MohenjoDaro #Harappa #IndianHistory';

export default function App() {
  const [scenes, setScenes] = useState<SceneDefinition[]>(INITIAL_SCENES);
  const [selectedVoice, setSelectedVoice] = useState<VoiceId>('Charon');
  const [audioMap, setAudioMap] = useState<Record<string, SceneAudioState>>({});
  const [images, setImages] = useState<Record<string, HTMLImageElement>>({});
  const [imagesLoadedCount, setImagesLoadedCount] = useState(0);

  // Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [muted, setMuted] = useState(false);
  const [previewingSceneId, setPreviewingSceneId] = useState<string | null>(null);

  // Background music state (default 14% inside 12-15% rule)
  const [musicEnabled, setMusicEnabled] = useState(true);
  const [musicVolume, setMusicVolume] = useState(DEFAULT_MUSIC_VOLUME);
  const [customMusicName, setCustomMusicName] = useState<string | null>(null);
  const [customMusicBuffer, setCustomMusicBuffer] = useState<AudioBuffer | null>(null);
  const [musicError, setMusicError] = useState<string | null>(null);

  // Generation batch status
  const [isGeneratingAll, setIsGeneratingAll] = useState(false);
  const [generationNote, setGenerationNote] = useState<string | null>(null);
  const [batchError, setBatchError] = useState<string | null>(null);

  // Copy feedback for YT title/description
  const [copiedKey, setCopiedKey] = useState<'title' | 'desc' | null>(null);

  // Export state
  const [exportOpen, setExportOpen] = useState(false);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [exportResult, setExportResult] = useState<ExportedVideoResult | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);

  // Audio/animation refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const playbackHandleRef = useRef<ScheduledPlaybackHandle | null>(null);
  const clipSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const rafRef = useRef<number>(0);
  const playStartWallRef = useRef<number>(0);
  const playStartOffsetRef = useRef<number>(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const timeline = useMemo(() => buildTimelinePlan(scenes, audioMap), [scenes, audioMap]);

  const readyAudioCount = useMemo(
    () => scenes.filter((s) => audioMap[s.id]?.status === 'ready').length,
    [scenes, audioMap],
  );

  const activeSegmentIndex = useMemo(() => {
    for (let i = 0; i < timeline.segments.length; i++) {
      if (currentTime < timeline.segments[i].endTime) return i;
    }
    return Math.max(0, timeline.segments.length - 1);
  }, [currentTime, timeline.segments]);

  const activeSegment = timeline.segments[activeSegmentIndex];

  // Ensure a shared AudioContext is initialized safely on user gesture or decode
  const getAudioContext = useCallback(() => {
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtxRef.current = new AudioCtx();
    }
    return audioCtxRef.current;
  }, []);

  // Preload all 6 ultra-realistic 9:16 documentary scene images upfront
  useEffect(() => {
    let cancelled = false;
    const loadedMap: Record<string, HTMLImageElement> = {};
    let loaded = 0;

    for (const scene of INITIAL_SCENES) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (cancelled) return;
        loadedMap[scene.id] = img;
        loaded += 1;
        setImages((prev) => ({ ...prev, [scene.id]: img }));
        setImagesLoadedCount(loaded);
      };
      img.onerror = () => {
        if (cancelled) return;
        loadedMap[scene.id] = img;
        setImages((prev) => ({ ...prev, [scene.id]: img }));
      };
      img.src = scene.imageUrl;
    }

    return () => {
      cancelled = true;
    };
  }, []);

  // Render preview canvas whenever paused frame or images/timeline change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    renderCinemaFrame({
      ctx,
      width: VIDEO_WIDTH,
      height: VIDEO_HEIGHT,
      timeSeconds: currentTime,
      timeline,
      images,
    });
  }, [currentTime, timeline, images]);

  // Stop any standalone clip preview
  const stopClipPreview = useCallback(() => {
    if (clipSourceRef.current) {
      try {
        clipSourceRef.current.stop();
        clipSourceRef.current.disconnect();
      } catch {
        // Ignore
      }
      clipSourceRef.current = null;
    }
    setPreviewingSceneId(null);
  }, []);

  // Stop full timeline playback cleanly
  const stopPlayback = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (playbackHandleRef.current) {
      playbackHandleRef.current.stop();
      playbackHandleRef.current = null;
    }
    setIsPlaying(false);
  }, []);

  // Start synchronized playback from a given timeline offset
  const startPlayback = useCallback(
    async (fromOffset?: number) => {
      stopClipPreview();
      stopPlayback();

      const startOffset =
        typeof fromOffset === 'number'
          ? Math.max(0, Math.min(timeline.totalDuration - 0.1, fromOffset))
          : currentTime >= timeline.totalDuration - 0.15
            ? 0
            : currentTime;

      const ctx = getAudioContext();
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }

      playStartOffsetRef.current = startOffset;
      playStartWallRef.current = performance.now();
      setCurrentTime(startOffset);
      setIsPlaying(true);

      playbackHandleRef.current = scheduleTimelineAudio({
        ctx,
        destination: ctx.destination,
        timeline,
        audioMap,
        customMusicBuffer,
        musicEnabled,
        musicVolume,
        muted,
        startOffset,
      });

      const tick = () => {
        const elapsed = (performance.now() - playStartWallRef.current) / 1000;
        const nextTime = Math.min(timeline.totalDuration, playStartOffsetRef.current + elapsed);
        setCurrentTime(nextTime);

        const canvas = canvasRef.current;
        const cctx = canvas?.getContext('2d');
        if (canvas && cctx) {
          renderCinemaFrame({
            ctx: cctx,
            width: VIDEO_WIDTH,
            height: VIDEO_HEIGHT,
            timeSeconds: nextTime,
            timeline,
            images,
          });
        }

        if (nextTime >= timeline.totalDuration) {
          stopPlayback();
          return;
        }
        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    },
    [
      audioMap,
      currentTime,
      customMusicBuffer,
      getAudioContext,
      images,
      musicEnabled,
      musicVolume,
      muted,
      stopClipPreview,
      stopPlayback,
      timeline,
    ],
  );

  // Clean up on unmount
  useEffect(() => {
    return () => {
      stopPlayback();
      stopClipPreview();
      exportAbortRef.current?.abort();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stopClipPreview, stopPlayback]);

  // Live update music volume and mute during playback without restarting
  useEffect(() => {
    playbackHandleRef.current?.setMusicVolume(musicEnabled ? musicVolume : 0);
  }, [musicEnabled, musicVolume]);

  useEffect(() => {
    playbackHandleRef.current?.setMuted(muted);
  }, [muted]);

  // Revoke previous exported blob URL when replaced
  useEffect(() => {
    return () => {
      if (exportResult?.url) {
        URL.revokeObjectURL(exportResult.url);
      }
    };
  }, [exportResult?.url]);

  const handleTogglePlay = () => {
    if (isPlaying) {
      stopPlayback();
    } else {
      startPlayback();
    }
  };

  const handleRestart = () => {
    startPlayback(0);
  };

  const handleScrub = (nextSeconds: number) => {
    const clamped = Math.max(0, Math.min(timeline.totalDuration, nextSeconds));
    if (isPlaying) {
      startPlayback(clamped);
    } else {
      setCurrentTime(clamped);
    }
  };

  const handleJumpToScene = (timeSeconds: number) => {
    if (isPlaying) {
      startPlayback(timeSeconds);
    } else {
      setCurrentTime(timeSeconds);
      document.getElementById('screening')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Generate Hindi TTS voiceover for a single scene via server /api/tts
  const generateSceneVoice = useCallback(
    async (scene: SceneDefinition, voice: VoiceId): Promise<boolean> => {
      setAudioMap((prev) => ({
        ...prev,
        [scene.id]: {
          ...(prev[scene.id] ?? EMPTY_AUDIO_STATE),
          status: 'loading',
          error: null,
        },
      }));

      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: scene.narration,
            voice,
            style: scene.narrationStyle,
            sceneId: scene.id,
          }),
        });

        if (!res.ok) {
          let errMsg = `Voice generation failed (HTTP ${res.status})`;
          try {
            const payload = await res.json();
            if (payload?.error) errMsg = payload.error;
          } catch {
            // Keep default HTTP message
          }
          throw new Error(errMsg);
        }

        const arrayBuffer = await res.arrayBuffer();
        const blob = new Blob([arrayBuffer], { type: 'audio/wav' });
        const blobUrl = URL.createObjectURL(blob);

        const ctx = getAudioContext();
        const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));

        setAudioMap((prev) => {
          const oldUrl = prev[scene.id]?.blobUrl;
          if (oldUrl) URL.revokeObjectURL(oldUrl);
          return {
            ...prev,
            [scene.id]: {
              status: 'ready',
              buffer: audioBuffer,
              blobUrl,
              duration: audioBuffer.duration,
              error: null,
              voiceUsed: voice,
              textUsed: scene.narration,
            },
          };
        });

        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to generate Hindi voiceover.';
        setAudioMap((prev) => ({
          ...prev,
          [scene.id]: {
            ...(prev[scene.id] ?? EMPTY_AUDIO_STATE),
            status: 'error',
            error: message,
          },
        }));
        return false;
      }
    },
    [getAudioContext],
  );

  const handleGenerateSingleScene = useCallback(
    async (sceneId: string) => {
      const target = scenes.find((s) => s.id === sceneId);
      if (!target) return;
      stopPlayback();
      setBatchError(null);
      await generateSceneVoice(target, selectedVoice);
    },
    [generateSceneVoice, scenes, selectedVoice, stopPlayback],
  );

  // Generate all 6 scenes sequentially (polite concurrency of 2) so there are no rate-limit bursts
  const handleGenerateAllVoices = useCallback(async () => {
    stopPlayback();
    stopClipPreview();
    setIsGeneratingAll(true);
    setBatchError(null);

    let failedCount = 0;
    let firstError: string | null = null;

    for (let i = 0; i < scenes.length; i += 2) {
      const batch = scenes.slice(i, i + 2);
      setGenerationNote(
        `Generating Hindi narration: scenes ${batch.map((s) => s.index).join(' & ')} of ${scenes.length}…`,
      );
      const results = await Promise.all(
        batch.map(async (scene) => {
          const ok = await generateSceneVoice(scene, selectedVoice);
          return { ok, sceneId: scene.id };
        }),
      );
      for (const r of results) {
        if (!r.ok) {
          failedCount += 1;
          if (!firstError) {
            firstError = `One or more narration clips could not be generated. Check scene status below or verify Settings > Secrets.`;
          }
        }
      }
    }

    setIsGeneratingAll(false);
    setGenerationNote(null);
    if (failedCount > 0 && firstError) {
      setBatchError(firstError);
    }
  }, [generateSceneVoice, scenes, selectedVoice, stopClipPreview, stopPlayback]);

  // Preview a single scene's generated Hindi clip
  const handlePreviewSceneAudio = useCallback(
    async (sceneId: string) => {
      if (previewingSceneId === sceneId) {
        stopClipPreview();
        return;
      }
      stopPlayback();
      stopClipPreview();

      const state = audioMap[sceneId];
      if (!state?.buffer) return;

      const ctx = getAudioContext();
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }

      const src = ctx.createBufferSource();
      src.buffer = state.buffer;
      src.connect(ctx.destination);
      src.onended = () => {
        if (clipSourceRef.current === src) {
          clipSourceRef.current = null;
          setPreviewingSceneId(null);
        }
      };
      clipSourceRef.current = src;
      setPreviewingSceneId(sceneId);
      src.start();
    },
    [audioMap, getAudioContext, previewingSceneId, stopClipPreview, stopPlayback],
  );

  // Update Hindi script inline
  const handleUpdateNarration = useCallback((sceneId: string, nextText: string) => {
    setScenes((prev) => prev.map((s) => (s.id === sceneId ? { ...s, narration: nextText } : s)));
  }, []);

  // Optional custom BGM upload
  const handleCustomMusicUpload = async (file: File | undefined) => {
    if (!file) return;
    setMusicError(null);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const ctx = getAudioContext();
      const decoded = await ctx.decodeAudioData(arrayBuffer);
      setCustomMusicBuffer(decoded);
      setCustomMusicName(file.name);
      setMusicEnabled(true);
    } catch {
      setMusicError('Could not decode this audio file. Please upload a valid MP3 or WAV track.');
    }
  };

  const handleResetToFluteScore = () => {
    setCustomMusicBuffer(null);
    setCustomMusicName(null);
    setMusicError(null);
    setMusicEnabled(true);
    setMusicVolume(DEFAULT_MUSIC_VOLUME);
  };

  // Start real 1080×1920 video export
  const startExport = useCallback(async () => {
    stopPlayback();
    stopClipPreview();

    setExportOpen(true);
    setExportError(null);
    setExportResult((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });

    const controller = new AbortController();
    exportAbortRef.current = controller;

    try {
      const result = await exportShortVideo({
        timeline,
        images,
        audioMap,
        customMusicBuffer,
        musicEnabled,
        musicVolume,
        onProgress: setExportProgress,
        signal: controller.signal,
      });
      setExportResult(result);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setExportOpen(false);
        setExportProgress(null);
        return;
      }
      setExportError(err instanceof Error ? err.message : 'Video export failed.');
      setExportProgress(null);
    } finally {
      exportAbortRef.current = null;
    }
  }, [
    audioMap,
    customMusicBuffer,
    images,
    musicEnabled,
    musicVolume,
    stopClipPreview,
    stopPlayback,
    timeline,
  ]);

  const handleCopy = async (kind: 'title' | 'desc', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(kind);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard may be restricted in some preview frames
    }
  };

  const musicPct = Math.round(musicVolume * 100);
  const progressRatio = timeline.totalDuration > 0 ? currentTime / timeline.totalDuration : 0;

  return (
    <div className="min-h-screen bg-[#080807] text-[#F4F1EA]">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[#1D1C19] bg-[#080807]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-8 px-5 sm:px-8">
          <a
            href="#screening"
            className="text-xl font-semibold tracking-tight text-[#F4F1EA] whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Alag History
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm text-[#9C968B]">
            <a
              href="#screening"
              className="hover:text-[#F4F1EA] transition-colors whitespace-nowrap shrink-0"
            >
              Screening
            </a>
            <a
              href="#scenes"
              className="hover:text-[#F4F1EA] transition-colors whitespace-nowrap shrink-0"
            >
              Scenes
            </a>
            <a
              href="#checklist"
              className="hover:text-[#F4F1EA] transition-colors whitespace-nowrap shrink-0"
            >
              Checklist
            </a>
          </nav>

          <button
            type="button"
            onClick={startExport}
            disabled={imagesLoadedCount < scenes.length}
            className="inline-flex items-center gap-2 rounded-lg bg-[#E5A93B] px-4 py-2 text-xs font-semibold text-[#080807] hover:bg-[#F0B851] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Video</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1280px] px-5 sm:px-8 py-8 sm:py-12 space-y-20">
        {/* Hero Screening Room Split */}
        <section
          id="screening"
          className="scroll-mt-24 grid grid-cols-1 lg:grid-cols-[minmax(320px,420px)_1fr] gap-10 lg:gap-16 items-start"
        >
          {/* Left Focal Anchor: 9:16 Vertical Documentary Player */}
          <div className="mx-auto w-full max-w-[400px] lg:max-w-none space-y-4">
            <div className="relative aspect-[9/16] w-full overflow-hidden rounded-2xl bg-[#11100E] border border-[#24231F] shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
              <canvas
                ref={canvasRef}
                width={VIDEO_WIDTH}
                height={VIDEO_HEIGHT}
                onClick={handleTogglePlay}
                className="h-full w-full block cursor-pointer"
                aria-label="9:16 vertical documentary preview canvas"
              />
            </div>

            {/* Minimal Transport Controls BELOW the frame so the picture stays 100% pure */}
            <div className="space-y-3 pt-1">
              {/* Clickable Scene-Segmented Timeline Scrubber */}
              <div className="space-y-1.5">
                <div
                  className="relative flex h-2 w-full items-center gap-[2px] cursor-pointer group"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const frac = (e.clientX - rect.left) / rect.width;
                    handleScrub(frac * timeline.totalDuration);
                  }}
                  role="slider"
                  tabIndex={0}
                  aria-label="Video timeline scrubber"
                  aria-valuemin={0}
                  aria-valuemax={Math.round(timeline.totalDuration)}
                  aria-valuenow={Math.round(currentTime)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight') handleScrub(currentTime + 2);
                    if (e.key === 'ArrowLeft') handleScrub(currentTime - 2);
                  }}
                >
                  {timeline.segments.map((seg) => {
                    const widthPct = (seg.duration / timeline.totalDuration) * 100;
                    const filledPct = Math.max(
                      0,
                      Math.min(100, ((currentTime - seg.startTime) / seg.duration) * 100),
                    );
                    return (
                      <div
                        key={seg.scene.id}
                        style={{ width: `${widthPct}%` }}
                        className="h-1.5 group-hover:h-2 transition-all overflow-hidden rounded-[2px] bg-[#24231F]"
                        title={`Scene ${seg.scene.index}: ${seg.scene.title}`}
                      >
                        <div className="h-full bg-[#E5A93B]" style={{ width: `${filledPct}%` }} />
                      </div>
                    );
                  })}
                  {/* 1.5s ambient fade-out tail indicator */}
                  <div
                    style={{ width: `${(timeline.tailFadeDuration / timeline.totalDuration) * 100}%` }}
                    className="h-1.5 group-hover:h-2 transition-all overflow-hidden rounded-[2px] bg-[#1D1C19]"
                    title="1.5s ambient fade-out"
                  >
                    <div
                      className="h-full bg-[#9C968B]"
                      style={{
                        width: `${Math.max(
                          0,
                          Math.min(
                            100,
                            ((currentTime - timeline.contentEndTime) / timeline.tailFadeDuration) * 100,
                          ),
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-[#9C968B] tabular-nums">
                  <span>
                    {currentTime >= timeline.contentEndTime
                      ? 'Ambient fade-out'
                      : `Scene ${activeSegment?.scene.index ?? 1} · ${activeSegment?.scene.title ?? ''}`}
                  </span>
                  <span className="font-mono">
                    {formatTimecode(currentTime)} / {formatTimecode(timeline.totalDuration)}
                  </span>
                </div>
              </div>

              {/* Transport Buttons */}
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#F4F1EA] px-4 text-xs font-semibold text-[#080807] hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="h-3.5 w-3.5" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" />
                        <span>Play Preview</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleRestart}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#262420] text-[#D6D0C5] hover:bg-[#161512] hover:text-[#F4F1EA] transition-colors cursor-pointer"
                    aria-label="Restart preview from beginning"
                    title="Restart"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#262420] px-3 text-xs font-medium text-[#D6D0C5] hover:bg-[#161512] hover:text-[#F4F1EA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                >
                  {muted ? <VolumeX className="h-4 w-4 text-[#9C968B]" /> : <Volume2 className="h-4 w-4" />}
                  <span>{muted ? 'Muted' : 'Sound On'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right Studio Control Panel */}
          <div className="space-y-8 lg:pt-2">
            {/* Editorial Header */}
            <div className="space-y-3 border-b border-[#1F1E1B] pb-7">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#9C968B] tabular-nums">
                <span>9:16 Vertical</span>
                <span aria-hidden="true">·</span>
                <span>1080 × 1920</span>
                <span aria-hidden="true">·</span>
                <span>{timeline.totalDuration.toFixed(1)}s</span>
                <span aria-hidden="true">·</span>
                <span>Hindi Documentary</span>
              </div>

              <h1
                className="text-3xl sm:text-[42px] leading-[1.12] tracking-tight text-[#F4F1EA]"
                style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
              >
                If the Indus Valley Never Ended
              </h1>

              <p className="max-w-xl text-sm leading-relaxed text-[#A39D92]">
                Six documentary-grade vertical scenes tracing Mohenjo-daro and ancient drainage into
                an evolved Harappan metropolis, Lothal maritime port, and twilight river pullback—free
                of on-screen text, subtitles, logos, or cartoons.
              </p>
            </div>

            {/* Voiceover Production Block */}
            <div className="space-y-4 border-b border-[#1F1E1B] pb-7">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="text-base font-semibold text-[#F4F1EA]">Hindi Voiceover</h2>
                <span className="text-xs text-[#9C968B] tabular-nums">
                  {readyAudioCount} of {scenes.length} clips ready
                </span>
              </div>

              {/* Voice Selector Segmented Control */}
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[#11100E] p-1 border border-[#1F1E1B]">
                {VOICE_OPTIONS.map((v) => {
                  const active = selectedVoice === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVoice(v.id)}
                      className={`flex-1 min-w-[92px] rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#22201C] text-[#F4F1EA]'
                          : 'text-[#8E887E] hover:text-[#D6D0C5]'
                      }`}
                      title={v.tone}
                    >
                      {v.label}
                    </button>
                  );
                })}
              </div>

              <p className="text-xs text-[#857F75]">
                {VOICE_OPTIONS.find((v) => v.id === selectedVoice)?.tone}. Natural Hindi narration
                with dramatic pauses automatically syncs each scene duration.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleGenerateAllVoices}
                  disabled={isGeneratingAll}
                  className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#E5A93B] px-5 text-xs font-semibold text-[#080807] hover:bg-[#F0B851] disabled:opacity-60 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isGeneratingAll ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Generating Narration…</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-4 w-4" />
                      <span>
                        {readyAudioCount === scenes.length
                          ? 'Regenerate All Voiceover'
                          : 'Generate Hindi Voiceover'}
                      </span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={startExport}
                  disabled={imagesLoadedCount < scenes.length}
                  className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#2F2D28] px-5 text-xs font-semibold text-[#F4F1EA] hover:bg-[#171613] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  <span>Export 9:16 Video</span>
                </button>
              </div>

              {generationNote && (
                <p className="text-xs text-[#E5A93B]">{generationNote}</p>
              )}

              {batchError && (
                <p className="text-xs text-[#E57373] leading-relaxed">{batchError}</p>
              )}
            </div>

            {/* Ambient Music Mix Block */}
            <div className="space-y-4 border-b border-[#1F1E1B] pb-7">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <Music2 className="h-4 w-4 text-[#E5A93B]" />
                  <h2 className="text-base font-semibold text-[#F4F1EA]">Background Music</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setMusicEnabled((v) => !v)}
                  className={`text-xs font-medium transition-colors cursor-pointer ${
                    musicEnabled ? 'text-[#E5A93B]' : 'text-[#857F75] hover:text-[#D6D0C5]'
                  }`}
                >
                  {musicEnabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-[#9C968B]">
                  <span>
                    {customMusicName ? customMusicName : 'Ancient flute & low cinematic drone'}
                  </span>
                  <span className="font-mono tabular-nums text-[#F4F1EA]">{musicPct}%</span>
                </div>

                <input
                  type="range"
                  min={0}
                  max={0.35}
                  step={0.01}
                  value={musicVolume}
                  disabled={!musicEnabled}
                  onChange={(e) => setMusicVolume(parseFloat(e.target.value))}
                  className="studio-slider w-full disabled:opacity-40"
                  aria-label="Background music volume"
                />

                <div className="flex items-center justify-between text-[11px] text-[#787268]">
                  <span>Recommended balance: 12–15%</span>
                  <span>1.5s ambient fade-out enabled</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => {
                    handleCustomMusicUpload(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C8C2B8] hover:text-[#F4F1EA] transition-colors cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Use custom MP3 / WAV</span>
                </button>

                {customMusicName && (
                  <button
                    type="button"
                    onClick={handleResetToFluteScore}
                    className="text-xs font-medium text-[#857F75] hover:text-[#E5A93B] transition-colors cursor-pointer"
                  >
                    Switch back to flute score
                  </button>
                )}
              </div>

              {musicError && <p className="text-xs text-[#E57373]">{musicError}</p>}
            </div>

            {/* Ready-to-Paste YouTube Shorts Title & Description */}
            <div className="space-y-3">
              <h2 className="text-base font-semibold text-[#F4F1EA]">YouTube Upload Copy</h2>
              <div className="space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <p
                    className="text-[#D6D0C5] leading-relaxed"
                    style={{ fontFamily: 'var(--font-hindi)' }}
                  >
                    {YOUTUBE_METADATA_TITLE}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleCopy('title', YOUTUBE_METADATA_TITLE)}
                    className="inline-flex items-center gap-1 text-[#9C968B] hover:text-[#E5A93B] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedKey === 'title' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#E5A93B]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Title</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-start justify-between gap-3 pt-1">
                  <p
                    className="text-[#8E887E] leading-relaxed line-clamp-2"
                    style={{ fontFamily: 'var(--font-hindi)' }}
                  >
                    {YOUTUBE_METADATA_DESC}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleCopy('desc', YOUTUBE_METADATA_DESC)}
                    className="inline-flex items-center gap-1 text-[#9C968B] hover:text-[#E5A93B] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedKey === 'desc' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#E5A93B]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Description</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Quiet Progress Bar Divider */}
        <div
          className="h-px w-full bg-[#1F1E1B] overflow-hidden"
          aria-hidden="true"
        >
          <div
            className="h-full bg-[#E5A93B]/60 transition-all duration-150"
            style={{ width: `${Math.min(100, progressRatio * 100)}%` }}
          />
        </div>

        {/* Scene-by-Scene Script & Camera Breakdown */}
        <section id="scenes" className="scroll-mt-24 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-4 pb-2 border-b border-[#1F1E1B]">
            <h2
              className="text-2xl tracking-tight text-[#F4F1EA]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Scene Sequence &amp; Script
            </h2>
            <p className="text-xs text-[#9C968B]">
              Edit any Hindi line below and regenerate just that clip to refine pacing
            </p>
          </div>

          <div>
            {timeline.segments.map((segment, idx) => (
              <SceneCard
                key={segment.scene.id}
                segment={segment}
                isActive={idx === activeSegmentIndex}
                isPlayingSceneAudio={previewingSceneId === segment.scene.id}
                audioState={audioMap[segment.scene.id]}
                onJumpToScene={handleJumpToScene}
                onGenerateSceneAudio={handleGenerateSingleScene}
                onPreviewSceneAudio={handlePreviewSceneAudio}
                onUpdateNarration={handleUpdateNarration}
              />
            ))}
          </div>
        </section>

        {/* Pre-Upload Quality Verification Checklist */}
        <section id="checklist" className="scroll-mt-24 grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-8 lg:gap-16 pb-12">
          <div className="space-y-2">
            <h2
              className="text-2xl tracking-tight text-[#F4F1EA]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Quality Checklist
            </h2>
            <p className="text-sm leading-relaxed text-[#9C968B]">
              Every export automatically applies smooth Ken Burns camera motion, cross-dissolves,
              subtle film grain, and a clean 1.5s ambient fade-out without text overlays.
            </p>
          </div>

          <QualityChecklist
            timeline={timeline}
            readyAudioCount={readyAudioCount}
            totalScenes={scenes.length}
            musicEnabled={musicEnabled}
            musicVolume={musicVolume}
            imagesLoadedCount={imagesLoadedCount}
          />
        </section>
      </main>

      <footer className="border-t border-[#1D1C19] py-8">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-5 sm:px-8 text-xs text-[#787268]">
          <span>Alag History Studio</span>
          <span>9:16 vertical documentary workspace · Hindi narration &amp; ambient score</span>
        </div>
      </footer>

      <ExportModal
        isOpen={exportOpen}
        progress={exportProgress}
        result={exportResult}
        error={exportError}
        onClose={() => {
          setExportOpen(false);
          setExportProgress(null);
        }}
        onCancel={() => {
          exportAbortRef.current?.abort();
        }}
        onRetry={startExport}
      />
    </div>
  );
}
