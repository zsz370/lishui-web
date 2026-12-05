// 只读报告：找出 CSS 中定义、但在 JSX/JS 源码里找不到引用的类选择器候选。
// 不自动删除；动态拼接类名与透传 className 需人工核对。
// 用法：node scripts/style-unused-classes.mjs
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import postcss from 'postcss';

const ROOT = resolve('.');
const SRC = resolve('src');
const REPORT = resolve('output/style-unused-classes.json');

function walk(dir, ext) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walk(full, ext));
    else if (ext.some(suffix => entry.name.endsWith(suffix))) files.push(full);
  }
  return files;
}

const sourceText = [...walk(SRC, ['.js', '.jsx']), resolve('index.html')]
  .map(file => readFileSync(file, 'utf8'))
  .join('\n');

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// 形如 topic-cover-${index} 或 tag ${cls} 的动态类名：前缀后接 ${ 或数字即视为可能使用。
function looksDynamic(className) {
  const parts = className.split('-');
  for (let size = 1; size < parts.length; size += 1) {
    const prefix = parts.slice(0, size).join('-') + '-';
    if (new RegExp(escapeRegExp(prefix) + '(\\$\\{|\\d)').test(sourceText)) return true;
  }
  return false;
}

const report = {};
for (const file of walk(SRC, ['.css'])) {
  const rel = relative(ROOT, file).replace(/\\/g, '/');
  const root = postcss.parse(readFileSync(file, 'utf8'), { from: file });
  const defined = new Set();
  root.walkRules(rule => {
    for (const match of rule.selector.matchAll(/\.(-?[A-Za-z_][\w-]*)/g)) defined.add(match[1]);
  });
  const unused = [...defined].filter(name => !sourceText.includes(name) && !looksDynamic(name)).sort();
  if (unused.length) report[rel] = unused;
}

const total = Object.values(report).reduce((sum, list) => sum + list.length, 0);
mkdirSync(resolve('output'), { recursive: true });
writeFileSync(REPORT, JSON.stringify(report, null, 2) + '\n');
console.log(`候选未引用类 ${total} 个，分布在 ${Object.keys(report).length} 个文件，报告：${relative(ROOT, REPORT)}`);
for (const [file, list] of Object.entries(report)) console.log(`${file}: ${list.length}`);
