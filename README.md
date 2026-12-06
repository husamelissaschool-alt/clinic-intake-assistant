# Clinic Intake Assistant

The course app for **Building LLM-Powered Applications** (CSE-X414.22, UC San Diego Extended Studies).
It is a front desk screen for a small clinic. Each week of the course adds one AI feature to it.

**A teaching example with fictional patients. Not a medical product.** Every patient, form, scan,
clinic and insurer in this repository is invented. Never load a real ID, a real insurance card or a
real medical form into it.

## This version: Week 3 (a dependable AI call)

No new feature this week. The one AI feature, **Summarize intake** from Week 2, is made safe to
lean on, and the app gains two ways to see how it is doing. Everything from Week 1 is still here
and unchanged: the twelve patients in order of arrival, the forty-field intake form with its visit
tabs and scans, **New patient** and **Upload scan**.

What Week 2 added, still here:

- **Summarize intake**, beside **Show scan** above the form, asks the server for the four lines a
  nurse reads before calling the patient in: why they are here, their medications and allergies,
  the history that matters today, and what else to know before calling them in. The answer appears
  in an **Assistant summary** card above the form, marked **AI generated**. Each visit has its own
  summary, and nothing the model writes is saved.
- **Settings** holds your Gemini API key and the model name, kept by the server in
  `server/data/settings.json`, a file Git ignores. The page only ever sees the key's last four
  characters. The top bar says **Key saved** or **No Gemini key saved**.

What Week 3 adds:

- **A time limit.** One attempt may take ten seconds. A call that never answers no longer holds the
  nurse's screen; it becomes a plain message.
- **Retries, in one place.** The server retries the failures that may pass (busy, overloaded, a
  timeout, no network), with a pause that doubles each time, and never the ones that will not (a
  refused key, an unknown model). The page sends one request and never retries, so one click is
  never nine requests. A retry that worked shows up only as "2 attempts" under the summary.
- **A plain message for every failure.** The provider's own error text stays on the server. The
  nurse sees one sentence that says what to do, with the attempt count when it matters.
- **Test connection** in Settings: one tiny real call that proves the key and the model name work,
  reported as a sentence with the model, the tokens, the seconds and the attempts.
- **AI usage** in the top bar: today's calls as a table, newest first, with the totals above it.
  Time, feature, model, tokens in and out, seconds, attempts, outcome. Numbers and labels only:
  the text that was sent and the answer that came back are never recorded.

### The pattern of the week

```
Browser ── POST /api/summarize { formId } ──▶ our server ── the form as text + instructions + key ──▶ Gemini
        ◀── { summary, usage, seconds, attempts } ──      ◀── four lines + token counts, or a failure ──
                                                  │
                                                  ├── waits at most 10 s per attempt, retries up to 3 times
                                                  └── writes one row to ai_calls, win or lose
```

The browser sends the visit's id and nothing else. The server looks the form up, turns it into
plain text **without** the patient's name, date of birth, phone, email, address, emergency contact,
insurance, doctor or pharmacy (`server/formText.ts`), adds the instructions and the limits
(`server/summarize.ts`) and the key (`server/settings.ts`), and makes the call through
`server/callModel.ts`, which owns the waiting: the time limit, the retries (`server/retry.ts`),
the usage record (`server/usage.ts`) and the plain message for each failure. The adapter
(`server/gemini.ts`) sends one request. Only the text, the counts, the seconds and the attempts
come back to the browser.

### Get a key

Summarize needs a Gemini key of your own. Get a free one at <https://aistudio.google.com/apikey>
with a Google account, open **Settings** in the app, paste it and click **Save**. The free tier is
enough for a class: a summary costs a few hundred tokens. If the app says the model is not
available, type the name of a current model from [Google's model list](https://ai.google.dev/gemini-api/docs/models)
in the same panel. Pick one that the [pricing page](https://ai.google.dev/gemini-api/docs/pricing)
lists as free of charge.

## Run it

You need [Node.js](https://nodejs.org) 22.13 or newer. Check with `node --version`.

```bash
npm install
npm run dev
```

Open <http://localhost:5173>. The first start creates `server/data/clinic.sqlite` with the twelve
fictional patients and their twenty-five forms. If the folder already holds a database from an
earlier version of the app, the server sets it aside as `clinic.sqlite.before-<date>` and creates
a new one; nothing is deleted.

## The paper form and the scans

Harbor Clinic's patients fill in one printed page. The app ships with:

| What | Where |
|---|---|
| The blank form, to print and fill in | `public/paper/intake-form-blank.png` (the **Blank paper form** link in the app) |
| One scan of today's form for each of the twelve patients | `server/scans/fixtures/` |
| Two walk-in patients who are not in the database yet, for the **New patient** demo | `public/paper/walk-in-omar-haddad.jpg`, `public/paper/walk-in-linda-park.jpg` |

Each patient "writes" in a different hand and the page went through the scanner a little crooked.
Three scans are deliberately imperfect, the way real forms are: Tom Whitfield crossed out a word,
the bottom of James Carter's page is cut off through the signature line, and Kevin Doyle left most
of the form blank. The nurse's section at the bottom is in another hand and a blue pen.

The program that draws the form and the scans is in `tools/paper-form/`, with its own README. You
never need to run it; the pictures are in the repository.

## Add a walk-in

1. Click **New patient**.
2. Click **Upload scan** and choose `public/paper/walk-in-omar-haddad.jpg` (or take a photo of a
   form you filled in). The scan appears beside the empty form.
3. Type what the patient wrote. Six fields are required: first name, last name, date of birth,
   sex, reason for visit and the arrival time. Everything else may stay blank, as on paper.
4. Click **Save patient**. The notice says, for example, *Omar Haddad was added as record
   004-230*, and the patient is selected with the scan beside the form.

A scan can be a JPEG, PNG or WebP picture or a PDF, up to 20 MB. Uploads are kept in
`server/data/scans/uploads/`, next to the database and like it ignored by Git.

## How it is put together

```
Browser (React page)  ──fetch('/api/...')──▶  Server (Express)  ──SQL──▶  SQLite file
src/                                           server/                      server/data/clinic.sqlite
                                                   │
                                                   ├──reads──▶  server/scans/fixtures/   (the twelve scans)
                                                   │            server/data/scans/uploads/ (yours)
                                                   │
                                                   └──POST, with your key──▶  Gemini   (Week 2)
```

- **The page** is React with Vite and TypeScript, in `src/`. It shows what the server gives it and
  sends back only what the nurse typed, the scan as a file, and the id of a visit to summarize.
- **The server** is a small Express app in `server/`. It owns the database, the scan files, the
  key and the instructions, and it is the only thing that talks to the model.
- **The database** is SQLite, built into Node.js. It is one file, created from `server/schema.sql`
  and filled from `server/seed.ts` the first time the server starts. Three tables: `patients`,
  `intake_forms` (one row per visit, with the checkbox lists stored as JSON text) and, from
  Week 3, `ai_calls` (one row per model call, numbers and labels only). A database made in
  Week 2 gains the new table on the next start; nothing needs resetting.
- **The model** is Gemini, through Google's Interactions API, with the key you saved. One request
  per click, nothing stored on Google's side (`store: false`), and the response read for its text
  and token counts only.

The server has nine routes:

| Route | What it does |
|---|---|
| `GET /api/health` | Says the server is up |
| `GET /api/patients` | Every patient with every visit, newest visit first |
| `POST /api/patients` | Saves a new patient and today's form, with the scan if one was attached. Answers `201` with the patient, or `400` with one sentence that names what is wrong |
| `GET /api/scans/:formId` | The scan of one visit, as the picture or PDF it was |
| `GET /api/settings` | Week 2. The model in use and whether a key is saved, with its last four characters. Never the key |
| `PUT /api/settings` | Week 2. Saves a key, a model name, or both. An empty string removes the saved value |
| `POST /api/summarize` | Week 2. Takes `{ formId }`, answers `{ summary, usage, seconds, attempts }`, or a plain sentence with `400`, `401`, `404`, `429`, `502`, `503` or `504` |
| `POST /api/test-connection` | Week 3. One tiny real call. Answers `{ model, usage, seconds, attempts }`, never the model's text |
| `GET /api/usage` | Week 3. Today's call records, newest first, with the totals |

## Test it

```bash
npm test
```

Thirty-five tests, no network and no key, in under a second. The eight from Week 1 cover the
database and the checks on a new patient. The Week 2 tests cover Summarize with a fake model and a
fake patient: the handler sends the server's instructions and the form text and returns only what
the page needs; the form text carries the form and not the person; bad input and an unknown visit
are refused before the model is called; without a key there is no call; the provider's error text
never reaches the browser; the model name has three layers; the settings file keeps the key and
the page only ever learns a hint; the adapter sends the key in a header and turns storage off.

Week 3 adds eighteen: the retry flowchart box by box (which failures are worth a retry, the pause
that doubles, two attempts for a 429 then a success, giving up after three, no pause for a refused
key), the usage labels and totals, the Summarize handler retrying a 429 and a timeout and giving a
plain message when the attempts are used up, one usage row per call without any text from the
form, no row for a request refused before the call, the adapter's 504 and status 0, and the Test
connection handler. The tests hand the retry code a fake sleep, so a test of a two-second pause
takes a millisecond. The fake model exists only in the tests. The running app never invents an answer.

## Useful commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the page and the server, and restart them when files change |
| `npm run dev:web` / `npm run dev:api` | Start only one of the two |
| `npm test` | Run the server tests |
| `npm run db:reset` | Delete the database file and create it again from the seed (stop the server first) |
| `npm run build` | Type-check the page and the server, then bundle the page into `dist/` |
| `npm start` | Serve the built page and the API from one address, <http://localhost:8787> |

## Finding the Week N changes

Every file that is new in a week starts with the comment `NEW IN WEEK N`, and in the files that
already existed each changed region sits between a `── Week N ──` and an `── end Week N ──`
comment, so you can see exactly what the week added without reading a diff. Two files cannot carry
such comments: `package.json` and this README.

**Week 2** is the first week with changes to find.

- New files: `server/gemini.ts`, `server/settings.ts`, `server/formText.ts`, `server/summarize.ts`,
  `server/tests/summarize.test.ts`, `src/features/summarize/SummaryCard.tsx`,
  `src/features/summarize/summarize.ts`, `src/features/settings/settings.ts`.
- Marked regions in: `server/index.ts` (three routes), `src/App.tsx` (the button, the card, the
  key status), `src/features/settings/SettingsPanel.tsx` (the key and model fields),
  `src/styles.css`. `src/about.ts` is rewritten each week.

**Week 3.**

- New files: `server/callModel.ts`, `server/retry.ts`, `server/usage.ts`, `server/testConnection.ts`,
  `server/tests/retry.test.ts`, `server/tests/testConnection.test.ts`,
  `src/features/usage/UsagePanel.tsx`, `src/features/usage/usage.ts`.
- Marked regions in: `server/gemini.ts` (the time limit, the dropped connection),
  `server/summarize.ts` (the limits, the call through callModel), `server/index.ts` (two routes,
  the shared `generate`), `server/db.ts` and `server/schema.sql` (the `ai_calls` table),
  `server/tests/summarize.test.ts`, `src/App.tsx` (the AI usage button and panel),
  `src/features/settings/SettingsPanel.tsx` and `settings.ts` (Test connection),
  `src/features/summarize/SummaryCard.tsx` and `summarize.ts` (seconds and attempts from the
  server), `src/styles.css`.

Each week also gets a Git tag and a GitHub release with the same name (`baseline`, `week-2`,
`week-3`, and so on). To see one week's changes side by side with the previous one, open the
comparison on GitHub, for example
<https://github.com/husamelissaschool-alt/clinic-intake-assistant/compare/baseline...week-2>,
or run `git diff baseline week-2` on your own computer.

## Where things are

| Path | What it holds |
|---|---|
| `src/App.tsx` | The page: the list on the left, the selected patient or the New patient screen on the right |
| `src/components/` | The screens: the list, the patient header, the visit tabs, the read-only form, the scan pane, the top bar and footer |
| `src/features/newPatient/` | The New patient editor and its draft |
| `src/features/settings/` | The Settings panel: the description of this version, and from Week 2 the key and model fields with their requests to the server |
| `src/features/summarize/` | Week 2. The Summarize request and the Assistant summary card |
| `src/features/usage/` | Week 3. The AI usage panel and its request |
| `src/lib/` | Loading and saving through the server, the row types, the form's checkbox lists, the clinic day, formatting |
| `src/about.ts` | Which week this is and what the app does, shown at the top of Settings. Each week updates it |
| `server/index.ts` | The server and its nine routes |
| `server/db.ts` | The only file that speaks SQL |
| `server/schema.sql`, `server/seed.ts` | The three tables, and the twelve fictional patients with their twenty-five forms |
| `server/newPatient.ts` | The checks on what the page sends when a patient is saved |
| `server/scans.ts` | Where scan files live, which kinds are allowed, and saving an upload |
| `server/gemini.ts` | Week 2. The adapter: the one file that knows the provider, the model and the request shape |
| `server/settings.ts` | Week 2. The saved key and model name, read from the settings file or the environment |
| `server/formText.ts` | Week 2. The form as the text the model reads, with the identifying details left out |
| `server/summarize.ts` | Week 2. The Summarize handler: the instructions, the checks, and from Week 3 the limits beside the call |
| `server/callModel.ts` | Week 3. The dependable call every feature goes through: time limit, retries, one usage record, a plain message per failure |
| `server/retry.ts` | Week 3. Which failures are worth a retry, and the pause that doubles |
| `server/usage.ts` | Week 3. What a usage record holds and what it never holds, the outcome labels, the daily totals |
| `server/testConnection.ts` | Week 3. The Test connection handler |
| `server/scans/fixtures/` | The twelve scans that ship with the app |
| `server/tests/` | The tests, `npm test` |
| `server/data/` | The database file, uploaded scans and, from Week 2, `settings.json` with your key. Created by the server, ignored by Git |
| `public/paper/` | The blank paper form and the two walk-in scans |
| `tools/paper-form/` | The program that draws the paper form and the scans, with its own README |

## What the later weeks add

One AI feature a week, each one something the nurse cannot get from the typed data alone: a review
of the whole form with a flag and a reason (Week 4), a chat about the patient (Week 5), answers
from the clinic's own documents (Week 6), the model reading the scan into the form and calling
tools (Week 7), scoring it all (Week 8) and guardrails (Week 9). Every one of them goes through the
same dependable call, so each new feature is one more row in the usage table. The pattern never
changes: **browser to our server to the model.** The key and the instructions stay on the server;
the browser never talks to the model and never holds the key.
