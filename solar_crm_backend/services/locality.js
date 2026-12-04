let places;
module.exports = function locality(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  places ||= require('../data/geonames-localities.json');
  const rad = Math.PI / 180;
  let nearest = null,
    best = 30;
  for (const p of places) {
    if (Math.abs(p[1] - lat) > 0.28) continue;
    const a =
      Math.sin(((p[1] - lat) * rad) / 2) ** 2 +
      Math.cos(lat * rad) * Math.cos(p[1] * rad) * Math.sin(((p[2] - lon) * rad) / 2) ** 2;
    const km = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
    if (km < best) {
      best = km;
      nearest = p;
    }
  }
  return nearest
    ? {
        label: 'Near ' + [nearest[0], nearest[3], nearest[4]].filter(Boolean).join(', '),
        distance_km: Math.round(best * 10) / 10,
        source: 'GeoNames (approximate locality)',
      }
    : null;
};
