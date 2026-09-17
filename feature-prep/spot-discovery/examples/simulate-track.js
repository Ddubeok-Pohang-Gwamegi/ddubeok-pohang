import fs from 'node:fs';

import { createSpotDiscoveryEngine } from '../domain/discovery-engine.js';
import { applyConfirmationResults } from '../domain/level-policy.js';

const spots = JSON.parse(
  fs.readFileSync(new URL('../fixtures/spots.json', import.meta.url), 'utf8'),
);
const tracks = JSON.parse(
  fs.readFileSync(new URL('../fixtures/tracks.json', import.meta.url), 'utf8'),
);

const engine = createSpotDiscoveryEngine({ spots });
for (const sample of tracks.vehiclePass) {
  engine.ingestSample(sample);
}

const candidates = Object.values(engine.snapshot().candidatesBySpotId);
const confirmationResults = candidates.map((candidate) => ({
  spotId: candidate.spotId,
  status: 'AWARDED',
}));
const settlement = applyConfirmationResults(180, confirmationResults);

console.log(JSON.stringify({ candidates, settlement }, null, 2));
