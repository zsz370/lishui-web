import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, writeFile, access, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { resolve, join } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const hash = data => createHash('sha256').update(data).digest('hex');
await access(join(root, 'dist/index.html'));

const includeDirs = ['dist', 'server', 'src', 'scripts', 'supabase'];
const includeFiles = [
  'package.json', 'package-lock.json', 'README.md', '.nvmrc',
  'config/agent-system.plan.js',
  'config/accounts.env.example', 'config/conversations.env.example',
  'config/integrations.env.example', 'config/speech.env.example',
  'config/integrations.env.production.example',
  'config/deployment/lishui-guide-api.service.example',
  'config/deployment/nginx-api.location.conf.example',
  'config/deployment/nginx-site.conf.example',
  'runtime.local/knowledge-index.json',
];
const paths = [];
async function walk(dir) {
  for (const entry of await readdir(join(root, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) await walk(rel);
    else if (entry.isFile() && !entry.name.endsWith('.local')) paths.push(rel);
  }
}
for (const dir of includeDirs) await walk(dir);
for (const file of includeFiles) await access(join(root, file)).then(() => paths.push(file));

// Collect configured secret values (never written to the manifest or release).
const secretFiles = ['config/integrations.env.local', 'config/accounts.env.local', 'config/conversations.env.local'];
const secrets = [];
for (const file of secretFiles) {
  try {
    for (const line of (await readFile(join(root, file), 'utf8')).split(/\r?\n/)) {
      const match = line.match(/^([A-Z0-9_]+)\s*=\s*(.+)$/);
      if (!match || !/KEY|SECRET|PASSWORD|TOKEN/.test(match[1])) continue;
      const value = match[2].trim().replace(/^["']|["']$/g, '');
      if (value.length >= 8) secrets.push(value);
    }
  } catch { /* optional local file */ }
}

const files = [];
for (const path of [...new Set(paths)].sort()) {
  const data = await readFile(join(root, path));
  if (/\.(mjs|js|jsx|json|css|html|txt|md|xml|yml|yaml)$/.test(path)) {
    const text = data.toString('utf8');
    if (secrets.some(secret => text.includes(secret))) throw new Error(`Release contains a configured secret: ${path}`);
  }
  files.push({ path, bytes: data.length, sha256: hash(data) });
}
const id = `20261129-p0p1-hardening-${hash(JSON.stringify(files)).slice(0, 10)}`;
const outputRoot = join(root, 'output/releases');
const releaseDir = join(outputRoot, id);
await rm(releaseDir, { recursive: true, force: true });
await mkdir(releaseDir, { recursive: true });
for (const file of files) {
  const target = join(releaseDir, file.path);
  await mkdir(join(target, '..'), { recursive: true });
  await cp(join(root, file.path), target);
}
const manifest = {
  id,
  createdAt: new Date().toISOString(),
  scope: 'Frontend dist, API, reviewed source, tests and knowledge index; no private configuration',
  runtimeSymlinks: {
    'config/accounts.env.local': '/home/zhangpanhh/apps/lishui-web/shared/config/accounts.env.local',
    'config/conversations.env.local': '/home/zhangpanhh/apps/lishui-web/shared/config/conversations.env.local',
    'config/integrations.env.local': '/home/zhangpanhh/apps/lishui-web/shared/config/integrations.env.local',
    'node_modules': '/home/zhangpanhh/apps/lishui-web/releases/20261006-73620ddf01ee/node_modules',
    'public': 'dist',
  },
  files,
};
await writeFile(join(releaseDir, 'release-manifest.json'), JSON.stringify(manifest, null, 2));
const tarPath = join(outputRoot, `${id}.tar.gz`);
await rm(tarPath, { force: true });
const tar = spawnSync('tar', ['-czf', tarPath, '-C', releaseDir, '.'], { stdio: 'inherit' });
if (tar.status !== 0) throw new Error('tar failed');
const tarData = await readFile(tarPath);
const summary = {
  id, files: files.length,
  bytes: files.reduce((sum, item) => sum + item.bytes, 0),
  tarBytes: tarData.length,
  tarSha256: hash(tarData),
  secretMatches: 0,
  releaseDir, tarPath,
};
await writeFile(join(outputRoot, `${id}.json`), JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
