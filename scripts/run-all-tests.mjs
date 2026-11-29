import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';

const files = readdirSync(resolve('scripts'))
  .filter(name => name.endsWith('test.mjs'))
  .sort()
  .map(name => resolve('scripts', name));
if (!files.length) throw new Error('No test files found');

// Many files start local HTTP servers; cap concurrency to avoid ephemeral-port
// and file-descriptor contention on small CI runners.
const concurrency = process.env.TEST_CONCURRENCY || '6';
const child = spawn(
  process.execPath,
  ['--test', '--test-concurrency=' + concurrency, ...files],
  { stdio: 'inherit', windowsHide: true },
);
child.on('exit', code => { process.exitCode = code ?? 1; });
child.on('error', () => { process.exitCode = 1; });
