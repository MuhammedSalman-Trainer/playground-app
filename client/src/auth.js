/**
 * Auth token storage + auth API calls. The JWT is kept in localStorage and sent
 * as an Authorization: Bearer header on API requests (see api.js).
 */
const TOKEN_STORAGE = 'playground_token'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000'

export function getToken() {
  return localStorage.getItem(TOKEN_STORAGE)
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_STORAGE, token)
}

export function clearToken() {
  localStorage.removeItem(TOKEN_STORAGE)
}

async function post(endpoint, body) {
  const res = await fetch(`${API_URL}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`)
  return data
}

export const authApi = {
  signup: (payload) => post('/api/auth/signup', payload),
  signin: (payload) => post('/api/auth/signin', payload),
  async me() {
    const token = getToken()
    if (!token) return null
    const res = await fetch(`${API_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!res.ok) return null
    const data = await res.json().catch(() => ({}))
    return data.user || null
  },
  googleUrl: () => `${API_URL}/api/auth/google`,
}
