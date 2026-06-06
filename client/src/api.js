import { getOwnerKey } from './owner'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000'

async function request(endpoint, options = {}, withOwner = true) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) }
  if (withOwner) headers['x-owner-key'] = getOwnerKey()

  const res = await fetch(`${API_URL}${endpoint}`, { ...options, headers })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.error || err.message || `Request failed (${res.status})`)
  }
  return res.status === 204 ? null : res.json()
}

export const api = {
  list: (search) =>
    request(`/api/projects${search ? `?search=${encodeURIComponent(search)}` : ''}`),
  get: (id) => request(`/api/projects/${id}`),
  create: (payload) =>
    request('/api/projects', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id, payload) =>
    request(`/api/projects/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  remove: (id) => request(`/api/projects/${id}`, { method: 'DELETE' }),
  getPublic: (shareId) => request(`/api/public/${shareId}`, {}, false),
}
