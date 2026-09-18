import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { compareSamplingIntervals } from '../domain/track-replay.js';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const featureRoot = path.resolve(scriptDirectory, '..');
const spots = JSON.parse(fs.readFileSync(
  path.join(featureRoot, 'fixtures/spots.json'),
  'utf8',
));
const tracks = JSON.parse(fs.readFileSync(
  path.join(featureRoot, 'fixtures/tracks.json'),
  'utf8',
));
const trackName = process.argv[2] ?? 'curvedPass';
const samples = tracks[trackName];

if (!samples) {
  throw new Error(`unknown fixture track: ${trackName}`);
}

const result = compareSamplingIntervals({
  spots,
  samples,
  intervalsMs: [5_000, 10_000, 20_000, 30_000],
});

console.log(JSON.stringify({ trackName, ...result }, null, 2));
