import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  applySpotPolicyOverlay,
  spotPolicyCoverageSummary,
  validateSpotPolicyOverlay,
} from '../domain/spot-policy-overlay.js';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const featureRoot = path.resolve(scriptDirectory, '..');
const repositoryRoot = path.resolve(featureRoot, '../..');
const catalogPath = path.resolve(
  process.argv[2] ?? path.join(repositoryRoot, 'src/data/pohang-tour-spots-copy.json'),
);
const overlayPath = path.resolve(
  process.argv[3] ?? path.join(featureRoot, 'policy/current-spot-policy-overrides.json'),
);
const catalogPayload = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
const spots = Array.isArray(catalogPayload) ? catalogPayload : catalogPayload.spots;
const overlay = JSON.parse(fs.readFileSync(overlayPath, 'utf8'));
const validation = validateSpotPolicyOverlay(spots, overlay);
const merged = applySpotPolicyOverlay(spots, overlay);

console.log(JSON.stringify({
  catalogPath: path.relative(repositoryRoot, catalogPath),
  overlayPath: path.relative(repositoryRoot, overlayPath),
  valid: validation.valid,
  errors: validation.errors,
  warnings: validation.warnings,
  totalCatalogSpots: validation.totalCatalogSpots,
  configuredSpotCount: validation.configuredSpotCount,
  missingPolicyCount: validation.missingPolicySpotIds.length,
  firstMissingPolicySpotIds: validation.missingPolicySpotIds.slice(0, 20),
  coverage: spotPolicyCoverageSummary(merged),
}, null, 2));

if (!validation.valid) process.exitCode = 1;
