/** Draws the share picture on a canvas, in the browser. Nothing is uploaded. */
import { formatDuration } from '@/domain/raceReview';
import { bounds, fitRoute } from '@/domain/runCharts';
import { LOGO_NAME, LOGO_X } from '@/ui/logo';
import { F } from '@/ui/theme';

import type { Picture, ShareCard, ShareOutcome } from './shareCard';

const W = 1080;
const H = 1350;
const PAD = 80;
const FACE = { soft: F.regular, heavy: F.heavy, black: F.black };
const font = (face: keyof typeof FACE, size: number) => `${size}px ${FACE[face]}, sans-serif`;
const DIM = '#B4B2D6';

function trace(ctx: CanvasRenderingContext2D, line: [number, number][]) {
  ctx.beginPath();
  line.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
}

/** Shrinks text until it fits. */
function fitText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, face: keyof typeof FACE, size: number) {
  let px = size;
  ctx.font = font(face, px);
  while (ctx.measureText(text).width > max && px > 28) {
    px -= 4;
    ctx.font = font(face, px);
  }
  ctx.fillText(text, x, y);
}

function drawPace(ctx: CanvasRenderingContext2D, card: ShareCard, top: number, height: number) {
  const { lo, hi } = bounds(card.pace, 60);
  const left = PAD + 100;
  const width = W - PAD - left;
  const [a, b] = [card.pace[0].km, card.pace.at(-1)!.km];
  const line = card.pace.map((p): [number, number] => [left + ((p.km - a) / (b - a)) * width, top + ((p.value - lo) / (hi - lo)) * height]);
  const fill = ctx.createLinearGradient(0, top, 0, top + height);
  fill.addColorStop(0, card.color + '80');
  fill.addColorStop(1, card.color + '00');
  trace(ctx, [...line, [left + width, top + height], [left, top + height]]);
  ctx.fillStyle = fill;
  ctx.fill();
  trace(ctx, line);
  ctx.strokeStyle = card.color;
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.fillStyle = DIM;
  ctx.font = font('soft', 30);
  ctx.fillText(formatDuration(lo), PAD, top + 26);
  ctx.fillText(formatDuration(hi), PAD, top + height);
  ctx.fillText('Pace per km', left, top + height + 44);
  ctx.textAlign = 'right';
  ctx.fillText(`${b.toFixed(1)} km`, W - PAD, top + height + 44);
  ctx.textAlign = 'left';
}

function drawRoute(ctx: CanvasRenderingContext2D, lines: [number, number][][], top: number, height: number) {
  ctx.save();
  ctx.translate(PAD, top);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 10;
  for (const line of fitRoute(lines, W - 2 * PAD, height, 16)) {
    trace(ctx, line);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHeader(ctx: CanvasRenderingContext2D, card: ShareCard) {
  const night = ctx.createLinearGradient(0, 0, W, H);
  night.addColorStop(0, '#2B2850');
  night.addColorStop(1, '#141322');
  ctx.fillStyle = night;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = card.color;
  ctx.fillRect(0, 0, W, 18);

  ctx.save();
  ctx.translate(PAD + 38, 128);
  ctx.rotate(-0.14);
  ctx.fillStyle = '#FF6B2C';
  ctx.beginPath();
  ctx.roundRect(-38, -38, 76, 76, 22);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.translate(-16.75, 17);
  ctx.scale(0.048, 0.048);
  ctx.fill(new Path2D(LOGO_X));
  ctx.restore();

  ctx.save();
  ctx.translate(PAD + 98, 145);
  ctx.scale(0.048, 0.048);
  ctx.fillStyle = '#FFFFFF';
  LOGO_NAME.forEach(({ d, x }, i) => {
    ctx.translate(x - (LOGO_NAME[i - 1]?.x ?? 0), 0);
    ctx.fill(new Path2D(d));
  });
  ctx.restore();
  ctx.textAlign = 'right';
  ctx.fillStyle = DIM;
  ctx.font = font('soft', 34);
  ctx.fillText(card.date, W - PAD, 142);
  ctx.textAlign = 'left';
}

export async function drawCard(card: ShareCard): Promise<Picture | null> {
  await document.fonts.ready;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  drawHeader(ctx, card);

  const withRoute = !!card.route?.length;
  const withPace = card.pace.length > 1;
  const big = withRoute ? 180 : 260;
  const titleY = withRoute ? 270 : 360;
  const numberY = titleY + big * 0.95;
  ctx.fillStyle = card.color;
  fitText(ctx, card.title, PAD, titleY, W - 2 * PAD, 'heavy', 58);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = font('black', big);
  const width = ctx.measureText(card.distance).width;
  ctx.fillText(card.distance, PAD - 8, numberY);
  ctx.font = font('black', big * 0.32);
  ctx.fillText('km', PAD + width + 12, numberY);

  const statsY = numberY + (withRoute ? 100 : 140);
  const col = (W - 2 * PAD) / card.stats.length;
  card.stats.forEach((s, i) => {
    ctx.fillStyle = '#FFFFFF';
    fitText(ctx, s.value, PAD + i * col, statsY, col - 24, 'black', 64);
    ctx.fillStyle = DIM;
    ctx.font = font('soft', 30);
    ctx.fillText(s.label, PAD + i * col, statsY + 44);
  });

  const top = statsY + 110;
  const room = H - 130 - top;
  if (withRoute) drawRoute(ctx, card.route!, top - 20, withPace ? room * 0.6 : room);
  if (withPace) {
    const from = withRoute ? top + room * 0.66 : top + 20;
    drawPace(ctx, card, from, H - 130 - from);
  }

  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
  return blob && { blob, url: URL.createObjectURL(blob) };
}

/** Opens the phone's share menu, or saves the picture where there isn't one. */
export async function shareCard(card: ShareCard, picture: Picture | null): Promise<ShareOutcome> {
  if (!picture) return 'cancelled';
  const file = new File([picture.blob], `runnx-${card.distance}km.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: card.title });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
    }
  }
  const link = document.createElement('a');
  link.href = picture.url;
  link.download = file.name;
  link.click();
  return 'downloaded';
}
