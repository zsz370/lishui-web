// 统计 src 下 CSS 的颜色字面量（不含 tokens.css 定义文件），供护栏测试与基线生成共用。
// 用法：node scripts/style-colors.mjs            打印当前统计
//       node scripts/style-colors.mjs --write    重写 scripts/style-color-baseline.json
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';

const ROOT = resolve('.');
const SRC = resolve('src');
export const TOKENS_FILE = 'src/styles/tokens.css';
export const BASELINE_FILE = 'scripts/style-color-baseline.json';

const COLOR_PATTERN = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\([^)]*\)/g;

function walkCss(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walkCss(full));
    else if (entry.name.endsWith('.css')) files.push(full);
  }
  return files;
}

// data URI、url() 与引号内的内容不属于可收敛的颜色字面量，先剔除再统计。
function stripExempt(value) {
  return value
    .replace(/"[^"]*"/g, '""')
    .replace(/'[^']*'/g, "''")
    .replace(/url\([\s\S]*\)/gi, 'url()');
}

function normalizeColor(raw) {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function collectColorCounts() {
  const counts = new Map();
  for (const file of walkCss(SRC)) {
    const rel = relative(ROOT, file).replace(/\\/g, '/');
    if (rel === TOKENS_FILE) continue;
    const root = postcss.parse(readFileSync(file, 'utf8'), { from: file });
    root.walkDecls(decl => {
      const value = stripExempt(decl.value || '');
      for (const match of value.match(COLOR_PATTERN) || []) {
        // rgb(var(--token) / 0.2) 这类令牌化写法不是颜色字面量。
        if (match.includes('var(')) continue;
        const key = normalizeColor(match);
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    });
  }
  return counts;
}

function toBaselineObject(counts) {
  const entries = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return Object.fromEntries(entries);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const counts = collectColorCounts();
  const total = [...counts.values()].reduce((sum, n) => sum + n, 0);
  if (process.argv.includes('--write')) {
    writeFileSync(resolve(BASELINE_FILE), JSON.stringify(toBaselineObject(counts), null, 2) + '\n');
    console.log(`已写入 ${BASELINE_FILE}：${counts.size} 种颜色，${total} 处字面量`);
  } else {
    console.log(`当前 ${counts.size} 种颜色，${total} 处字面量`);
    for (const [value, count] of [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20)) {
      console.log(`${String(count).padStart(4)}  ${value}`);
    }
  }
}
