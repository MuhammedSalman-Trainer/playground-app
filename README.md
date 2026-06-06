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
└── server/   # Express API (file-based JSON store, no external DB)
```

## How it works

- **No login.** Each browser generates a random "owner key" (stored in
  `localStorage`) that scopes its saved playgrounds. This gives every visitor
  their own private history without an auth system.
- **Sharing.** Saving a playground assigns it a public `shareId`. The share link
  `/<host>/share/<shareId>` is viewable by anyone, no key required. Visitors can
  edit a shared playground freely, but their edits are local — saving creates a
  **new copy** under their own owner key, so the original is never modified.
- **Storage.** Projects are stored in `server/data/projects.json` (created
  automatically). Swap `server/store.js` for a real database later if you want;
  keep the same function signatures.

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
cp .env.example .env      # optional; defaults are fine
npm install
npm run dev               # http://localhost:4000
```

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

| Method | Path                     | Auth (x-owner-key) | Description                |
|--------|--------------------------|--------------------|----------------------------|
| GET    | `/api/projects?search=`  | yes                | List your saved projects   |
| POST   | `/api/projects`          | yes                | Create a project           |
| GET    | `/api/projects/:id`      | yes                | Get your project           |
| PUT    | `/api/projects/:id`      | yes                | Update your project        |
| DELETE | `/api/projects/:id`      | yes                | Delete your project        |
| GET    | `/api/public/:shareId`   | no                 | Get a shared project       |
