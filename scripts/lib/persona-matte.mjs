// 人物抠像公共库：纯色底取背景色 → 四边泛洪 → 最大连通块 → 闭运算 → 腐蚀 → 边缘去色溢。
// build-persona.mjs（静态三档）与 build-persona-motion.mjs（动图序列）共用，保证边缘处理一致。

function median(values) { const sorted = [...values].sort((a, b) => a - b); return sorted[sorted.length >> 1]; }

// 四边采样取中位数背景色；step 越大越快，序列帧可用 2。
export function backgroundColor(rgb, width, height, channels, step = 4) {
  const samples = [[], [], []];
  const sample = (x, y) => { const i = (y * width + x) * channels; samples[0].push(rgb[i]); samples[1].push(rgb[i + 1]); samples[2].push(rgb[i + 2]); };
  for (let x = 0; x < width; x += step) { sample(x, 0); sample(x, height - 1); }
  for (let y = 0; y < height; y += step) { sample(0, y); sample(width - 1, y); }
  return samples.map(median);
}

function morph(source, width, height, radius, mode) {
  const out = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let value = mode === 'dilate' ? 0 : 1;
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = x + dx, ny = y + dy;
          const pixel = nx < 0 || ny < 0 || nx >= width || ny >= height ? 0 : source[ny * width + nx];
          if (mode === 'dilate' ? pixel : !pixel) value = mode === 'dilate' ? 1 : 0;
        }
      }
      out[y * width + x] = value;
    }
  }
  return out;
}

function edgeNeighbour(source, width, height, x, y) {
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= width || ny >= height || !source[ny * width + nx]) return true;
  }
  return false;
}

// 输入为无 alpha 的 RGB 原始像素；返回带 alpha 的 RGBA、人物掩膜与包围盒。
export function mattePersona(rgb, width, height, channels, { tolerance = 30, close = 2, erode = 1, edgeAlpha = 205 } = {}) {
  const bg = backgroundColor(rgb, width, height, channels);
  const distance = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const dr = rgb[i * channels] - bg[0], dg = rgb[i * channels + 1] - bg[1], db = rgb[i * channels + 2] - bg[2];
    distance[i] = Math.hypot(dr, dg, db);
  }

  // 从四边向内填充背景
  const isBackground = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0, tail = 0;
  const push = (index) => { if (!isBackground[index] && distance[index] <= tolerance) { isBackground[index] = 1; queue[tail++] = index; } };
  for (let x = 0; x < width; x++) { push(x); push((height - 1) * width + x); }
  for (let y = 0; y < height; y++) { push(y * width); push(y * width + width - 1); }
  while (head < tail) {
    const index = queue[head++];
    const x = index % width, y = (index / width) | 0;
    if (x > 0) push(index - 1);
    if (x < width - 1) push(index + 1);
    if (y > 0) push(index - width);
    if (y < height - 1) push(index + width);
  }
  // 被人物围住的背景色区域（手指与裙摆之间）同样算背景
  for (let i = 0; i < width * height; i++) if (distance[i] <= tolerance) isBackground[i] = 1;

  // 只保留最大的前景连通块
  const label = new Int32Array(width * height);
  let best = 0, bestSize = 0, current = 0;
  for (let start = 0; start < width * height; start++) {
    if (isBackground[start] || label[start]) continue;
    current++;
    let size = 0;
    let h2 = 0, t2 = 0;
    queue[t2++] = start;
    label[start] = current;
    while (h2 < t2) {
      const index = queue[h2++];
      size++;
      const x = index % width, y = (index / width) | 0;
      for (const next of [x > 0 ? index - 1 : -1, x < width - 1 ? index + 1 : -1, y > 0 ? index - width : -1, y < height - 1 ? index + width : -1]) {
        if (next >= 0 && !isBackground[next] && !label[next]) { label[next] = current; queue[t2++] = next; }
      }
    }
    if (size > bestSize) { bestSize = size; best = current; }
  }
  let mask = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) mask[i] = label[i] === best ? 1 : 0;

  mask = morph(morph(mask, width, height, close, 'dilate'), width, height, close, 'erode'); // 闭运算填掉针孔
  mask = morph(mask, width, height, erode, 'erode'); // 腐蚀去掉最外圈背景色

  // 边缘去色溢：边缘像素取邻近不透明像素的平均色
  const out = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    out[i * 4] = rgb[i * channels]; out[i * 4 + 1] = rgb[i * channels + 1]; out[i * 4 + 2] = rgb[i * channels + 2];
    out[i * 4 + 3] = mask[i] ? 255 : 0;
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      if (!mask[index]) continue;
      if (!edgeNeighbour(mask, width, height, x, y)) continue;
      let r = 0, g = 0, b = 0, count = 0;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const n = ny * width + nx;
        if (mask[n] && !edgeNeighbour(mask, width, height, nx, ny)) { r += out[n * 4]; g += out[n * 4 + 1]; b += out[n * 4 + 2]; count++; }
      }
      if (count) { out[index * 4] = Math.round(r / count); out[index * 4 + 1] = Math.round(g / count); out[index * 4 + 2] = Math.round(b / count); }
      out[index * 4 + 3] = edgeAlpha;
    }
  }

  let top = height, bottom = 0, left = width, right = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (mask[y * width + x]) { if (y < top) top = y; if (y > bottom) bottom = y; if (x < left) left = x; if (x > right) right = x; }
  const bbox = bottom >= top ? { left, top, right, bottom, width: right - left + 1, height: bottom - top + 1 } : { left: 0, top: 0, right: width - 1, bottom: height - 1, width, height };
  return { rgba: out, mask, bbox, bg };
}
