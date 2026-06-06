import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { toast } from 'react-toastify'
import Editor from '@monaco-editor/react'
import { api } from './api'
import { useAuth } from './AuthContext'
import AuthModal from './AuthModal'
import { getStoredTheme, applyTheme } from './theme'
import styles from './Playground.module.css'

const DEFAULT_HTML = `<div class="card">
  <h1>Hello Playground 👋</h1>
  <p>Edit HTML, CSS &amp; JS — the preview updates as you type.</p>
  <button id="btn">Click me</button>
</div>`

const DEFAULT_CSS = `body {
  font-family: system-ui, sans-serif;
  display: grid;
  place-items: center;
  min-height: 100vh;
  margin: 0;
  background: #0d1117;
}

.card {
  background: #161b22;
  color: #e6edf3;
  padding: 32px;
  border-radius: 12px;
  border: 1px solid #30363d;
  text-align: center;
}

button {
  margin-top: 12px;
  padding: 8px 18px;
  border: none;
  border-radius: 8px;
  background: #2f81f7;
  color: #fff;
  font-size: 14px;
  cursor: pointer;
}`

const DEFAULT_JS = `const btn = document.getElementById('btn');
let count = 0;
btn.addEventListener('click', () => {
  count += 1;
  console.log('Button clicked', count, 'time(s)');
  btn.textContent = 'Clicked ' + count + ' time' + (count === 1 ? '' : 's');
});

console.log('Playground ready!');`

const TABS = [
  { key: 'html', label: 'HTML', language: 'html' },
  { key: 'css', label: 'CSS', language: 'css' },
  { key: 'js', label: 'JS', language: 'javascript' },
]

function formatDate(value) {
  if (!value) return ''
  const d = new Date(value)
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) +
    ', ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

function Playground() {
  const { shareId } = useParams()
  const navigate = useNavigate()
  const shareMode = Boolean(shareId)

  const { user, logout } = useAuth()
  const [authOpen, setAuthOpen] = useState(false)
  const isAdmin = user?.role === 'admin'

  // Admin: dashboard stats + read-only viewing of any account's playground.
  const [adminStats, setAdminStats] = useState(null)
  const [viewingOwner, setViewingOwner] = useState(null) // owner of an opened admin project
  const readOnly = Boolean(viewingOwner)

  const [html, setHtml] = useState(DEFAULT_HTML)
  const [css, setCss] = useState(DEFAULT_CSS)
  const [js, setJs] = useState(DEFAULT_JS)
  const [activeTab, setActiveTab] = useState('html')
  const [srcDoc, setSrcDoc] = useState('')
  const [title, setTitle] = useState('Untitled')

  // Saved-project tracking.
  const [projectId, setProjectId] = useState(null)
  const [currentShareId, setCurrentShareId] = useState(null)
  const [projects, setProjects] = useState([])
  const [search, setSearch] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [saving, setSaving] = useState(false)

  // Resizable layout (editor width as a percentage of the workspace).
  const [leftWidth, setLeftWidth] = useState(50)
  const [isDragging, setIsDragging] = useState(false)
  const [previewWidthPx, setPreviewWidthPx] = useState(0)
  const workspaceRef = useRef(null)
  const previewRef = useRef(null)

  // Console panel.
  const [logs, setLogs] = useState([])
  const [consoleOpen, setConsoleOpen] = useState(false)

  // Light/dark theme.
  const [theme, setTheme] = useState(getStoredTheme)
  useEffect(() => {
    applyTheme(theme)
  }, [theme])
  const toggleTheme = useCallback(() => {
    setTheme((t) => (t === 'dark' ? 'light' : 'dark'))
  }, [])

  const loadProjects = useCallback(async (searchTerm = '') => {
    if (!user) {
      setProjects([])
      return
    }
    try {
      // Admins see every account's playgrounds; everyone else sees their own.
      const data = isAdmin ? await api.admin.list(searchTerm) : await api.list(searchTerm)
      setProjects(data.projects || [])
    } catch (err) {
      console.error('Failed to load playgrounds:', err)
    }
  }, [user, isAdmin])

  // Initial list load (debounced when searching). Reloads when the signed-in
  // user changes, since projects are scoped to the current account.
  useEffect(() => {
    if (shareMode) return
    const t = setTimeout(() => loadProjects(search), 250)
    return () => clearTimeout(t)
  }, [search, shareMode, loadProjects, user])

  // Admin dashboard stats.
  useEffect(() => {
    if (!isAdmin) {
      setAdminStats(null)
      return
    }
    let cancelled = false
    api.admin
      .stats()
      .then((s) => { if (!cancelled) setAdminStats(s) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [isAdmin, projects])

  // Load a shared (public) playground.
  useEffect(() => {
    if (!shareMode) return
    let cancelled = false
    ;(async () => {
      try {
        const data = await api.getPublic(shareId)
        if (cancelled) return
        const p = data.project
        setHtml(p.html || '')
        setCss(p.css || '')
        setJs(p.js || '')
        setTitle(p.title || 'Untitled')
        // Viewer edits are local only - never tied to the original record.
        setProjectId(null)
        setCurrentShareId(null)
      } catch {
        toast.error('Shared playground not found')
        navigate('/', { replace: true })
      }
    })()
    return () => { cancelled = true }
  }, [shareMode, shareId, navigate])

  // Debounce preview updates so it refreshes shortly after typing stops.
  useEffect(() => {
    const timeout = setTimeout(() => {
      setLogs([])
      setSrcDoc(`<!DOCTYPE html>
<html>
  <head>
    <style>${css}</style>
    <script>
      (function () {
        var send = function (level, args) {
          try {
            var msg = Array.prototype.map.call(args, function (a) {
              try { return typeof a === 'object' ? JSON.stringify(a) : String(a); }
              catch (e) { return String(a); }
            }).join(' ');
            parent.postMessage({ source: 'playground-console', level: level, message: msg }, '*');
          } catch (e) {}
        };
        ['log', 'info', 'warn', 'error', 'debug'].forEach(function (level) {
          var orig = console[level];
          console[level] = function () { send(level, arguments); if (orig) orig.apply(console, arguments); };
        });
        window.addEventListener('error', function (e) { send('error', [e.message]); });
        window.addEventListener('unhandledrejection', function (e) { send('error', ['Unhandled promise rejection: ' + e.reason]); });
      })();
    <\/script>
  </head>
  <body>
    ${html}
    <script>
      try {
${js}
      } catch (err) {
        console.error(err && err.message ? err.message : err);
      }
    <\/script>
  </body>
</html>`)
    }, 350)

    return () => clearTimeout(timeout)
  }, [html, css, js])

  // Receive console output from the preview iframe.
  useEffect(() => {
    const onMessage = (event) => {
      const data = event.data
      if (data && data.source === 'playground-console') {
        setLogs((prev) => [...prev, { level: data.level, message: data.message, id: Date.now() + Math.random() }])
        setConsoleOpen((open) => open || data.level === 'error')
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  // ----- Drag handling for the divider -----
  const updatePreviewWidth = useCallback(() => {
    if (previewRef.current) {
      setPreviewWidthPx(Math.round(previewRef.current.getBoundingClientRect().width))
    }
  }, [])

  const handleMouseMove = useCallback((e) => {
    if (!workspaceRef.current) return
    const rect = workspaceRef.current.getBoundingClientRect()
    const newLeft = ((e.clientX - rect.left) / rect.width) * 100
    if (newLeft >= 15 && newLeft <= 85) {
      setLeftWidth(newLeft)
    }
  }, [])

  const stopDragging = useCallback(() => {
    setIsDragging(false)
    document.removeEventListener('mousemove', handleMouseMove)
    document.removeEventListener('mouseup', stopDragging)
  }, [handleMouseMove])

  const startDragging = useCallback((e) => {
    e.preventDefault()
    setIsDragging(true)
    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', stopDragging)
  }, [handleMouseMove, stopDragging])

  useEffect(() => {
    updatePreviewWidth()
  }, [leftWidth, sidebarOpen, updatePreviewWidth])

  useEffect(() => {
    window.addEventListener('resize', updatePreviewWidth)
    return () => window.removeEventListener('resize', updatePreviewWidth)
  }, [updatePreviewWidth])

  // ----- Editor binding -----
  const valueForTab = useCallback(() => {
    if (activeTab === 'html') return html
    if (activeTab === 'css') return css
    return js
  }, [activeTab, html, css, js])

  const handleChange = useCallback((value) => {
    const next = value ?? ''
    if (activeTab === 'html') setHtml(next)
    else if (activeTab === 'css') setCss(next)
    else setJs(next)
  }, [activeTab])

  const activeLanguage = TABS.find((t) => t.key === activeTab)?.language

  // ----- Project actions -----
  const resetToNew = useCallback(() => {
    setHtml(DEFAULT_HTML)
    setCss(DEFAULT_CSS)
    setJs(DEFAULT_JS)
    setTitle('Untitled')
    setProjectId(null)
    setCurrentShareId(null)
    setViewingOwner(null)
    setLogs([])
  }, [])

  const handleNew = useCallback(() => {
    if (shareMode) navigate('/')
    resetToNew()
  }, [shareMode, navigate, resetToNew])

  const openProject = useCallback(async (id) => {
    try {
      // Admins open any account's playground read-only (via the admin route).
      const data = isAdmin ? await api.admin.get(id) : await api.get(id)
      const p = data.project
      setHtml(p.html || '')
      setCss(p.css || '')
      setJs(p.js || '')
      setTitle(p.title || 'Untitled')
      setProjectId(p.id)
      setCurrentShareId(p.shareId)
      setViewingOwner(isAdmin ? p.owner || { email: 'unknown' } : null)
      setLogs([])
      if (shareMode) navigate('/')
    } catch (err) {
      toast.error(err.message || 'Failed to open project')
    }
  }, [shareMode, navigate, isAdmin])

  // Saves the current editor state. In share mode (or when there is no owned
  // project yet) this creates a brand-new project so the original is untouched.
  // Returns the project's share id on success, or null on failure.
  const handleSave = useCallback(async () => {
    if (!user) {
      toast.info('Sign in to save your playground')
      setAuthOpen(true)
      return null
    }
    if (readOnly) {
      toast.info('This is a read-only view')
      return null
    }
    setSaving(true)
    try {
      const payload = { title: title || 'Untitled', html, css, js }
      if (projectId && !shareMode) {
        await api.update(projectId, payload)
        toast.success('Saved')
        loadProjects(search)
        return { id: projectId, shareId: currentShareId }
      }
      const data = await api.create(payload)
      setProjectId(data.id)
      setCurrentShareId(data.shareId)
      if (shareMode) navigate('/')
      toast.success('Saved as a new copy')
      loadProjects(search)
      return { id: data.id, shareId: data.shareId }
    } catch (err) {
      toast.error(err.message || 'Failed to save')
      return null
    } finally {
      setSaving(false)
    }
  }, [user, readOnly, title, html, css, js, projectId, currentShareId, shareMode, loadProjects, search, navigate])

  const handleShare = useCallback(async () => {
    if (!user) {
      toast.info('Sign in to share your playground')
      setAuthOpen(true)
      return
    }
    if (readOnly) {
      toast.info('This is a read-only view')
      return
    }
    let id = (!shareMode && projectId) ? projectId : null
    let share = id ? currentShareId : null
    if (!share) {
      const saved = await handleSave()
      if (!saved) return
      id = saved.id
      share = saved.shareId
    }
    // Record the share so it counts toward admin stats (best-effort).
    if (id) api.share(id).catch(() => {})
    const url = `${window.location.origin}/share/${share}`
    navigator.clipboard?.writeText(url).then(
      () => toast.success('Share link copied to clipboard'),
      () => toast.info(url)
    )
  }, [user, readOnly, currentShareId, projectId, shareMode, handleSave])

  const handleDelete = useCallback(async (id, e) => {
    e.stopPropagation()
    if (!window.confirm('Delete this playground?')) return
    try {
      await api.remove(id)
      if (id === projectId) resetToNew()
      loadProjects(search)
      toast.success('Deleted')
    } catch (err) {
      toast.error(err.message || 'Failed to delete')
    }
  }, [projectId, resetToNew, loadProjects, search])

  return (
    <div className={styles.playground}>
      {/* Sidebar */}
      {!shareMode && (
        <div className={`${styles.sidebar} ${sidebarOpen ? '' : styles.sidebarCollapsed}`}>
          {sidebarOpen ? (
            <>
              <div className={styles.sidebarHeader}>
                <span className={styles.sidebarTitle}>
                  {isAdmin ? 'All Playgrounds' : 'Playgrounds'}
                </span>
                <button
                  className={styles.iconBtn}
                  title="Collapse sidebar"
                  onClick={() => setSidebarOpen(false)}
                >
                  «
                </button>
              </div>

              {isAdmin && (
                <div className={styles.dashboard}>
                  <div className={styles.statCard}>
                    <span className={styles.statValue}>{adminStats?.userCount ?? '—'}</span>
                    <span className={styles.statLabel}>Users</span>
                  </div>
                  <div className={styles.statCard}>
                    <span className={styles.statValue}>{adminStats?.projectCount ?? '—'}</span>
                    <span className={styles.statLabel}>Playgrounds</span>
                  </div>
                  <div className={styles.statCard}>
                    <span className={styles.statValue}>{adminStats?.sharedCount ?? '—'}</span>
                    <span className={styles.statLabel}>Shared</span>
                  </div>
                </div>
              )}

              <button className={styles.newBtn} onClick={handleNew}>
                + New Exercise
              </button>
              <input
                className={styles.searchInput}
                type="text"
                placeholder={isAdmin ? 'Search all…' : 'Search saved…'}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <div className={styles.projectList}>
                {projects.length === 0 ? (
                  <div className={styles.emptyNote}>
                    {!user
                      ? 'Sign in to save and view your playgrounds.'
                      : isAdmin
                        ? 'No playgrounds created yet.'
                        : 'No saved playgrounds yet.'}
                  </div>
                ) : (
                  projects.map((p) => (
                    <div
                      key={p.id}
                      className={`${styles.projectItem} ${p.id === projectId ? styles.projectItemActive : ''}`}
                      onClick={() => openProject(p.id)}
                    >
                      <div className={styles.projectInfo}>
                        <div className={styles.projectName}>
                          {p.title}
                          {isAdmin && p.shared && <span className={styles.sharedTag}>shared</span>}
                        </div>
                        {isAdmin && p.owner && (
                          <div className={styles.projectOwner} title={p.owner.email}>
                            {p.owner.name ? `${p.owner.name} · ` : ''}{p.owner.email}
                          </div>
                        )}
                        <div className={styles.projectDate}>{formatDate(p.updatedAt)}</div>
                      </div>
                      {!isAdmin && (
                        <button
                          className={styles.deleteBtn}
                          title="Delete"
                          onClick={(e) => handleDelete(p.id, e)}
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </>
          ) : (
            <button
              className={styles.expandBtn}
              title="Expand sidebar"
              onClick={() => setSidebarOpen(true)}
            >
              »
            </button>
          )}
        </div>
      )}

      {/* Main area */}
      <div className={styles.mainArea}>
        <div className={styles.toolbar}>
          {shareMode && (
            <span className={styles.shareBadge}>Shared copy — edits won&apos;t affect the original</span>
          )}
          {readOnly && (
            <span className={styles.readonlyBadge}>
              Read-only · {viewingOwner?.email || 'unknown'}
            </span>
          )}
          <input
            className={styles.titleInput}
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Untitled"
          />
          <div className={styles.toolbarActions}>
            <button
              className={styles.themeToggle}
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label="Toggle color theme"
            >
              {theme === 'dark' ? (
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              )}
            </button>
            {!readOnly && (
              <>
                <button className={styles.saveBtn} onClick={handleSave} disabled={saving}>
                  {saving ? 'Saving…' : shareMode ? 'Save a copy' : 'Save'}
                </button>
                <button className={styles.shareBtn} onClick={handleShare} disabled={saving}>
                  Share
                </button>
              </>
            )}
            <div className={styles.authArea}>
              {user ? (
                <div className={styles.userBox}>
                  {user.avatar ? (
                    <img className={styles.avatar} src={user.avatar} alt="" referrerPolicy="no-referrer" />
                  ) : (
                    <span className={styles.avatarFallback}>
                      {(user.name || user.email || '?').charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className={styles.userName}>{user.name || user.email}</span>
                  <button className={styles.logoutBtn} onClick={logout} title="Sign out">
                    Sign out
                  </button>
                </div>
              ) : (
                <button className={styles.signInBtn} onClick={() => setAuthOpen(true)}>
                  Sign in
                </button>
              )}
            </div>
          </div>
        </div>

        <div className={styles.workspace} ref={workspaceRef}>
          <div className={styles.editorPane} style={{ width: `${leftWidth}%` }}>
            <div className={styles.tabBar}>
              {TABS.map((tab) => (
                <button
                  key={tab.key}
                  className={`${styles.tab} ${activeTab === tab.key ? styles.tabActive : ''}`}
                  onClick={() => setActiveTab(tab.key)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className={styles.editorWrapper}>
              <Editor
                height="100%"
                theme={theme === 'light' ? 'light' : 'vs-dark'}
                path={activeTab}
                language={activeLanguage}
                value={valueForTab()}
                onChange={handleChange}
                options={{
                  minimap: { enabled: false },
                  fontSize: 14,
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                  tabSize: 2,
                  wordWrap: 'on',
                  readOnly,
                }}
              />
            </div>

            <div className={`${styles.console} ${consoleOpen ? styles.consoleOpen : ''}`}>
              <div className={styles.consoleHeader}>
                <button className={styles.consoleToggle} onClick={() => setConsoleOpen((o) => !o)}>
                  <span className={`${styles.chevron} ${consoleOpen ? styles.chevronUp : ''}`}>▸</span>
                  Console
                  {logs.length > 0 && <span className={styles.logBadge}>{logs.length}</span>}
                </button>
                {consoleOpen && logs.length > 0 && (
                  <button className={styles.clearBtn} onClick={() => setLogs([])}>Clear</button>
                )}
              </div>
              {consoleOpen && (
                <div className={styles.consoleBody}>
                  {logs.length === 0 ? (
                    <div className={styles.consoleEmpty}>Console output will appear here…</div>
                  ) : (
                    logs.map((log) => (
                      <div key={log.id} className={`${styles.logLine} ${styles[`log_${log.level}`] || ''}`}>
                        {log.message}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          <div
            className={`${styles.resizer} ${isDragging ? styles.resizerActive : ''}`}
            onMouseDown={startDragging}
          >
            <div className={styles.resizerGrip} />
          </div>

          <div className={styles.previewPane} style={{ width: `${100 - leftWidth}%` }} ref={previewRef}>
            <div className={styles.previewHeader}>Preview</div>
            {isDragging && <div className={styles.widthIndicator}>{previewWidthPx}px</div>}
            <iframe
              className={styles.previewFrame}
              title="playground-preview"
              sandbox="allow-scripts allow-modals"
              srcDoc={srcDoc}
            />
            {isDragging && <div className={styles.dragShield} />}
          </div>
        </div>
      </div>

      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}
    </div>
  )
}

export default Playground
