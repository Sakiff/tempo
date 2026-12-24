import { chmodSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

chmodSync('.githooks/pre-commit', 0o755);
const result = spawnSync('git', ['config', 'core.hooksPath', '.githooks'], { stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
