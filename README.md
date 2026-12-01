# Clinic Intake Assistant

The course app for **Building LLM-Powered Applications** (CSE-X414.22, UC San Diego Extended Studies).
It is a front desk screen for a small clinic. Each week of the course adds one AI feature to it.

**A teaching example with fictional patients. Not a medical product.** Every patient, form, card,
clinic and insurer in this repository is invented. Never load a real ID, a real insurance card or a
real medical form into it.

## This version: Baseline (Week 1, no AI yet)

- Today's patients on the left, in order of arrival, each with their record number.
- The selected patient's intake form on the right, exactly as the patient filled it in.
- A **Settings** button that opens a panel saying which version this is and what it does. There is
  nothing to set yet. Week 2 adds its settings under the description.

Everything runs on your own computer. There is no account to create and nothing to sign in to.
This is the starting point: Week 2 adds the first AI feature on top of it.

## Run it

You need [Node.js](https://nodejs.org) 22.13 or newer. Check with `node --version`.

```bash
npm install
npm run dev
```

Open <http://localhost:5173>. The first start creates the database with six fictional patients.

## How it is put together

```
Browser (React page)  ──fetch('/api/...')──▶  Server (Express)  ──SQL──▶  SQLite file
src/                                           server/                     server/data/clinic.sqlite
```

- **The page** is React with Vite and TypeScript, in `src/`. It shows what the server gives it and
  never opens the database itself.
- **The server** is a small Express app in `server/`. It owns the database and answers the page's
  requests. In later weeks it is also where the AI calls happen, keys included, so nothing secret
  ever reaches the browser.
- **The database** is SQLite, which is built into Node.js. It is one file, created from
  `server/schema.sql` and `server/seed.sql` the first time the server starts. Open it with a free
  tool such as DB Browser for SQLite to look at the tables.

`npm run dev` starts the page and the server together. While developing, the page comes from Vite
on port 5173 and every `/api` request is forwarded to the server on port 8787.

## Useful commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the page and the server, and restart them when files change |
| `npm run dev:web` / `npm run dev:api` | Start only one of the two |
| `npm run db:reset` | Delete the database file and create it again from the seed (stop the server first) |
| `npm run build` | Type-check the page and the server, then bundle the page into `dist/` |
| `npm start` | Serve the built page and the API from one address, <http://localhost:8787> |

## Where things are

| Path | What it holds |
|---|---|
| `src/App.tsx` | The page: patient list on the left, selected patient on the right, the Settings button |
| `src/components/` | The top bar, the footer, the logo mark, the list, the header and the form |
| `src/features/settings/` | The Settings panel: the description of this version |
| `src/about.ts` | Which week this is and what the app does, shown at the top of Settings. Each week updates it |
| `src/lib/` | Loading data from the server, formatting, the shared row types |
| `server/index.ts` | The server and its routes |
| `server/db.ts` | The only file that speaks SQL |
| `server/schema.sql` | The two tables |
| `server/seed.sql` | The six fictional patients |
| `server/data/` | The database file. Created on first start, ignored by Git |

## Keys and secrets

This version has none. When a week adds a key, it will live on the server, in a file that Git
ignores, and never in the browser. Any value the page can see is public.
