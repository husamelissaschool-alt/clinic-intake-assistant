# Clinic Intake Assistant

The course app for **Building LLM-Powered Applications** (CSE-X414.22, UC San Diego Extended Studies).
It is a front desk screen for a small clinic. Each week of the course adds one AI feature to it.

**A teaching example with fictional patients. Not a medical product.** Every patient, form, card,
clinic and insurer in this repository is invented. Never load a real ID, a real insurance card or a
real medical form into it.

## This version: Week 2 (Summarize an intake form)

- Today's patients on the left, in order of arrival.
- The selected patient's intake form on the right, exactly as the patient filled it in.
- **New this week:** a **Summarize intake** button. The page asks our server; the server builds
  the form text, adds the instructions and your Gemini key, calls the model, and a three-line
  summary comes back marked as AI generated.
- **New this week:** a **Settings** panel where you paste your own Gemini key, once.

The pattern is the lesson: **browser to our server to the model**. The key and the instructions
stay on the server. The browser never talks to Google and never holds the key.

Everything runs on your own computer. There is no account to create and nothing to sign in to.
The only thing you need from outside is a free Gemini key.

## Run it

You need [Node.js](https://nodejs.org) 22.13 or newer. Check with `node --version`.

```bash
npm install
npm run dev
```

Open <http://localhost:5173>. The first start creates the database with six fictional patients.

## Add your Gemini key

1. Go to <https://aistudio.google.com/apikey>, sign in with a Google account and create a key.
   The free tier is enough for this course.
2. In the app, click **Settings**, paste the key and click **Save key**.
3. Select a patient and click **Summarize intake**.

The key is stored by the server in `server/data/settings.json`, which Git ignores. The page only
ever learns that a key exists and its last four characters. If you prefer a terminal, setting the
environment variable `GEMINI_API_KEY` before `npm run dev` works too and wins over the saved key.

Until a key is saved, the button is disabled and a note under the patient's name says why. The
app never invents a summary.

## If the model is retired

Models get retired, and the app should not die with them. The Settings panel shows which model
is in use. If the assistant answers "The model … is not available", open Settings, type the name
of a current model from [Google's model list](https://ai.google.dev/gemini-api/docs/models) in
the **Model** field, and save. Nothing else changes: the name is stored next to the key, and
**Use default** puts it back. The default itself is one constant in `server/gemini.ts`. The
environment variable `GEMINI_MODEL` overrides both, for people who prefer a terminal.

## How it is put together

```
Browser (React page)  ──fetch('/api/...')──▶  Server (Express)  ──SQL──▶   SQLite file
src/                                           server/                       server/data/clinic.sqlite
                                                   │
                                                   └──HTTPS, key in a header──▶  Gemini
```

- **The page** is React with Vite and TypeScript, in `src/`. It shows what the server gives it.
  For a summary it sends only the patient's id.
- **The server** is a small Express app in `server/`. It owns the database, the key and the
  instructions. It builds the text the model reads, and that text leaves out the patient's name,
  contact details and insurance numbers.
- **The database** is SQLite, which is built into Node.js. It is one file, created from
  `server/schema.sql` and `server/seed.sql` the first time the server starts.
- **The model** is a Gemini model with a default named in exactly one file, `server/gemini.ts`.
  Settings shows which one is in use and lets you change it without touching code.

## Test the server without a key

```bash
npm test
```

The tests replace the model with a fake, so they need no key and no network and cost nothing.
That fake exists only in the tests. The running app never uses one.

## Useful commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the page and the server, and restart them when files change |
| `npm run dev:web` / `npm run dev:api` | Start only one of the two |
| `npm test` | Run the server tests with a fake model |
| `npm run db:reset` | Delete the database file and create it again from the seed (stop the server first) |
| `npm run build` | Type-check the page and the server, then bundle the page into `dist/` |
| `npm start` | Serve the built page and the API from one address, <http://localhost:8787> |

## Finding the Week 2 changes

Every file that is new this week starts with the comment `NEW IN WEEK 2`. In the files that
already existed, each changed region sits between a `── Week 2 ──` and an `── end Week 2 ──`
comment, so you can see exactly what the week added without reading a diff. Two files cannot
carry such comments: `package.json` gained the `test` script, and this README gained the
paragraphs that mention Week 2.

One thing to know when reading the diff: the look of the app changed after the baseline was
tagged (a white top bar, a footer, a logo mark, new type and colors). Those files carry no Week 2
markers because they are not part of the feature. The markers are the reliable guide to what
Week 2 added.

To see the same changes side by side with the previous version, open the comparison on GitHub:
<https://github.com/husamelissaschool-alt/clinic-intake-assistant/compare/baseline...week-2>.
On your own computer, `git diff baseline week-2` shows the same thing.

## Where things are

| Path | What it holds |
|---|---|
| `src/App.tsx` | The page: patient list on the left, selected patient on the right |
| `src/components/` | The screens |
| `src/lib/` | Loading data from the server, formatting, the shared row types |
| `src/features/summarize/` | Week 2: the button's request and the summary card |
| `src/features/settings/` | Week 2: the Settings panel (about this version, key, model) and its two requests |
| `src/about.ts` | Week 2: which week this is and what the app does, shown at the top of Settings. Each week updates it |
| `server/index.ts` | The server and its routes |
| `server/db.ts` | The only file that speaks SQL |
| `server/schema.sql`, `server/seed.sql` | The two tables and the six fictional patients |
| `server/summarize.ts` | Week 2: the feature's logic, testable without Express |
| `server/formText.ts` | Week 2: the text the model reads, with the identifying details left out |
| `server/gemini.ts` | Week 2: the adapter, the one file with the model name and the provider call |
| `server/settings.ts` | Week 2: where the key and the model name are kept |
| `server/tests/` | Week 2: the tests, with the fake model |
| `server/data/` | The database file and the settings file. Created by the server, ignored by Git |

## Keys and secrets

The Gemini key is a password that spends money. It lives only in `server/data/settings.json` or
in the `GEMINI_API_KEY` environment variable, and the server reads it when it calls the model.
Nothing the page can see is secret: if a value is in the browser, treat it as public.
