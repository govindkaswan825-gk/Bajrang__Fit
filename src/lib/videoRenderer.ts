import type { ComputedSceneSegment, TimelinePlan } from '../types/studio';

interface DustMote {
  x: number;
  y: number;
  r: number;
  speedX: number;
  speedY: number;
  alpha: number;
  phase: number;
}

const DUST_MOTES: DustMote[] = Array.from({ length: 42 }, (_, i) => {
  const seed = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  const frac = (n: number) => n - Math.floor(n);
  return {
    x: frac(seed),
    y: frac(Math.sin(i * 269.5 + 183.3) * 43758.5453),
    r: 1.2 + frac(Math.sin(i * 419.2 + 371.9) * 43758.5453) * 2.8,
    speedX: 0.012 + frac(Math.sin(i * 113.5 + 91.1) * 43758.5453) * 0.022,
    speedY: -0.006 - frac(Math.sin(i * 77.7 + 19.3) * 43758.5453) * 0.01,
    alpha: 0.14 + frac(Math.sin(i * 331.1 + 55.2) * 43758.5453) * 0.25,
    phase: frac(Math.sin(i * 17.3) * 43758.5453) * Math.PI * 2,
  };
});

let grainPatternCanvas: HTMLCanvasElement | null = null;

function getGrainCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (grainPatternCanvas) return grainPatternCanvas;

  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const gctx = c.getContext('2d');
  if (!gctx) return null;

  const img = gctx.createImageData(size, size);
  const data = img.data;
  for (let i = 0; i < data.length; i += 4) {
    const v = 128 + (Math.random() - 0.5) * 60;
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = 255;
  }
  gctx.putImageData(img, 0, 0);
  grainPatternCanvas = c;
  return c;
}

function easeInOutSine(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return -(Math.cos(Math.PI * clamped) - 1) / 2;
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  width: number,
  height: number,
  scale: number,
  panX: number,
  panY: number,
  alpha: number,
) {
  if (!img.complete || img.naturalWidth === 0 || alpha <= 0.001) return;

  const imgRatio = img.naturalWidth / img.naturalHeight;
  const canvasRatio = width / height;

  let baseW: number;
  let baseH: number;
  if (imgRatio > canvasRatio) {
    baseH = height;
    baseW = height * imgRatio;
  } else {
    baseW = width;
    baseH = width / imgRatio;
  }

  const drawW = baseW * scale;
  const drawH = baseH * scale;
  const maxOffsetX = Math.max(0, (drawW - width) / 2);
  const maxOffsetY = Math.max(0, (drawH - height) / 2);

  const cx = width / 2 + panX * maxOffsetX;
  const cy = height / 2 + panY * maxOffsetY;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.drawImage(img, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
  ctx.restore();
}

function drawSegmentFrame(
  ctx: CanvasRenderingContext2D,
  segment: ComputedSceneSegment,
  image: HTMLImageElement | undefined,
  localTime: number,
  width: number,
  height: number,
  alpha: number,
) {
  if (!image || alpha <= 0.001) return;

  const rawProgress = Math.max(0, Math.min(1, localTime / Math.max(0.001, segment.duration)));
  // Blend linear + sine easing so the camera always glides gently without halting at edges
  const eased = rawProgress * 0.55 + easeInOutSine(rawProgress) * 0.45;

  const cam = segment.scene.camera;
  const scale = cam.scaleStart + (cam.scaleEnd - cam.scaleStart) * eased;
  const panX = cam.panXStart + (cam.panXEnd - cam.panXStart) * eased;
  const panY = cam.panYStart + (cam.panYEnd - cam.panYStart) * eased;

  drawCoverImage(ctx, image, width, height, scale, panX, panY, alpha);
}

/**
 * Renders a single pure documentary 9:16 video frame at `timeSeconds`.
 * Strictly NO text, NO subtitles, NO distorted letters, NO logos, NO cartoons.
 */
export function renderCinemaFrame(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  timeSeconds: number;
  timeline: TimelinePlan;
  images: Record<string, HTMLImageElement>;
}) {
  const { ctx, width, height, timeSeconds, timeline, images } = params;
  const t = Math.max(0, Math.min(timeline.totalDuration, timeSeconds));

  ctx.save();
  ctx.fillStyle = '#080807';
  ctx.fillRect(0, 0, width, height);

  const segments = timeline.segments;
  if (segments.length === 0) {
    ctx.restore();
    return;
  }

  // Locate active segment
  let activeIdx = segments.length - 1;
  for (let i = 0; i < segments.length; i++) {
    if (t < segments[i].endTime) {
      activeIdx = i;
      break;
    }
  }

  const activeSeg = segments[activeIdx];
  const prevSeg = activeIdx > 0 ? segments[activeIdx - 1] : null;
  const localTime = Math.max(0, t - activeSeg.startTime);
  const transDur = activeSeg.scene.transitionDuration;

  let activeAlpha = 1;
  if (prevSeg && transDur > 0 && localTime < transDur) {
    const p = easeInOutSine(localTime / transDur);
    // Keep previous frame alive smoothly underneath the cross-dissolve
    drawSegmentFrame(
      ctx,
      prevSeg,
      images[prevSeg.scene.id],
      t - prevSeg.startTime,
      width,
      height,
      1,
    );
    activeAlpha = p;

    // Gentle warm golden exposure swell during Harappa's centuries-long evolution
    if (activeSeg.scene.atmosphere.kind === 'golden-bloom') {
      const bloom = Math.sin(p * Math.PI) * (activeSeg.scene.atmosphere.exposurePeak ?? 0.25);
      drawSegmentFrame(ctx, activeSeg, images[activeSeg.scene.id], localTime, width, height, activeAlpha);
      if (bloom > 0.005) {
        const grad = ctx.createRadialGradient(
          width * 0.5,
          height * 0.42,
          width * 0.05,
          width * 0.5,
          height * 0.45,
          height * 0.65,
        );
        grad.addColorStop(0, `rgba(255, 224, 158, ${bloom})`);
        grad.addColorStop(1, 'rgba(218, 158, 72, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }
    } else {
      drawSegmentFrame(ctx, activeSeg, images[activeSeg.scene.id], localTime, width, height, activeAlpha);
    }
  } else {
    drawSegmentFrame(ctx, activeSeg, images[activeSeg.scene.id], localTime, width, height, 1);
  }

  // Subtle realistic atmospheric dust motes on ancient golden-hour scenes (1 & 2)
  const kind = activeSeg.scene.atmosphere.kind;
  if (kind === 'dust' || kind === 'sunlight') {
    const dustStrength = kind === 'dust' ? 1.0 : 0.45;
    ctx.save();
    for (const m of DUST_MOTES) {
      const px = ((m.x + t * m.speedX) % 1) * width;
      const py = ((m.y + t * m.speedY + 10) % 1) * height;
      const twinkle = 0.6 + 0.4 * Math.sin(t * 1.4 + m.phase);
      const r = m.r * (width / 540);
      ctx.beginPath();
      ctx.fillStyle = `rgba(248, 220, 168, ${m.alpha * twinkle * dustStrength})`;
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Subtle warm light breathing over sunset harbor & twilight water (5 & 6)
  if (kind === 'water-sunset' || kind === 'twilight-river') {
    const shimmerAlpha = (0.04 + 0.025 * Math.sin(t * 1.1)) * (kind === 'water-sunset' ? 1 : 0.8);
    const waterGrad = ctx.createLinearGradient(0, height * 0.58, 0, height);
    waterGrad.addColorStop(0, 'rgba(245, 190, 102, 0)');
    waterGrad.addColorStop(0.55, `rgba(245, 188, 96, ${shimmerAlpha})`);
    waterGrad.addColorStop(1, 'rgba(12, 16, 26, 0.14)');
    ctx.fillStyle = waterGrad;
    ctx.fillRect(0, height * 0.58, width, height * 0.42);
  }

  // Subtle natural documentary vignette (gentle edges, clean center)
  const vig = activeSeg.scene.atmosphere.vignetteStrength;
  const vignetteGrad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.48,
    width * 0.34,
    width * 0.5,
    height * 0.5,
    height * 0.66,
  );
  vignetteGrad.addColorStop(0, 'rgba(0,0,0,0)');
  vignetteGrad.addColorStop(1, `rgba(6,5,4,${vig})`);
  ctx.fillStyle = vignetteGrad;
  ctx.fillRect(0, 0, width, height);

  // Very subtle cinema film grain so stills feel alive like 35mm documentary footage
  const grain = getGrainCanvas();
  if (grain) {
    ctx.save();
    ctx.globalAlpha = 0.032;
    const gx = Math.floor((t * 17) % 128);
    const gy = Math.floor((t * 29) % 128);
    const pattern = ctx.createPattern(grain, 'repeat');
    if (pattern) {
      ctx.translate(-gx, -gy);
      ctx.fillStyle = pattern;
      ctx.fillRect(gx, gy, width, height);
    }
    ctx.restore();
  }

  // Gentle opening fade-in (0.45s) so the video begins cleanly
  if (t < 0.45) {
    const fadeIn = 1 - easeInOutSine(t / 0.45);
    ctx.fillStyle = `rgba(6, 5, 4, ${fadeIn})`;
    ctx.fillRect(0, 0, width, height);
  }

  // Mandatory 1.5s quiet fade-out at the end so audio and picture conclude gracefully
  const remaining = timeline.totalDuration - t;
  if (remaining < timeline.tailFadeDuration) {
    const p = 1 - Math.max(0, remaining / timeline.tailFadeDuration);
    const fadeOut = easeInOutSine(p) * 0.96;
    ctx.fillStyle = `rgba(6, 5, 4, ${fadeOut})`;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.restore();
}
