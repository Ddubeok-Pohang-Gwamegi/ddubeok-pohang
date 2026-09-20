const EARTH_RADIUS_M = 6_371_008.8;

function toRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

function toDegrees(radians) {
  return (radians * 180) / Math.PI;
}

function wrapLongitudeRadians(radians) {
  if (radians > Math.PI) return radians - 2 * Math.PI;
  if (radians < -Math.PI) return radians + 2 * Math.PI;
  return radians;
}

export function isCoordinate(value) {
  return Boolean(
    value
      && Number.isFinite(value.latitude)
      && Number.isFinite(value.longitude)
      && value.latitude >= -90
      && value.latitude <= 90
      && value.longitude >= -180
      && value.longitude <= 180,
  );
}

function requireCoordinate(value, fieldName) {
  if (!isCoordinate(value)) {
    throw new TypeError(`${fieldName} must contain valid latitude and longitude values`);
  }
}

export function haversineDistanceMeters(pointA, pointB) {
  requireCoordinate(pointA, 'pointA');
  requireCoordinate(pointB, 'pointB');

  const latitudeA = toRadians(pointA.latitude);
  const latitudeB = toRadians(pointB.latitude);
  const latitudeDelta = latitudeB - latitudeA;
  const longitudeDelta = wrapLongitudeRadians(
    toRadians(pointB.longitude) - toRadians(pointA.longitude),
  );

  const haversine = (
    Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(latitudeA) * Math.cos(latitudeB) * Math.sin(longitudeDelta / 2) ** 2
  );

  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(haversine)));
}

function projectAround(origin, point) {
  const originLatitude = toRadians(origin.latitude);
  const latitude = toRadians(point.latitude);
  const longitudeDelta = wrapLongitudeRadians(
    toRadians(point.longitude) - toRadians(origin.longitude),
  );

  return {
    x: longitudeDelta * Math.cos(originLatitude) * EARTH_RADIUS_M,
    y: (latitude - originLatitude) * EARTH_RADIUS_M,
  };
}

function unprojectAround(origin, projected) {
  const originLatitude = toRadians(origin.latitude);
  const latitude = originLatitude + projected.y / EARTH_RADIUS_M;
  const cosine = Math.cos(originLatitude);
  const longitudeOffset = Math.abs(cosine) < Number.EPSILON
    ? 0
    : projected.x / (EARTH_RADIUS_M * cosine);

  return {
    latitude: toDegrees(latitude),
    longitude: origin.longitude + toDegrees(longitudeOffset),
  };
}

export function minimumDistanceToSegmentMeters(point, segmentStart, segmentEnd) {
  requireCoordinate(point, 'point');
  requireCoordinate(segmentStart, 'segmentStart');
  requireCoordinate(segmentEnd, 'segmentEnd');

  const start = projectAround(point, segmentStart);
  const end = projectAround(point, segmentEnd);
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  const lengthSquared = deltaX ** 2 + deltaY ** 2;
  const unclampedFraction = lengthSquared === 0
    ? 0
    : -(start.x * deltaX + start.y * deltaY) / lengthSquared;
  const fraction = Math.max(0, Math.min(1, unclampedFraction));
  const nearestProjected = {
    x: start.x + fraction * deltaX,
    y: start.y + fraction * deltaY,
  };

  return {
    distanceM: Math.hypot(nearestProjected.x, nearestProjected.y),
    fraction,
    nearestPoint: unprojectAround(point, nearestProjected),
  };
}
