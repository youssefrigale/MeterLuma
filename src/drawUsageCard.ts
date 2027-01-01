import { formatDay, quotaPercent, short } from './format';
import { m, nativeText } from './i18n';
import type { UsageCard } from './usageBudget';

const gold = '#efd85c';
const white = '#f6f8f8';
const grey = '#b9bbc4';
type Canvas = CanvasRenderingContext2D;
type Caption = { x?: number; y: number; size: number; color?: string; width: number; weight?: number; align?: CanvasTextAlign };

export function cardDescription(card: UsageCard) {
  return card.brand + ' · ' + (card.kind === 'limit'
    ? nativeText(card.window) + ' · ' + m.common.percentLeft(quotaPercent(card.left))
    : m.provider.history.chartOver(7, card.days.reduce((a, b) => a + b, 0)));
}

function text(ctx: Canvas, value: string, { x = 540, y, size, color = white, width, weight = 600, align = 'center' }: Caption) {
  ctx.font = weight + ' ' + size + 'px system-ui, sans-serif';
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(value, x, y, width);
}

function drawFrame(ctx: Canvas, mark: HTMLImageElement, brand: string) {
  ctx.fillStyle = '#070709';
  ctx.fillRect(0, 0, 1080, 1080);
  ctx.textBaseline = 'middle';
  ctx.direction = document.dir === 'rtl' ? 'rtl' : 'ltr';
  ctx.drawImage(mark, 68, 58, 88, 88);
  text(ctx, 'MeterLuma', { x: 180, y: 105, size: 51, width: 385, weight: 700, align: 'left' });
  text(ctx, brand, { x: 1004, y: 105, size: 48, color: gold, width: 370, align: 'right' });
  ctx.fillStyle = '#2b2b30';
  for (const y of [193, 923]) ctx.fillRect(76, y, 928, 3);
  text(ctx, 'meterluma.com', { y: 998, size: 41, color: grey, width: 890, weight: 500 });
}

const start = Math.PI * 132 / 180;
const sweep = Math.PI * 276 / 180;
function arc(ctx: Canvas, fraction: number, color: string) {
  ctx.beginPath();
  ctx.arc(540, 560, 287, start, start + sweep * fraction);
  ctx.lineWidth = 38;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function drawLimit(ctx: Canvas, card: Extract<UsageCard, { kind: 'limit' }>) {
  ctx.lineCap = 'round';
  arc(ctx, 1, '#313135');
  if (card.left > 0) arc(ctx, card.left / 100, gold);
  for (let i = 0; i <= 40; i++) {
    const angle = start + sweep * i / 40;
    ctx.beginPath();
    for (const r of [246, i % 5 ? 237 : 224]) ctx.lineTo(540 + Math.cos(angle) * r, 560 + Math.sin(angle) * r);
    ctx.lineWidth = 4;
    ctx.strokeStyle = i % 5 ? '#5d5d62' : grey;
    ctx.stroke();
  }
  text(ctx, m.provider.history.share(quotaPercent(card.left)), { y: 524, size: 140, width: 400, weight: 700 });
  text(ctx, m.settings.usageMode.left, { y: 636, size: 47, color: grey, width: 342, weight: 500 });
  const label = card.window === 'Weekly' ? m.provider.dial.weekly : nativeText(card.window);
  text(ctx, label, { y: 837, size: 54, width: 850 });
}

function drawTokens(ctx: Canvas, card: Extract<UsageCard, { kind: 'tokens' }>) {
  const total = card.days.reduce((a, b) => a + b, 0);
  text(ctx, m.common.lastDays(7), { y: 303, size: 44, color: grey, width: 890 });
  text(ctx, m.provider.history.tokens(short(total)), { y: 422, size: 108, width: 914, weight: 700 });
  const peak = Math.max(...card.days, 1);
  card.days.forEach((value, i) => {
    const height = Math.max(5, Math.round(value / peak * 248));
    ctx.fillStyle = value === 0 ? '#3b3b40' : value === peak ? gold : white;
    ctx.beginPath();
    ctx.roundRect(84 + i * 133, 769 - height, 114, height, 12);
    ctx.fill();
  });
  const dateStyle = { y: 837, size: 38, color: grey, width: 410, weight: 500 };
  text(ctx, formatDay(card.start), { ...dateStyle, x: 83, align: 'left' });
  text(ctx, formatDay(card.end), { ...dateStyle, x: 997, align: 'right' });
}

export async function renderUsageCard(card: UsageCard) {
  const mark = new Image();
  mark.src = '/mark.svg';
  await mark.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1080;
  const ctx = canvas.getContext('2d')!;
  drawFrame(ctx, mark, card.brand);
  if (card.kind === 'limit') drawLimit(ctx, card);
  else drawTokens(ctx, card);
  return canvas.toDataURL('image/png');
}
