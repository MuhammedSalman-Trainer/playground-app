/**
 * Anonymous owner key: a random id stored in localStorage that scopes a
 * browser's saved playgrounds. No login required.
 */
const OWNER_KEY_STORAGE = 'playground_owner_key'

export function getOwnerKey() {
  let key = localStorage.getItem(OWNER_KEY_STORAGE)
  if (!key) {
    key =
      (crypto.randomUUID && crypto.randomUUID()) ||
      Math.random().toString(36).slice(2) + Date.now().toString(36)
    localStorage.setItem(OWNER_KEY_STORAGE, key)
  }
  return key
}
