/** localStorage erişimi: gizli modda veya kota dolduğunda uygulamayı çökertmez. */
export function readJSON(key, fallback = null, storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeJSON(key, value, storage = globalThis.localStorage) {
  try {
    storage?.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeKey(key, storage = globalThis.localStorage) {
  try {
    storage?.removeItem(key);
  } catch {
    /* yoksay */
  }
}
