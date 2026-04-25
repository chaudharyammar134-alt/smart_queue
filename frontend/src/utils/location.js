const NOMINATIM_BASE_URL = 'https://nominatim.openstreetmap.org';
const OVERPASS_API_URL = 'https://overpass-api.de/api/interpreter';
const CACHE_PREFIX = 'smartqueue-location-cache:';
const CONTACT_EMAIL = 'support@smartqueue.app';

const readCache = (key) => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${CACHE_PREFIX}${key}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const writeCache = (key, value) => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // Ignore cache failures.
  }
};

const buildHeaders = () => ({
  Accept: 'application/json',
  'Accept-Language': 'en',
});

export const getCurrentPosition = (options = {}) =>
  new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Geolocation is not available in this browser.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 300000,
      ...options,
    });
  });

export const reverseGeocode = async ({ latitude, longitude }) => {
  const cacheKey = `reverse:${latitude.toFixed(4)},${longitude.toFixed(4)}`;
  const cached = readCache(cacheKey);
  if (cached) return cached;

  const params = new URLSearchParams({
    format: 'jsonv2',
    lat: String(latitude),
    lon: String(longitude),
    addressdetails: '1',
    email: CONTACT_EMAIL,
  });

  const response = await fetch(`${NOMINATIM_BASE_URL}/reverse?${params.toString()}`, {
    headers: buildHeaders(),
  });

  if (!response.ok) {
    throw new Error('Could not fetch address from location coordinates.');
  }

  const data = await response.json();
  const result = {
    latitude: Number(data.lat || latitude),
    longitude: Number(data.lon || longitude),
    displayName: data.display_name || '',
    address: data.address || {},
  };

  writeCache(cacheKey, result);
  return result;
};

export const geocodeLocation = async (query) => {
  const normalized = String(query || '').trim();
  if (!normalized) {
    throw new Error('Location text is empty.');
  }

  const cacheKey = `search:${normalized.toLowerCase()}`;
  const cached = readCache(cacheKey);
  if (cached) return cached;

  const params = new URLSearchParams({
    q: normalized,
    format: 'jsonv2',
    limit: '1',
    addressdetails: '1',
    email: CONTACT_EMAIL,
  });

  const response = await fetch(`${NOMINATIM_BASE_URL}/search?${params.toString()}`, {
    headers: buildHeaders(),
  });

  if (!response.ok) {
    throw new Error('Could not convert the salon location into coordinates.');
  }

  const data = await response.json();
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error('Location not found. Please enter a more specific salon address.');
  }

  const first = data[0];
  const result = {
    latitude: Number(first.lat),
    longitude: Number(first.lon),
    displayName: first.display_name || normalized,
    address: first.address || {},
  };

  writeCache(cacheKey, result);
  return result;
};

export const calculateDistanceKm = (from, to) => {
  if (!from || !to) return null;

  const earthRadiusKm = 6371;
  const toRadians = (degrees) => (degrees * Math.PI) / 180;

  const latitudeDelta = toRadians(to.latitude - from.latitude);
  const longitudeDelta = toRadians(to.longitude - from.longitude);
  const startLatitude = toRadians(from.latitude);
  const endLatitude = toRadians(to.latitude);

  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(startLatitude) * Math.cos(endLatitude) * Math.sin(longitudeDelta / 2) ** 2;

  return 2 * earthRadiusKm * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
};

export const fetchNearbySalonPlaces = async ({ latitude, longitude, radiusMeters = 2000 }) => {
  const cacheKey = `nearby:${latitude.toFixed(3)},${longitude.toFixed(3)},${radiusMeters}`;
  const cached = readCache(cacheKey);
  if (cached) return cached;

  const query = `
[out:json][timeout:25];
(
  node["shop"="hairdresser"](around:${radiusMeters},${latitude},${longitude});
  way["shop"="hairdresser"](around:${radiusMeters},${latitude},${longitude});
  relation["shop"="hairdresser"](around:${radiusMeters},${latitude},${longitude});
  node["shop"="beauty"](around:${radiusMeters},${latitude},${longitude});
  way["shop"="beauty"](around:${radiusMeters},${latitude},${longitude});
  relation["shop"="beauty"](around:${radiusMeters},${latitude},${longitude});
  node["shop"="salon"](around:${radiusMeters},${latitude},${longitude});
  way["shop"="salon"](around:${radiusMeters},${latitude},${longitude});
  relation["shop"="salon"](around:${radiusMeters},${latitude},${longitude});
);
out center tags;
`;

  const response = await fetch(OVERPASS_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=UTF-8',
      Accept: 'application/json',
    },
    body: query,
  });

  if (!response.ok) {
    throw new Error('Could not fetch nearby salons and spas right now.');
  }

  const data = await response.json();
  const places = Array.isArray(data?.elements)
    ? data.elements
        .map((element) => {
          const latitudeValue = typeof element.lat === 'number' ? element.lat : element.center?.lat;
          const longitudeValue = typeof element.lon === 'number' ? element.lon : element.center?.lon;

          if (!latitudeValue || !longitudeValue) return null;

          const distanceKm = calculateDistanceKm(
            { latitude, longitude },
            { latitude: latitudeValue, longitude: longitudeValue }
          );

          return {
            id: `${element.type}-${element.id}`,
            name: element.tags?.name || 'Unnamed salon or spa',
            address:
              element.tags?.['addr:street'] ||
              element.tags?.addr?.street ||
              element.tags?.['addr:suburb'] ||
              element.tags?.['addr:city'] ||
              '',
            category: element.tags?.shop || 'salon',
            distanceKm,
          };
        })
        .filter(Boolean)
        .sort((first, second) => first.distanceKm - second.distanceKm)
    : [];

  const deduped = [];
  const seen = new Set();

  for (const place of places) {
    const key = `${place.name.toLowerCase()}|${Math.round(place.distanceKm * 10)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(place);
  }

  writeCache(cacheKey, deduped);
  return deduped;
};
