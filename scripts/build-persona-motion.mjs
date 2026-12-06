// 把抽帧序列抠像、按人物包围盒归一化并合成透明动图（animated WebP）。
// 用法：node scripts/build-persona-motion.mjs <帧目录> <输出目录> --name=01_huaiyuanjie-idle
//       [--height=720] [--ratio=0.38] [--quality=78] [--max-bytes=600000] [--preview=预览.png]
// 说明：不同片段的取景大小可能不同，统一按「人物并集包围盒」缩放并底部对齐，保证两段动图切换时不跳。
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { mattePersona } from './lib/persona-matte.mjs';

const args = process.argv.slice(2);
const positional = args.filter(arg => !arg.startsWith('--'));
const option = (key, fallback) => { const hit = args.find(arg => arg.startsWith(`--${key}=`)); return hit ? hit.split('=')[1] : fallback; };
const [framesDir, outDir] = positional;
if (!framesDir || !outDir) { console.error('用法：node scripts/build-persona-motion.mjs <帧目录> <输出目录> --name=名称 [--height=720] [--ratio=0.38] [--quality=78] [--max-bytes=600000]'); process.exit(1); }
const name = option('name', '01_huaiyuanjie-motion');
const outHeight = Number(option('height', 720));
const ratio = Number(option('ratio', 0.38));
const maxBytes = Number(option('max-bytes', 600000));
const preview = option('preview', '');
const margin = 0.02; // 画布上下留白比例

const meta = JSON.parse(await readFile(resolve(framesDir, 'frames.json'), 'utf8'));
const total = meta.frames + meta.lead;

// 1) 逐帧独立取背景色并抠像
const matted = [];
for (let index = 0; index < total; index++) {
  const file = resolve(framesDir, `frame-${String(index).padStart(3, '0')}.png`);
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { rgba, bbox, bg } = mattePersona(data, info.width, info.height, info.channels);
  matted.push({ rgba, width: info.width, height: info.height, bbox, bg });
}

// 2) 全序列统一裁切框：人物并集包围盒
const union = matted.reduce((acc, frame) => ({
  left: Math.min(acc.left, frame.bbox.left), top: Math.min(acc.top, frame.bbox.top),
  right: Math.max(acc.right, frame.bbox.right), bottom: Math.max(acc.bottom, frame.bbox.bottom),
}), { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
const figureWidth = union.right - union.left + 1, figureHeight = union.bottom - union.top + 1;

// 3) 归一化到固定画布：人物等高、底部对齐、水平居中
const outWidth = Math.round(outHeight * ratio);
const targetHeight = Math.round(outHeight * (1 - margin * 2));
const targetWidth = Math.round(figureWidth * (targetHeight / figureHeight));
if (targetWidth > outWidth) { console.error(`人物过宽：${targetWidth}px > 画布 ${outWidth}px，请调大 --ratio 或 --height`); process.exit(1); }
const offsetLeft = Math.round((outWidth - targetWidth) / 2);
const offsetTop = outHeight - Math.round(outHeight * margin) - targetHeight;

function crop(frame) {
  const out = Buffer.alloc(figureWidth * figureHeight * 4);
  for (let y = 0; y < figureHeight; y++) {
    const from = ((union.top + y) * frame.width + union.left) * 4;
    out.set(frame.rgba.subarray(from, from + figureWidth * 4), y * figureWidth * 4);
  }
  return out;
}

const canvases = [];
for (const frame of matted) {
  const resized = await sharp(crop(frame), { raw: { width: figureWidth, height: figureHeight, channels: 4 } })
    .resize({ width: targetWidth, height: targetHeight, fit: 'fill' }).raw().toBuffer();
  const canvas = await sharp({ create: { width: outWidth, height: outHeight, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: resized, raw: { width: targetWidth, height: targetHeight, channels: 4 }, left: offsetLeft, top: offsetTop }])
    .raw().toBuffer();
  canvases.push(canvas);
}

// 4) 循环首尾交叉淡化：末 lead 帧向前导帧过渡，使最后一帧到第一帧是自然的一步
const loop = [];
for (let j = 0; j < meta.frames; j++) {
  const current = canvases[j + meta.lead];
  if (j < meta.frames - meta.lead) { loop.push(current); continue; }
  const weight = (j - (meta.frames - meta.lead) + 1) / (meta.lead + 1);
  const previous = canvases[j + meta.lead - meta.frames];
  const blended = Buffer.alloc(current.length);
  for (let i = 0; i < current.length; i++) blended[i] = Math.round(current[i] * (1 - weight) + previous[i] * weight);
  loop.push(blended);
}

// 5) 叠成多帧并编码；超过体积上限就降质量重编
const stacked = Buffer.concat(loop);
const delay = Array(meta.frames).fill(Math.round(1000 / meta.fps));
let quality = Number(option('quality', 78)), buffer;
for (; quality >= 40; quality -= 6) {
  buffer = await sharp(stacked, { raw: { width: outWidth, height: outHeight * meta.frames, channels: 4, pageHeight: outHeight } })
    .webp({ quality, alphaQuality: 100, effort: 6, loop: 0, delay }).toBuffer();
  if (buffer.length <= maxBytes) break;
}
await mkdir(resolve(outDir), { recursive: true });
await writeFile(resolve(outDir, `${name}.webp`), buffer);
if (preview) await sharp(loop[0], { raw: { width: outWidth, height: outHeight, channels: 4 } }).png().toFile(resolve(preview));

// 6) 运动与接缝自检：相邻帧平均差、末帧到首帧的差
const diff = (a, b) => { let sum = 0; for (let i = 0; i < a.length; i += 4) sum += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return Number((sum / (a.length / 4) / 3).toFixed(3)); };
const steps = loop.slice(1).map((frame, index) => diff(loop[index], frame));
const seam = diff(loop[meta.frames - 1], loop[0]);
const entry = { name, file: `${name}.webp`, source: meta.source, width: outWidth, height: outHeight, frames: meta.frames, fps: meta.fps, bytes: buffer.length, quality, figure: { width: targetWidth, height: targetHeight, left: offsetLeft, top: offsetTop }, motion: { min: Math.min(...steps), max: Math.max(...steps), seam } };
const manifestPath = resolve(outDir, 'motion-manifest.json');
let manifest = { generatedAt: new Date().toISOString(), clips: [] };
try { manifest = JSON.parse(await readFile(manifestPath, 'utf8')); } catch { /* 首次生成 */ }
manifest.generatedAt = new Date().toISOString();
manifest.clips = [...(Array.isArray(manifest.clips) ? manifest.clips : []).filter(clip => clip.name !== name), entry];
await writeFile(manifestPath, JSON.stringify(manifest, null, 2));
console.log(JSON.stringify(entry));
