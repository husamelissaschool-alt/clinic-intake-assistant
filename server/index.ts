// The server: a small Express app that owns the database and answers the page's requests.
//
// Why have a server at all, when everything runs on one laptop? Because the page in the browser
// must never hold anything secret, and must never be the thing that decides what a user may see.
// The browser asks this server for what it needs and the server decides what to answer. Later
// weeks add AI calls here, keys included, and the browser never sees them.
//
// `npm run dev` starts this server together with the page. `npm run dev:api` starts it alone.
import express from 'express'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { listPatients, openDatabase } from './db.ts'

/** The port the server listens on. Vite forwards /api requests here (see vite.config.ts). */
const PORT = Number(process.env.API_PORT ?? 8787)

const db = openDatabase()
const app = express()
app.use(express.json())

/** A quick way to see that the server is up: open http://localhost:8787/api/health */
app.get('/api/health', (_req, res) => {
  res.json({ ok: true })
})

/** Today's patients with their intake forms. The page calls this once when it opens. */
app.get('/api/patients', (_req, res) => {
  res.json(listPatients(db))
})

// After `npm run build`, the finished page sits in dist/ and this server serves it too, so
// `npm start` gives one address for the whole app. While developing, Vite serves the page
// instead and forwards every /api request here.
const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist')
if (existsSync(dist)) {
  app.use(express.static(dist))
  app.use((_req, res) => {
    res.sendFile(join(dist, 'index.html'))
  })
}

app.listen(PORT, () => {
  console.log(`API listening on http://localhost:${PORT}`)
})
