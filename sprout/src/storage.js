export const STORAGE_KEY = 'sprout.v1';

export function loadState(storage, defaults, key = STORAGE_KEY) {
  try {
    const restored = JSON.parse(storage.getItem(key) || '{}');
    if (!restored || typeof restored !== 'object' || Array.isArray(restored)) {
      return structuredClone(defaults);
    }
    const settings = restored.set && typeof restored.set === 'object' && !Array.isArray(restored.set)
      ? restored.set : {};
    return { ...defaults, ...restored, set: { ...defaults.set, ...settings } };
  } catch {
    return structuredClone(defaults);
  }
}

export function saveState(storage, state, key = STORAGE_KEY) {
  try {
    storage.setItem(key, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
