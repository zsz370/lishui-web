// 生成淮源姐形象素材：从纯色背景的生成图抠出人物，去毛边，输出四分之三身像与头像。
// 用法：node scripts/build-persona.mjs [输入图] [输出目录]
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';

const INPUT = resolve(process.argv[2] || 'output/persona-new2.jpg');
const OUT_DIR = resolve(process.argv[3] || 'public/assets/personas/transparent');
const TOLERANCE = 30; // 与背景色的最大 RGB 距离
const KEEP_RATIO = 0.64; // 海报保留人物高度的比例（四分之三身）
const HEAD_RATIO = 0.26; // 头像取人物高度的比例

const { data, info } = await sharp(INPUT).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H, channels: C } = info;
const rgb = new Uint8Array(data);

function median(values) { const sorted = [...values].sort((a, b) => a - b); return sorted[sorted.length >> 1]; }
const samples = [[], [], []];
const sample = (x, y) => { const i = (y * W + x) * C; samples[0].push(rgb[i]); samples[1].push(rgb[i + 1]); samples[2].push(rgb[i + 2]); };
for (let x = 0; x < W; x += 4) { sample(x, 0); sample(x, H - 1); }
for (let y = 0; y < H; y += 4) { sample(0, y); sample(W - 1, y); }
const bg = samples.map(median);
console.log('背景色', bg.join(','));

const distance = new Float32Array(W * H);
for (let i = 0; i < W * H; i++) {
  const dr = rgb[i * C] - bg[0], dg = rgb[i * C + 1] - bg[1], db = rgb[i * C + 2] - bg[2];
  distance[i] = Math.hypot(dr, dg, db);
}

// 从四边向内填充背景
const isBackground = new Uint8Array(W * H);
const queue = new Int32Array(W * H);
let head = 0, tail = 0;
const push = (index) => { if (!isBackground[index] && distance[index] <= TOLERANCE) { isBackground[index] = 1; queue[tail++] = index; } };
for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
while (head < tail) {
  const index = queue[head++];
  const x = index % W, y = (index / W) | 0;
  if (x > 0) push(index - 1);
  if (x < W - 1) push(index + 1);
  if (y > 0) push(index - W);
  if (y < H - 1) push(index + W);
}
// 被人物围住的背景色区域（手指与裙摆之间）同样算背景
for (let i = 0; i < W * H; i++) if (distance[i] <= TOLERANCE) isBackground[i] = 1;

// 只保留最大的前景连通块
const label = new Int32Array(W * H);
let best = 0, bestSize = 0, current = 0;
for (let start = 0; start < W * H; start++) {
  if (isBackground[start] || label[start]) continue;
  current++;
  let size = 0;
  let h2 = 0, t2 = 0;
  queue[t2++] = start;
  label[start] = current;
  while (h2 < t2) {
    const index = queue[h2++];
    size++;
    const x = index % W, y = (index / W) | 0;
    for (const next of [x > 0 ? index - 1 : -1, x < W - 1 ? index + 1 : -1, y > 0 ? index - W : -1, y < H - 1 ? index + W : -1]) {
      if (next >= 0 && !isBackground[next] && !label[next]) { label[next] = current; queue[t2++] = next; }
    }
  }
  if (size > bestSize) { bestSize = size; best = current; }
}
let mask = new Uint8Array(W * H);
for (let i = 0; i < W * H; i++) mask[i] = label[i] === best ? 1 : 0;

function morph(source, radius, mode) {
  const out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let value = mode === 'dilate' ? 0 : 1;
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = x + dx, ny = y + dy;
          const pixel = nx < 0 || ny < 0 || nx >= W || ny >= H ? 0 : source[ny * W + nx];
          if (mode === 'dilate' ? pixel : !pixel) value = mode === 'dilate' ? 1 : 0;
        }
      }
      out[y * W + x] = value;
    }
  }
  return out;
}
mask = morph(morph(mask, 2, 'dilate'), 2, 'erode'); // 闭运算填掉针孔
mask = morph(mask, 1, 'erode'); // 腐蚀 1px 去掉最外圈背景色

// 边缘去色溢：边缘像素取邻近不透明像素的平均色
const alpha = new Uint8Array(W * H);
for (let i = 0; i < W * H; i++) alpha[i] = mask[i] ? 255 : 0;
const out = new Uint8Array(W * H * 4);
for (let i = 0; i < W * H; i++) { out[i * 4] = rgb[i * C]; out[i * 4 + 1] = rgb[i * C + 1]; out[i * 4 + 2] = rgb[i * C + 2]; out[i * 4 + 3] = alpha[i]; }
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const index = y * W + x;
    if (!mask[index]) continue;
    let edge = false;
    for (let dy = -2; dy <= 2 && !edge; dy++) for (let dx = -2; dx <= 2; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || !mask[ny * W + nx]) { edge = true; break; }
    }
    if (!edge) continue;
    let r = 0, g = 0, b = 0, count = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const n = ny * W + nx;
      if (mask[n] && !edgeNeighbour(mask, W, H, nx, ny)) { r += out[n * 4]; g += out[n * 4 + 1]; b += out[n * 4 + 2]; count++; }
    }
    if (count) { out[index * 4] = Math.round(r / count); out[index * 4 + 1] = Math.round(g / count); out[index * 4 + 2] = Math.round(b / count); }
    out[index * 4 + 3] = 205;
  }
}
function edgeNeighbour(source, w, h, x, y) {
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h || !source[ny * w + nx]) return true;
  }
  return false;
}

// 人物包围盒
let top = H, bottom = 0, left = W, right = 0;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (mask[y * W + x]) { if (y < top) top = y; if (y > bottom) bottom = y; if (x < left) left = x; if (x > right) right = x; }
const figureHeight = bottom - top + 1;
const figureWidth = right - left + 1;
console.log('人物包围盒', { left, top, right, bottom, figureWidth, figureHeight });

const full = sharp(out, { raw: { width: W, height: H, channels: 4 } });
await mkdir(OUT_DIR, { recursive: true });
const cropLeft = Math.max(0, left - 24);
const cropTop = Math.max(0, top - 24);
const cropWidth = Math.min(W - cropLeft, figureWidth + 48);
// 全身像：用于对话页与首页的人物区
await full.clone().extract({ left: cropLeft, top: cropTop, width: cropWidth, height: Math.min(H - cropTop, figureHeight + 24) }).resize({ height: 1200 }).webp({ quality: 92, alphaQuality: 100, effort: 5 }).toFile(resolve(OUT_DIR, '01_huaiyuanjie-poster.webp'));
// 四分之三身像：用于右下角向导
const dockHeight = Math.round(figureHeight * KEEP_RATIO);
await full.clone().extract({ left: cropLeft, top: cropTop, width: cropWidth, height: Math.min(H - cropTop, dockHeight + 24) }).resize({ height: 900 }).webp({ quality: 92, alphaQuality: 100, effort: 5 }).toFile(resolve(OUT_DIR, '01_huaiyuanjie-dock.webp'));

const headSize = Math.round(figureHeight * HEAD_RATIO);
const headCentre = Math.round((left + right) / 2);
const avatarLeft = Math.max(0, Math.min(W - headSize, headCentre - Math.round(headSize / 2)));
await full.clone().extract({ left: avatarLeft, top: Math.max(0, top - 8), width: headSize, height: headSize }).resize(256, 256).webp({ quality: 92, alphaQuality: 100, effort: 5 }).toFile(resolve(OUT_DIR, '01_huaiyuanjie-avatar.webp'));
for (const name of ['poster', 'dock', 'avatar']) {
  const meta = await sharp(resolve(OUT_DIR, `01_huaiyuanjie-${name}.webp`)).metadata();
  console.log(name, meta.width + 'x' + meta.height);
}
