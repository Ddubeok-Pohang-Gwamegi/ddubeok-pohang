import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

const [major, minor] = process.versions.node.split('.').map(Number);
if (major !== 22 || minor < 12) {
  console.error('Node 22.12 이상, 23 미만이 필요합니다. 현재: ' + process.version);
  console.error('현재 Node 설치를 바꾸지 않고 검사: npm exec --yes --package=node@22 -- node scripts/check-release.mjs');
  process.exit(1);
}
const spotTests = readdirSync('src/features/spotDiscovery/tests').filter((name) => name.endsWith('.test.js'))
  .map((name) => 'src/features/spotDiscovery/tests/' + name);
const checks = [
  ['Lint', 'node_modules/oxlint/bin/oxlint'],
  ['Build', 'node_modules/vite/bin/vite.js', 'build'],
  ['Routing', 'scripts/check-routing.mjs'],
  ['Courses', 'scripts/check-courses.mjs'],
  ['Saved courses', '--test', 'scripts/check-saved-courses.test.mjs'],
  ['Operational telemetry', '--test', 'scripts/check-operational-telemetry.test.mjs'],
  ['Spot discovery', '--test', ...spotTests],
  ['Spot discovery integration', 'scripts/check-spot-discovery-integration.mjs'],
  ['Release readiness', '--test', 'scripts/check-release-readiness.test.mjs'],
  ['Settings render', 'scripts/check-settings-render.mjs'],
];
for (const [label, ...args] of checks) {
  console.log('\n' + label);
  const result = spawnSync(process.execPath, args, { stdio: 'inherit' });
  if (result.error || result.status !== 0) {
    console.error(label + ' failed', result.error?.message || result.signal || result.status);
    process.exit(result.status || 1);
  }
}
