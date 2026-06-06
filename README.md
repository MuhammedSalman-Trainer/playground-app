# Frontend Playground (standalone)

A self-contained CodePen-style playground: write **HTML / CSS / JS**, see a live
preview as you type, with a collapsible console, a resizable editor/preview
divider (with a live preview-width readout for checking responsiveness), plus
**save**, **share**, and a searchable sidebar of saved exercises.

This is a standalone extraction of the playground feature — it does **not**
depend on the main LnD app. It has its own client and server and can be deployed
as its own repo.

```
playground-app/
├── client/   # Vite + React front end
└── server/   # Express API (MongoDB, auth + Google OAuth)
```

> Note: `client/` and `server/` are self-contained — each has its own
> `package.json`, `node_modules`, and `.gitignore`. There is intentionally no
> root-level `node_modules` or `.gitignore`.

## How it works

- **Accounts.** Users can sign up / sign in with email + password or **Google
  OAuth**. A signed-in user's playgrounds are scoped to their account (via a
  JWT), so they're available on any device after signing in.
- **Saving & sharing require sign-in.** Anyone can open the editor and run code,
  but **saving** and **sharing** require an account.
- **Admin.** A user with `role: admin` gets a small dashboard (total users,
  playgrounds, and shared playgrounds) and a sidebar listing **every account's**
  playgrounds (with the owner's name/email). The admin can open any playground
  **read-only** — they can view the files but cannot edit or delete them. Seed an
  admin with `node scripts/seedAdmin.js <email> <password> [name]`.
- **Theme.** A sun/moon toggle in the toolbar switches between dark and light
  mode (persisted in `localStorage`).
- **Sharing.** Saving a playground assigns it a public `shareId`. The share link
  `/<host>/share/<shareId>` is viewable by anyone, no key required. Visitors can
  edit a shared playground freely, but their edits are local — saving creates a
  **new copy** under their own account/owner key, so the original is never
  modified.
- **Storage.** Users and projects are stored in **MongoDB** (via Mongoose). The
  project store (`server/store.js`) keeps a small interface, so it can be swapped
  for another database if needed.

## Security

The preview runs inside `<iframe sandbox="allow-scripts allow-modals">` with **no**
`allow-same-origin`, so user JS runs in an opaque origin: it cannot read this
app's cookies/storage, cannot make credentialed requests to your server, and
cannot navigate the top window. Browser JS has no filesystem access at all, so
there is no way for playground code to read local or server files.

## Run locally

Open two terminals.

**Server**
```bash
cd server
cp .env.example .env      # set MONGODB_URI, JWT_SECRET, and Google OAuth keys
npm install
npm run dev               # http://localhost:4000
```

Required server env vars (see `server/.env.example`):

- `MONGODB_URI` — MongoDB / Atlas connection string.
- `JWT_SECRET` — secret used to sign auth tokens.
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` — Google OAuth web credentials.
- `GOOGLE_REDIRECT_URI` — must **exactly** match an Authorized redirect URI in
  the Google Cloud console. For local dev, add
  `http://localhost:4000/api/auth/google/callback` there.
- `CLIENT_URL` — where to redirect back after Google sign-in (the client app).

**Client**
```bash
cd client
cp .env.example .env      # set VITE_API_URL if the API isn't on :4000
npm install
npm run dev               # http://localhost:5180
```

## Deploy

### Two services (recommended)
- Deploy `server/` as a Node service. Set `PORT`, optionally `CORS_ORIGIN`
  (your client URL) and `DATA_DIR` (a persistent volume so saves survive
  restarts).
- Deploy `client/` as a static site (`npm run build` → `dist/`). Set
  `VITE_API_URL` to the server URL at build time. Ensure SPA fallback so
  `/share/:id` routes to `index.html` (a Netlify `_redirects` file is included;
  for other hosts add an equivalent rewrite).

### Single service
- Build the client (`cd client && npm run build`), then run the server with
  `SERVE_CLIENT=true`. The server will serve `client/dist` and the API together.

## API

Project endpoints are owner-scoped: send either an `Authorization: Bearer <jwt>`
header (signed-in user) or an `x-owner-key` header (anonymous browser key).

| Method | Path                          | Auth          | Description                       |
|--------|-------------------------------|---------------|-----------------------------------|
| POST   | `/api/auth/signup`            | no            | Create an account (email/pass)    |
| POST   | `/api/auth/signin`            | no            | Sign in, returns `{ token, user }`|
| GET    | `/api/auth/me`                | bearer        | Get the current user              |
| GET    | `/api/auth/google`            | no            | Start Google OAuth (redirect)     |
| GET    | `/api/auth/google/callback`   | no            | Google OAuth callback             |
| GET    | `/api/projects?search=`       | owner         | List your saved projects          |
| POST   | `/api/projects`               | owner         | Create a project                  |
| GET    | `/api/projects/:id`           | owner         | Get your project                  |
| PUT    | `/api/projects/:id`           | owner         | Update your project               |
| DELETE | `/api/projects/:id`           | owner         | Delete your project               |
| POST   | `/api/projects/:id/share`     | owner         | Mark a project as shared          |
| GET    | `/api/public/:shareId`        | no            | Get a shared project              |
| GET    | `/api/admin/stats`            | admin         | Dashboard counts                  |
| GET    | `/api/admin/projects`         | admin         | List all projects + owner info    |
| GET    | `/api/admin/projects/:id`     | admin         | View any project (read-only)      |
