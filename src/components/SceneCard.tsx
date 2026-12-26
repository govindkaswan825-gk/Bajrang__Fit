import { Loader2, Pause, Play, RefreshCw, Volume2, VolumeX } from 'lucide-react';
import { useState } from 'react';
import { formatShortTimestamp } from '../data/scenes';
import type { ComputedSceneSegment, SceneAudioState } from '../types/studio';

interface SceneCardProps {
  segment: ComputedSceneSegment;
  isActive: boolean;
  isPlayingSceneAudio: boolean;
  audioState: SceneAudioState | undefined;
  onJumpToScene: (timeSeconds: number) => void;
  onGenerateSceneAudio: (sceneId: string) => void;
  onPreviewSceneAudio: (sceneId: string) => void;
  onUpdateNarration: (sceneId: string, nextText: string) => void;
}

export function SceneCard({
  segment,
  isActive,
  isPlayingSceneAudio,
  audioState,
  onJumpToScene,
  onGenerateSceneAudio,
  onPreviewSceneAudio,
  onUpdateNarration,
}: SceneCardProps) {
  const { scene, startTime, endTime, duration } = segment;
  const [imgFailed, setImgFailed] = useState(false);

  const isLoading = audioState?.status === 'loading';
  const isReady = audioState?.status === 'ready';
  const isError = audioState?.status === 'error';
  const isOutdated = isReady && audioState.textUsed !== null && audioState.textUsed !== scene.narration;

  return (
    <article
      className={`group grid grid-cols-[76px_1fr] sm:grid-cols-[92px_1fr] gap-5 py-6 border-b border-[#1F1E1B] transition-colors ${
        isActive ? 'bg-[#12110E]/70 -mx-4 px-4 rounded-xl border-b-transparent' : ''
      }`}
    >
      {/* 9:16 Scene Thumbnail */}
      <button
        type="button"
        onClick={() => onJumpToScene(startTime)}
        className="relative aspect-[9/16] w-full overflow-hidden rounded-lg bg-[#151412] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A93B] shrink-0"
        aria-label={`Jump to scene ${scene.index}: ${scene.title}`}
      >
        {!imgFailed ? (
          <img
            src={scene.imageUrl}
            alt={scene.title}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-[#2A241C] to-[#12110E] p-2 text-center text-[11px] text-[#9C968B]">
            Scene {scene.index}
          </div>
        )}
        <div
          className={`absolute inset-0 bg-black/20 transition-opacity duration-200 ${
            isActive ? 'opacity-0' : 'opacity-0 group-hover:opacity-100'
          }`}
        />
      </button>

      {/* Scene Content */}
      <div className="min-w-0 flex flex-col justify-between gap-3">
        <div className="space-y-1.5">
          {/* Unboxed editorial metadata line */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9C968B]">
            <div className="flex items-center gap-2 tabular-nums">
              <span className={isActive ? 'text-[#E5A93B] font-medium' : 'text-[#C8C2B8] font-medium'}>
                {String(scene.index).padStart(2, '0')}. {scene.title}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {formatShortTimestamp(startTime)} – {formatShortTimestamp(endTime)}
              </span>
              <span aria-hidden="true">·</span>
              <span>{duration.toFixed(1)}s</span>
            </div>
            <span className="text-[#857F75]">{scene.camera.label}</span>
          </div>

          <p className="text-xs leading-relaxed text-[#8E887E]">{scene.visualDescription}</p>

          {/* Editable Hindi narration */}
          <div className="pt-1">
            <label htmlFor={`narration-${scene.id}`} className="sr-only">
              Hindi voiceover script for scene {scene.index}
            </label>
            <textarea
              id={`narration-${scene.id}`}
              value={scene.narration}
              onChange={(e) => onUpdateNarration(scene.id, e.target.value)}
              rows={2}
              dir="ltr"
              className="w-full resize-y bg-transparent text-[15px] leading-relaxed text-[#F4F1EA] placeholder:text-[#6E6961] border border-transparent hover:border-[#2A2823] focus:border-[#E5A93B]/60 focus:bg-[#100F0D] focus:outline-none rounded-lg px-2 py-1.5 -mx-2 transition-colors"
              style={{ fontFamily: 'var(--font-hindi)' }}
            />
          </div>
        </div>

        {/* Footer controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onPreviewSceneAudio(scene.id)}
              disabled={!isReady}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D6D0C5] hover:text-[#F4F1EA] disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              {isPlayingSceneAudio ? (
                <>
                  <Pause className="h-3.5 w-3.5 text-[#E5A93B]" />
                  <span>Stop Clip</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  <span>Play Voice</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onGenerateSceneAudio(scene.id)}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9C968B] hover:text-[#E5A93B] disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E5A93B]" />
                  <span>Generating…</span>
                </>
              ) : (
                <>
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{isReady ? (isOutdated ? 'Update Audio' : 'Regenerate') : 'Generate Audio'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onJumpToScene(startTime)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#857F75] hover:text-[#F4F1EA] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <span>Preview Frame</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 text-xs tabular-nums">
            {isError && (
              <span className="inline-flex items-center gap-1 text-[#E57373]">
                <VolumeX className="h-3.5 w-3.5 shrink-0" />
                <span className="max-w-[220px] truncate" title={audioState?.error ?? 'Generation failed'}>
                  {audioState?.error ?? 'Failed'}
                </span>
              </span>
            )}
            {isReady && !isError && (
              <span className="inline-flex items-center gap-1 text-[#B7B0A4]">
                <Volume2 className="h-3.5 w-3.5 text-[#E5A93B]" />
                <span>
                  {audioState.duration.toFixed(1)}s{isOutdated ? ' · text edited' : ''}
                </span>
              </span>
            )}
            {!isReady && !isLoading && !isError && (
              <span className="text-[#6E6961]">Audio not generated</span>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
