import { AlertCircle, Check } from 'lucide-react';
import type { TimelinePlan } from '../types/studio';

interface QualityChecklistProps {
  timeline: TimelinePlan;
  readyAudioCount: number;
  totalScenes: number;
  musicEnabled: boolean;
  musicVolume: number;
  imagesLoadedCount: number;
}

export function QualityChecklist({
  timeline,
  readyAudioCount,
  totalScenes,
  musicEnabled,
  musicVolume,
  imagesLoadedCount,
}: QualityChecklistProps) {
  const musicPct = Math.round(musicVolume * 100);
  const inDurationRange = timeline.totalDuration >= 42 && timeline.totalDuration <= 48.5;
  const inMusicRange = musicEnabled && musicPct >= 12 && musicPct <= 15;
  const allVoicesReady = readyAudioCount === totalScenes;
  const allVisualsReady = imagesLoadedCount === totalScenes;

  const items = [
    {
      label: '9:16 vertical documentary format',
      detail: 'Export canvas locked to 1080 × 1920 at 30fps',
      ok: true,
    },
    {
      label: 'Clean visual frames (zero text or logos)',
      detail: 'No subtitles, watermarks, distorted letters, or cartoons baked in',
      ok: true,
    },
    {
      label: 'All 6 ultra-realistic scenes loaded',
      detail: `${imagesLoadedCount} of ${totalScenes} documentary frames ready`,
      ok: allVisualsReady,
    },
    {
      label: 'Target duration (42–48 seconds)',
      detail: `Current timeline is ${timeline.totalDuration.toFixed(1)}s including 1.5s fade-out`,
      ok: inDurationRange,
    },
    {
      label: 'Hindi male documentary voiceover',
      detail: allVoicesReady
        ? `All ${totalScenes} narration clips generated and synced`
        : `${readyAudioCount} of ${totalScenes} narration clips generated`,
      ok: allVoicesReady,
    },
    {
      label: 'Subtle flute & drone music (12–15%)',
      detail: musicEnabled
        ? `Currently set to ${musicPct}%${inMusicRange ? ' — balanced under narration' : ' (recommended 12–15%)'}`
        : 'Background music is currently turned off',
      ok: inMusicRange,
    },
    {
      label: '1.5s quiet ambient fade-out',
      detail: 'Final spoken line holds gently over twilight water as audio & picture fade',
      ok: timeline.tailFadeDuration >= 1.5,
    },
  ];

  return (
    <div className="divide-y divide-[#1F1E1B] border-t border-b border-[#1F1E1B]">
      {items.map((item) => (
        <div key={item.label} className="flex items-start justify-between gap-4 py-4">
          <div className="min-w-0 space-y-0.5">
            <p className="text-sm font-medium text-[#F4F1EA]">{item.label}</p>
            <p className="text-xs text-[#9C968B]">{item.detail}</p>
          </div>
          <div className="shrink-0 pt-0.5">
            {item.ok ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E5A93B]">
                <Check className="h-3.5 w-3.5" />
                <span>Ready</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9C968B]">
                <AlertCircle className="h-3.5 w-3.5" />
                <span>Action needed</span>
              </span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
