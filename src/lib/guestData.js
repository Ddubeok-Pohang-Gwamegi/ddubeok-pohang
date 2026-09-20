// Only device-owned app data. Authentication tokens and other applications are untouched.
export const GUEST_DATA_KEYS = [
  'savedCourses',
  'ddubeok.course-draft.v1',
  'ddubeok.preferences.v1',
  'ddubeok.courseConditions.v1',
];

export function clearGuestData(storage) {
  const previous = GUEST_DATA_KEYS.map((key) => [key, storage.getItem(key)]);
  try {
    for (const key of GUEST_DATA_KEYS) storage.removeItem(key);
    if (GUEST_DATA_KEYS.some((key) => storage.getItem(key) !== null)) throw new Error('Incomplete reset');
  } catch (error) {
    for (const [key, value] of previous) {
      try { if (value !== null) storage.setItem(key, value); } catch { /* Storage may remain unavailable. */ }
    }
    throw error;
  }
}

export function saveGuestTravelSettings(storage, settings) {
  const entries = [
    ['ddubeok.preferences.v1', settings.preferences],
    ['ddubeok.courseConditions.v1', settings.conditions],
  ];
  const previous = entries.map(([key]) => storage.getItem(key));
  try {
    for (const [key, value] of entries) storage.setItem(key, JSON.stringify(value));
  } catch (error) {
    entries.forEach(([key], index) => {
      try { if (previous[index] === null) storage.removeItem(key); else storage.setItem(key, previous[index]); } catch { /* Storage may remain unavailable. */ }
    });
    throw error;
  }
}
