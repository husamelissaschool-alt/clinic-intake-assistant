# Clinic Intake Assistant

The course app for **Building LLM-Powered Applications** (CSE-X414.22, UC San Diego Extended Studies).
It is a front desk screen for a small clinic. Each week of the course adds one AI feature to it.

**A teaching example with fictional patients. Not a medical product.** Every patient, form, card,
clinic and insurer in this repository is invented. Never load a real ID, a real insurance card or a
real medical form into it.

## This version: Week 3 (A dependable AI call)

- Today's patients on the left, in order of arrival.
- The selected patient's intake form on the right, exactly as the patient filled it in.
- A **Summarize intake** button (Week 2). The page asks our server; the server builds the form
  text, adds the instructions and your Gemini key, calls the model, and a three-line summary
  comes back marked as AI generated.
- A **Settings** panel where you paste your own Gemini key, once (Week 2).
- **New this week:** the call to the model is now dependable. The server puts a **time limit** on
  every attempt, **retries** the failures that may pass (busy, overloaded, timed out) and never the
  ones that will not (a wrong key, a retired model), and gives the nurse a plain message when every
  attempt fails.
- **New this week:** a **Test connection** button in Settings. One tiny real call that proves the
  key and the model name work.
- **New this week:** an **AI usage** panel. Every call to the model is recorded as numbers and a
  label: time, feature, model, tokens in and out, seconds, attempts, outcome. Never the text.

The pattern is still the lesson: **browser to our server to the model**. The key and the
instructions stay on the server. The browser never talks to Google and never holds the key.
Week 3 adds a second rule: **the page sends one request and never retries; the server does the
waiting.**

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

## Test the connection

In **Settings**, under **Model**, click **Test connection**. The server sends one tiny request to
the model with the saved key and the model name, and reports what came back, for example:

> Connected. gemini-3.5-flash-lite answered in 0.8 seconds · 17 tokens in · 1 token out.

If the key is wrong, the model name does not exist, or the provider is down, the same plain
messages as Summarize appear here. Use it after pasting a new key or typing a new model name,
before a patient is waiting.

## When the model does not answer

Every call to the model now has three limits, written together in `server/summarize.ts` next to
the instructions:

| Limit | Value | Why |
|---|---|---|
| Output cap | 1000 tokens | A ceiling on the answer's length, and so on its cost |
| Time limit | 10 seconds per attempt | A call that never answers must not hold the screen |
| Attempts | 3 in all | The first try and at most two more |

When an attempt fails, the server asks two questions (the flowchart is in `server/retry.ts`):
could the same request succeed a moment later, and are there attempts left? Only if both answers
are yes does it wait and try again. The pause is about 1 second before the second attempt and
2 seconds before the third, plus a small random amount.

- **Retried:** busy (429), overloaded (500, 503), our time limit (504), no network.
- **Never retried:** a bad request (400), a refused key (401, 403), a model that does not exist
  (404). Waiting changes nothing about those.

When every attempt fails, the nurse sees one plain sentence and the form stays on screen. The
provider's own error text never reaches the browser; it is logged by the server. The page itself
never retries, so one click is never more than three requests.

## AI usage

The **AI usage** button in the top bar opens today's calls, newest first, with totals: how many
calls, how many tokens in and out, how many failed, how many needed a retry. Each row holds the
time, the feature, the model, the tokens, the seconds the server waited, the attempts and the
outcome. The rows live in a new `ai_calls` table in the same SQLite file.

What is **not** recorded, on purpose: the patient, the form text, the model's answer and the key.
A usage record is numbers and labels, so it can never leak what a patient wrote.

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
  `server/schema.sql` and `server/seed.sql` the first time the server starts. Week 3 adds the
  `ai_calls` table to it on the next start, so a database made in Week 2 keeps working.
- **The model** is a Gemini model with a default named in exactly one file, `server/gemini.ts`.
  Settings shows which one is in use and lets you change it without touching code.

## Test the server without a key

```bash
npm test
```

The tests replace the model with a fake, so they need no key and no network and cost nothing.
That fake exists only in the tests. The running app never uses one.

Week 3 adds tests for the retry rules: a fake model that answers "busy" once is asked again and
the reply says two attempts; a fake that refuses the key is asked exactly once; a fake that times
out three times produces the plain message; and every call leaves one usage record with no text
from the form in it. The pauses are faked too, so the whole suite runs in well under a second.

## Useful commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the page and the server, and restart them when files change |
| `npm run dev:web` / `npm run dev:api` | Start only one of the two |
| `npm test` | Run the server tests with a fake model |
| `npm run db:reset` | Delete the database file and create it again from the seed (stop the server first) |
| `npm run build` | Type-check the page and the server, then bundle the page into `dist/` |
| `npm start` | Serve the built page and the API from one address, <http://localhost:8787> |

## Finding the Week 3 changes

Every file that is new this week starts with the comment `NEW IN WEEK 3`: `server/retry.ts`,
`server/callModel.ts`, `server/usage.ts`, `server/testConnection.ts`, the two new test files, and
`src/features/usage/`. In the files that already existed, each changed region sits between a
`── Week 3 ──` and an `── end Week 3 ──` comment: the adapter's time limit in `server/gemini.ts`,
the limits and the call in `server/summarize.ts`, the two new routes in `server/index.ts`, the
`ai_calls` table in `server/db.ts` and `server/schema.sql`, the Test connection section in
`src/features/settings/`, the attempts on the summary card, and the AI usage button in
`src/App.tsx`. Two files cannot carry such comments: `package.json` (the version number) and this
README.

To see the same changes side by side with the previous version, open the comparison on GitHub:
<https://github.com/husamelissaschool-alt/clinic-intake-assistant/compare/week-2...week-3>.
On your own computer, `git diff week-2 week-3` shows the same thing.

## Finding the Week 2 changes

Every file that is new in Week 2 starts with the comment `NEW IN WEEK 2`. In the files that
already existed, each changed region sits between a `── Week 2 ──` and an `── end Week 2 ──`
comment, so you can see exactly what the week added without reading a diff. Two files cannot
carry such comments: `package.json` gained the `test` script, and this README gained the
paragraphs that mention Week 2.

To see the same changes side by side with the previous version, open the comparison on GitHub:
<https://github.com/husamelissaschool-alt/clinic-intake-assistant/compare/baseline...week-2>.
On your own computer, `git diff baseline week-2` shows the same thing.

## Where things are

| Path | What it holds |
|---|---|
| `src/App.tsx` | The page: patient list on the left, selected patient on the right |
| `src/components/` | The screens |
| `src/lib/` | Loading data from the server, formatting, the shared row types |
| `src/features/summarize/` | Week 2: the button's request and the summary card. Week 3: the card shows the server's seconds and the attempts |
| `src/features/settings/` | The Settings panel. Baseline: the description of this version. Week 2 adds the key and model sections and the two requests. Week 3 adds Test connection |
| `src/features/usage/` | Week 3: the AI usage panel and its one request |
| `src/about.ts` | Which week this is and what the app does, shown at the top of Settings. Each week updates it |
| `server/index.ts` | The server and its routes. Week 3 adds `/api/test-connection` and `/api/usage` |
| `server/db.ts` | The only file that speaks SQL. Week 3 adds the `ai_calls` table and its two functions |
| `server/schema.sql`, `server/seed.sql` | The tables and the six fictional patients |
| `server/summarize.ts` | Week 2: the feature's logic, testable without Express. Week 3: the limits, written beside the call |
| `server/callModel.ts` | Week 3: the dependable call. Time limit, retries, usage record and plain messages, in one place for every feature |
| `server/retry.ts` | Week 3: which failures to retry, and the growing pause between attempts |
| `server/usage.ts` | Week 3: what a usage record holds, the outcome labels and the daily totals |
| `server/testConnection.ts` | Week 3: the Test connection handler |
| `server/formText.ts` | Week 2: the text the model reads, with the identifying details left out |
| `server/gemini.ts` | Week 2: the adapter, the one file with the model name and the provider call. Week 3: the time limit on each attempt |
| `server/settings.ts` | Week 2: where the key and the model name are kept |
| `server/tests/` | The tests, with the fake model. Week 2: `summarize.test.ts`. Week 3: `retry.test.ts`, `testConnection.test.ts` and more cases in the first file |
| `server/data/` | The database file and the settings file. Created by the server, ignored by Git |

## Keys and secrets

The Gemini key is a password that spends money. It lives only in `server/data/settings.json` or
in the `GEMINI_API_KEY` environment variable, and the server reads it when it calls the model.
Nothing the page can see is secret: if a value is in the browser, treat it as public.
