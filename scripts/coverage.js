import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';

mkdirSync('coverage', { recursive: true });
const run = spawnSync(
  process.execPath,
  [
    '--env-file-if-exists=.env',
    '--test',
    '--experimental-test-coverage',
    '--test-coverage-include=src/**',
    '--test-reporter=spec',
    '--test-reporter-destination=stdout',
    '--test-reporter=lcov',
    '--test-reporter-destination=coverage/lcov.info',
  ],
  { env: { ...process.env, NODE_ENV: 'test' }, stdio: 'inherit' },
);
if (run.error) throw run.error;
process.exitCode = run.status ?? 1;
