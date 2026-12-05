// 记录视觉基线：10 条路由 × 2 个视口的整页截图与逐元素 computed-style 快照。
// 用于判断"删除某条 CSS 规则是否安全"，产物写入 output/style-baseline（不入库）。
// 用法：npm run build && node scripts/style-baseline.mjs [输出目录]
/* global document, window, getComputedStyle */
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { dismissEntrance, mockApi } from '../e2e/helpers.js';

const DIST = resolve('dist');
const OUT = resolve(process.argv[2] || 'output/style-baseline');
const ROUTES = ['/', '/guide', '/nodes', '/nodes/n_tsq', '/atlas', '/itinerary', '/login', '/services', '/culture/dragon', '/about'];
const VIEWPORTS = [{ name: 'desktop', width: 1280, height: 900 }, { name: 'mobile', width: 390, height: 844 }];
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.json': 'application/json', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml',
};

if (!existsSync(join(DIST, 'index.html'))) throw new Error('缺少 dist/index.html，请先执行 npm run build');

function startServer(root) {
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    let file = normalize(join(root, decodeURIComponent(url.pathname)));
    if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) {
      if (extname(url.pathname)) { res.writeHead(404).end(); return; }
      file = join(root, 'index.html');
    }
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' });
    createReadStream(file).pipe(res);
  });
  return new Promise(done => server.listen(0, '127.0.0.1', () => done(server)));
}

const slug = route => (route === '/' ? 'home' : route.replace(/^\//, '').replace(/\//g, '-'));

// 滚动到底再回到顶部，让懒加载图片真正加载，截图才有完整画面。
async function settleLazyImages() {
  const step = Math.round(window.innerHeight * 0.8);
  const height = document.body.scrollHeight;
  for (let y = 0; y <= height; y += step) {
    window.scrollTo(0, y);
    await new Promise(done => setTimeout(done, 80));
  }
  window.scrollTo(0, 0);
  const pending = [...document.images].filter(image => !image.complete);
  await Promise.race([
    Promise.all(pending.map(image => new Promise(done => { image.addEventListener('load', done); image.addEventListener('error', done); }))),
    new Promise(done => setTimeout(done, 4000)),
  ]);
}

// 逐元素记录排版与外观相关的计算样式，供后续阶段做差异比对。
function collectSnapshot() {
  const pick = ['fontSize', 'lineHeight', 'fontWeight', 'color', 'backgroundColor', 'borderTopLeftRadius', 'boxShadow'];
  const nodes = [];
  const walk = (element, path) => {
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    const className = typeof element.className === 'string' ? element.className : '';
    nodes.push({
      path,
      tag: element.tagName.toLowerCase(),
      cls: className.slice(0, 120),
      text: (element.textContent || '').trim().slice(0, 40),
      style: Object.fromEntries(pick.map(key => [key, style[key]])),
      w: Math.round(rect.width),
      h: Math.round(rect.height),
    });
    [...element.children].forEach((child, index) => walk(child, `${path}/${index}`));
  };
  walk(document.body, '');
  return {
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    nodes,
  };
}

const server = await startServer(DIST);
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || undefined });
const summary = [];

try {
  for (const viewport of VIEWPORTS) {
    const dir = join(OUT, viewport.name);
    mkdirSync(dir, { recursive: true });
    const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
    for (const route of ROUTES) {
      const page = await context.newPage();
      await mockApi(page);
      await page.goto(base + route, { waitUntil: 'load' });
      await dismissEntrance(page);
      await page.locator('.entrance-dialog').waitFor({ state: 'hidden', timeout: 8000 }).catch(() => {});
      await page.evaluate(() => document.fonts.ready);
      await page.evaluate(settleLazyImages);
      await page.waitForTimeout(600);
      const snapshot = await page.evaluate(collectSnapshot);
      await page.screenshot({ path: join(dir, `${slug(route)}.png`), fullPage: true });
      writeFileSync(join(dir, `${slug(route)}.json`), JSON.stringify(snapshot));
      summary.push({ viewport: viewport.name, route, nodes: snapshot.nodes.length, overflow: snapshot.overflow });
      await page.close();
    }
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}

writeFileSync(join(OUT, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
const overflows = summary.filter(item => item.overflow > 1);
console.log(`基线已写入 ${OUT}`);
console.log(overflows.length ? `存在横向溢出：${overflows.map(item => `${item.viewport}${item.route}(${item.overflow})`).join(' ')}` : '全部路由无横向溢出');
