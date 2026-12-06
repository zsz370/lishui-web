// 生成淮源姐形象素材：从纯色背景的生成图抠出人物，去毛边，输出四分之三身像与头像。
// 用法：node scripts/build-persona.mjs [输入图] [输出目录]
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { mattePersona } from './lib/persona-matte.mjs';

const INPUT = resolve(process.argv[2] || 'output/persona-new2.jpg');
const OUT_DIR = resolve(process.argv[3] || 'public/assets/personas/transparent');
const KEEP_RATIO = 0.64; // 海报保留人物高度的比例（四分之三身）
const HEAD_RATIO = 0.26; // 头像取人物高度的比例

const { data, info } = await sharp(INPUT).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H, channels: C } = info;
const { rgba, bbox, bg } = mattePersona(data, W, H, C);
console.log('背景色', bg.join(','));
console.log('人物包围盒', { left: bbox.left, top: bbox.top, right: bbox.right, bottom: bbox.bottom, figureWidth: bbox.width, figureHeight: bbox.height });

const full = sharp(rgba, { raw: { width: W, height: H, channels: 4 } });
await mkdir(OUT_DIR, { recursive: true });
const cropLeft = Math.max(0, bbox.left - 24);
const cropTop = Math.max(0, bbox.top - 24);
const cropWidth = Math.min(W - cropLeft, bbox.width + 48);
// 全身像：用于对话页与首页的人物区
await full.clone().extract({ left: cropLeft, top: cropTop, width: cropWidth, height: Math.min(H - cropTop, bbox.height + 24) }).resize({ height: 1200 }).webp({ quality: 92, alphaQuality: 100, effort: 5 }).toFile(resolve(OUT_DIR, '01_huaiyuanjie-poster.webp'));
// 四分之三身像：用于右下角向导
const dockHeight = Math.round(bbox.height * KEEP_RATIO);
await full.clone().extract({ left: cropLeft, top: cropTop, width: cropWidth, height: Math.min(H - cropTop, dockHeight + 24) }).resize({ height: 900 }).webp({ quality: 92, alphaQuality: 100, effort: 5 }).toFile(resolve(OUT_DIR, '01_huaiyuanjie-dock.webp'));

const headSize = Math.round(bbox.height * HEAD_RATIO);
const headCentre = Math.round((bbox.left + bbox.right) / 2);
const avatarLeft = Math.max(0, Math.min(W - headSize, headCentre - Math.round(headSize / 2)));
await full.clone().extract({ left: avatarLeft, top: Math.max(0, bbox.top - 8), width: headSize, height: headSize }).resize(256, 256).webp({ quality: 92, alphaQuality: 100, effort: 5 }).toFile(resolve(OUT_DIR, '01_huaiyuanjie-avatar.webp'));
for (const name of ['poster', 'dock', 'avatar']) {
  const meta = await sharp(resolve(OUT_DIR, `01_huaiyuanjie-${name}.webp`)).metadata();
  console.log(name, meta.width + 'x' + meta.height);
}
