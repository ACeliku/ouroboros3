import { spawnSync } from 'node:child_process';
import process from 'node:process';

if (process.argv.length !== 2) throw new Error('E1-057 replay accepts no arguments');
const result = spawnSync(process.execPath, ['scripts/run-swe-bench-calibration.mjs', '--verify'], {
  cwd: process.cwd(),
  encoding: 'utf8',
  windowsHide: true,
});
if (result.status !== 0) {
  process.stderr.write(result.stderr || 'E1-057 replay failed\n');
  process.exit(result.status || 1);
}
process.stdout.write(result.stdout);
