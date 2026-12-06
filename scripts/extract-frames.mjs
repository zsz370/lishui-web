// 从生成视频抽取等间隔帧（无 ffmpeg 依赖：用浏览器 <video> + canvas 逐帧定位）。
// 用法：node scripts/extract-frames.mjs <视频.mp4> <输出目录> [--frames=20] [--fps=10] [--lead=4] [--start=0]
/* global document, requestAnimationFrame */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const [video, outDir] = process.argv.slice(2).filter(arg => !arg.startsWith('--'));
if (!video || !outDir) { console.error('用法：node scripts/extract-frames.mjs <视频.mp4> <输出目录> [--frames=20] [--fps=10] [--lead=4] [--start=0]'); process.exit(1); }
const option = (name, fallback) => { const hit = process.argv.find(arg => arg.startsWith(`--${name}=`)); return hit ? Number(hit.split('=')[1]) : fallback; };
const frames = option('frames', 20), fps = option('fps', 10), lead = option('lead', 4), start = option('start', 0);

const base64 = (await readFile(resolve(video))).toString('base64');
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' });
try {
  const page = await browser.newPage();
  const meta = await page.evaluate(async ({ base64, frames, fps, lead, start }) => {
    const blob = await (await fetch('data:video/mp4;base64,' + base64)).blob();
    const video = document.createElement('video');
    video.muted = true; video.playsInline = true; video.preload = 'auto';
    video.src = URL.createObjectURL(blob);
    await new Promise((ok, fail) => { video.onloadeddata = ok; video.onerror = () => fail(new Error('视频无法解码')); });
    const duration = video.duration, step = 1 / fps;
    // 前导帧用于循环首尾交叉淡化；窗口必须完整落在视频时长内。
    const first = Math.max(lead * step, start);
    const times = Array.from({ length: frames + lead }, (_, index) => Math.min(duration - 0.02, first + (index - lead) * step));
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    const images = [];
    for (const time of times) {
      video.currentTime = time;
      await new Promise(ok => { video.onseeked = ok; });
      await new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)));
      context.drawImage(video, 0, 0);
      images.push(canvas.toDataURL('image/png'));
    }
    return { width: video.videoWidth, height: video.videoHeight, duration, times, images };
  }, { base64, frames, fps, lead, start });

  await mkdir(resolve(outDir), { recursive: true });
  for (const [index, image] of meta.images.entries()) {
    await writeFile(resolve(outDir, `frame-${String(index).padStart(3, '0')}.png`), Buffer.from(image.split(',')[1], 'base64'));
  }
  await writeFile(resolve(outDir, 'frames.json'), JSON.stringify({
    source: video, width: meta.width, height: meta.height, duration: meta.duration,
    frames, fps, lead, times: meta.times.map(time => Number(time.toFixed(4))),
  }, null, 2));
  console.log(`已抽取 ${meta.images.length} 帧（循环 ${frames} 帧 + 前导 ${lead} 帧），${meta.width}x${meta.height}，时长 ${meta.duration.toFixed(2)}s`);
} finally { await browser.close(); }
