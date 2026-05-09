const VILLAGE_COORDINATES = new Map([
  ['hoskote|kolar', { latitude: 13.0707, longitude: 77.7981 }],
  ['mulbagal|kolar', { latitude: 13.1635, longitude: 78.3935 }],
  ['bangarapet|kolar', { latitude: 12.9912, longitude: 78.178 }],
  ['malur|kolar', { latitude: 13.0035, longitude: 77.9389 }],
  ['kolar|kolar', { latitude: 13.1367, longitude: 78.1292 }]
]);

const DISTRICT_COORDINATES = new Map([
  ['kolar', { latitude: 13.1367, longitude: 78.1292 }],
  ['bengaluru rural', { latitude: 13.2847, longitude: 77.6078 }],
  ['bengaluru urban', { latitude: 12.9716, longitude: 77.5946 }],
  ['karnataka', { latitude: 13.1367, longitude: 78.1292 }]
]);

function key(value) {
  return String(value || '').trim().toLowerCase();
}

export function resolveCoordinates({ village_name, name, district, latitude, longitude }) {
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    return { latitude: lat, longitude: lng };
  }

  const village = key(village_name || name);
  const districtKey = key(district);
  return (
    VILLAGE_COORDINATES.get(`${village}|${districtKey}`) ||
    VILLAGE_COORDINATES.get(`${village}|kolar`) ||
    DISTRICT_COORDINATES.get(districtKey) ||
    DISTRICT_COORDINATES.get('karnataka')
  );
}
