import assert from 'node:assert/strict';
import test from 'node:test';

import {
  auditSpotCatalog,
  normalizeSpotName,
  recommendedVisitRadiusM,
  spotNameSimilarity,
} from '../domain/catalog-audit.js';

test('spot names are normalized for duplicate review', () => {
  assert.equal(normalizeSpotName('영일대 전망대 (포항)'), '영일대전망대');
  assert.ok(spotNameSimilarity('영일대 전망대', '영일대전망대 공원') >= 0.72);
});

test('radius recommendations follow usage and category policy', () => {
  assert.equal(recommendedVisitRadiusM({ usage: 'food' }), 40);
  assert.equal(recommendedVisitRadiusM({ usage: 'transport_hub' }), 100);
  assert.equal(recommendedVisitRadiusM({ usage: 'tourist_spot', categoryLabel: '자연관광' }), 150);
  assert.equal(recommendedVisitRadiusM({ usage: 'tourist_spot', categoryLabel: '문화관광' }), 80);
});

test('catalog audit finds exact and nearby likely duplicates', () => {
  const audit = auditSpotCatalog([
    {
      id: 'a', name: '영일대 전망대', lat: 36, lng: 129.4,
      usage: 'tourist_spot', categoryLabel: '관광지', district: '포항시 북구',
    },
    {
      id: 'b', name: '영일대전망대 공원', lat: 36.0001, lng: 129.4001,
      usage: 'tourist_spot', categoryLabel: '관광지', district: '포항시 북구',
    },
    {
      id: 'c', name: '좌표 중복 장소', lat: 36, lng: 129.4,
      usage: 'food', categoryLabel: '음식점', district: '포항시 북구',
    },
  ]);

  assert.equal(audit.totalSpots, 3);
  assert.equal(audit.validCoordinateCount, 3);
  assert.equal(audit.duplicates.exactCoordinate.length, 1);
  assert.equal(audit.duplicates.possibleNearbyName.length, 1);
  assert.equal(audit.density.closePairCount, 3);
});
