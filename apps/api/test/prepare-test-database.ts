import { execSync } from 'node:child_process';
import { join } from 'node:path';
import { testEnvironment } from './test-environment';

const apiDirectory = join(__dirname, '..');

export default function prepareTestDatabase(): void {
  execSync('npx prisma migrate deploy', {
    cwd: apiDirectory,
    env: { ...process.env, ...testEnvironment },
    stdio: 'pipe',
  });
}
