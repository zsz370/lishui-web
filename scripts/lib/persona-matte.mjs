// 人物抠像公共库：局部背景场 + 软边 alpha + 内部色外扩去色溢。
// 生成图的背景不是纯色（带渐变与暗角），单一中位数背景色会在被人物围住的区域留下浅色块，
// 因此按网格估计局部背景色，再用颜色距离生成软边 alpha。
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

// 局部背景场：按网格统计背景像素中位数，人物覆盖的网格用最近的有效网格填充，再双线性插值。
function backgroundField(rgb, width, height, channels, isBackground, cell = 32) {
  const cols = Math.ceil(width / cell), rows = Math.ceil(height / cell);
  const field = new Float32Array(cols * rows * 3).fill(NaN);
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const samples = [[], [], []];
      for (let y = cy * cell; y < Math.min(height, (cy + 1) * cell); y += 2) {
        for (let x = cx * cell; x < Math.min(width, (cx + 1) * cell); x += 2) {
          const index = y * width + x;
          if (!isBackground[index]) continue;
          const i = index * channels;
          samples[0].push(rgb[i]); samples[1].push(rgb[i + 1]); samples[2].push(rgb[i + 2]);
        }
      }
      if (!samples[0].length) continue;
      for (let c = 0; c < 3; c++) field[(cy * cols + cx) * 3 + c] = median(samples[c]);
    }
  }
  // 人物覆盖的网格没有背景样本：向最近的有效网格借色。
  for (let pass = 0; pass < Math.max(cols, rows); pass++) {
    let filled = false;
    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        const base = (cy * cols + cx) * 3;
        if (!Number.isNaN(field[base])) continue;
        const neighbors = [[cy - 1, cx], [cy + 1, cx], [cy, cx - 1], [cy, cx + 1]].filter(([ny, nx]) => ny >= 0 && ny < rows && nx >= 0 && nx < cols && !Number.isNaN(field[(ny * cols + nx) * 3]));
        if (!neighbors.length) continue;
        for (let c = 0; c < 3; c++) field[base + c] = neighbors.reduce((sum, [ny, nx]) => sum + field[(ny * cols + nx) * 3 + c], 0) / neighbors.length;
        filled = true;
      }
    }
    if (!filled) break;
  }
  return { field, cols, rows, cell };
}

function fieldColor(info, x, y, out) {
  const { field, cols, rows, cell } = info;
  const fx = Math.min(cols - 1.001, Math.max(0, (x + 0.5) / cell - 0.5)), fy = Math.min(rows - 1.001, Math.max(0, (y + 0.5) / cell - 0.5));
  const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
  const x1 = Math.min(cols - 1, x0 + 1), y1 = Math.min(rows - 1, y0 + 1);
  for (let c = 0; c < 3; c++) {
    const top = field[(y0 * cols + x0) * 3 + c] * (1 - tx) + field[(y0 * cols + x1) * 3 + c] * tx;
    const bottom = field[(y1 * cols + x0) * 3 + c] * (1 - tx) + field[(y1 * cols + x1) * 3 + c] * tx;
    out[c] = top * (1 - ty) + bottom * ty;
  }
  return out;
}

// 输入为无 alpha 的 RGB 原始像素；返回带 alpha 的 RGBA、人物掩膜与包围盒。
export function mattePersona(rgb, width, height, channels, { tolerance = 30, close = 2, erode = 1, softLow = 12, softHigh = 38, band = 3 } = {}) {
  const total = width * height;
  const queue = new Int32Array(total);
  const flood = (distance) => {
    const isBackground = new Uint8Array(total);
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
    // 被人物围住的背景色区域（发丝与耳侧之间）同样算背景。
    for (let i = 0; i < total; i++) if (distance[i] <= tolerance) isBackground[i] = 1;
    return isBackground;
  };

  // 第一遍：用四边中位数粗判背景，只为估计局部背景场。
  const bg = backgroundColor(rgb, width, height, channels);
  const rough = new Float32Array(total);
  for (let i = 0; i < total; i++) rough[i] = Math.hypot(rgb[i * channels] - bg[0], rgb[i * channels + 1] - bg[1], rgb[i * channels + 2] - bg[2]);
  const field = backgroundField(rgb, width, height, channels, flood(rough));

  // 第二遍：按局部背景色计算距离，重新判定背景。
  const distance = new Float32Array(total);
  const local = [0, 0, 0];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      fieldColor(field, x, y, local);
      distance[index] = Math.hypot(rgb[index * channels] - local[0], rgb[index * channels + 1] - local[1], rgb[index * channels + 2] - local[2]);
    }
  }
  const isBackground = flood(distance);

  // 只保留最大的前景连通块。
  const label = new Int32Array(total);
  let best = 0, bestSize = 0, current = 0;
  for (let start = 0; start < total; start++) {
    if (isBackground[start] || label[start]) continue;
    current++;
    let size = 0, h2 = 0, t2 = 0;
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
  let mask = new Uint8Array(total);
  for (let i = 0; i < total; i++) mask[i] = label[i] === best ? 1 : 0;

  mask = morph(morph(mask, width, height, close, 'dilate'), width, height, close, 'erode'); // 闭运算填掉针孔
  mask = morph(mask, width, height, erode, 'erode'); // 腐蚀去掉最外圈背景色

  // 软边：只在掩膜内侧按颜色距离给连续 alpha，外侧一律透明，避免把背景色带进来。
  const inner = morph(mask, width, height, band, 'erode');
  const alpha = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    if (inner[i]) { alpha[i] = 255; continue; }
    if (!mask[i]) continue;
    const ramp = Math.min(1, Math.max(0, (distance[i] - softLow) / (softHigh - softLow)));
    alpha[i] = Math.round(255 * ramp * ramp * (3 - 2 * ramp));
  }

  // 去溢色：边界环上的像素按「前景色 + 背景色」线性混合估计污染比例，
  // 污染越重 alpha 越低，颜色一律改用邻近内部色，避免背景色轮廓（洋红边、白边）。
  const out = new Uint8Array(total * 4);
  for (let i = 0; i < total; i++) {
    out[i * 4] = rgb[i * channels]; out[i * 4 + 1] = rgb[i * channels + 1]; out[i * 4 + 2] = rgb[i * channels + 2]; out[i * 4 + 3] = alpha[i];
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      if (!mask[index] || inner[index]) continue;
      let r = 0, g = 0, b = 0, count = 0;
      for (const radius of [3, 6]) {
        for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const n = ny * width + nx;
          if (inner[n]) { r += out[n * 4]; g += out[n * 4 + 1]; b += out[n * 4 + 2]; count++; }
        }
        if (count) break;
      }
      if (!count) { out[index * 4 + 3] = 0; continue; }
      const fr = r / count, fg = g / count, fb = b / count;
      fieldColor(field, x, y, local);
      const bx = local[0] - fr, by = local[1] - fg, bz = local[2] - fb;
      const denom = bx * bx + by * by + bz * bz;
      const mix = denom > 1 ? Math.min(1, Math.max(0, ((rgb[index * channels] - fr) * bx + (rgb[index * channels + 1] - fg) * by + (rgb[index * channels + 2] - fb) * bz) / denom)) : 0;
      const unmixed = Math.round(255 * (1 - mix));
      if (unmixed < 24) { out[index * 4 + 3] = 0; continue; }
      out[index * 4] = Math.round(fr); out[index * 4 + 1] = Math.round(fg); out[index * 4 + 2] = Math.round(fb);
      out[index * 4 + 3] = Math.min(out[index * 4 + 3], unmixed);
    }
  }

  let top = height, bottom = 0, left = width, right = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (mask[y * width + x]) { if (y < top) top = y; if (y > bottom) bottom = y; if (x < left) left = x; if (x > right) right = x; }
  const bbox = bottom >= top ? { left, top, right, bottom, width: right - left + 1, height: bottom - top + 1 } : { left: 0, top: 0, right: width - 1, bottom: height - 1, width, height };
  return { rgba: out, mask, bbox, bg };
}
