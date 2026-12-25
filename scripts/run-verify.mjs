/**
 * 跨平台跑 verify（Windows/macOS/Linux 都可）：
 * 用 esbuild 把 scripts/verify.ts 打包到系統暫存目錄（os.tmpdir()，
 * 不寫死 /tmp），再用 node 執行，exit code 原樣傳回。
 */
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outfile = join(tmpdir(), 'carbon-quest-verify.mjs');

await build({
  entryPoints: [join(root, 'scripts', 'verify.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile,
  logLevel: 'error',
});

const result = spawnSync(process.execPath, [outfile], {
  cwd: root,
  stdio: 'inherit',
});
process.exit(result.status ?? 1);
