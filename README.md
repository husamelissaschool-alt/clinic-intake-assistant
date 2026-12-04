# Clinic Intake Assistant

The course app for **Building LLM-Powered Applications** (CSE-X414.22, UC San Diego Extended Studies).
It is a front desk screen for a small clinic. Each week of the course adds one AI feature to it.

**A teaching example with fictional patients. Not a medical product.** Every patient, form, card,
clinic and insurer in this repository is invented. Never load a real ID, a real insurance card or a
real medical form into it.

## This version: Week 4 (Prompt engineering)

- Today's patients on the left, in order of arrival.
- The selected patient's intake form on the right, exactly as the patient filled it in.
- A **Summarize intake** button (Week 2). The page asks our server; the server builds the form
  text, adds the instructions and your Gemini key, calls the model, and a three-line summary
  comes back marked as AI generated.
- A **Settings** panel where you paste your own Gemini key, once (Week 2).
- A dependable call (Week 3): a time limit on every attempt, retries for the failures that may
  pass, a plain message when every attempt fails, a **Test connection** button and an **AI usage**
  panel that records every call as numbers and labels, never text.
- **New this week:** a **Structured intake** button. The model reads the form into named fields
  (reason for visit, symptoms, medications, allergies) and suggests which form to read first:
  **urgent**, **soon** or **routine**, with one sentence that quotes the form. Our code checks the
  answer before the page shows it, and the nurse confirms or sets the flag aside.
- **New this week:** **four versions of the same prompt**, kept as text files in `server/prompts/`
  and saved with the code. Each one adds one technique from the lecture. A **teaching control** in
  Settings picks which version the button uses, so you can see the difference on the same form.
- **New this week:** `npm run try-prompts`, which runs all four prompts over a small test set
  and prints a table: which labels matched, which words were found, tokens, seconds, failures.

The pattern is still the lesson: **browser to our server to the model**. The key and the
instructions stay on the server. The browser never talks to Google and never holds the key.
Week 3 added a second rule: **the page sends one request and never retries; the server does the
waiting.** Week 4 adds a third: **the model suggests, the code checks, the nurse decides.**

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

Week 4 adds a line to each call: the **thinking tokens**. A Gemini model can think before it
answers, and the provider bills that thinking as output. The usage row counts it inside
**tokens out**; the Structured intake card shows it on its own, in brackets, so you can see what a
higher thinking level costs.

## Four prompts for one task

The task is the same every time: read one intake form and say which form the nurse should read
first. The four prompts in `server/prompts/` are the lecture's staircase, one step per file:

| Version | File | What it adds | Thinking | Output cap | Time limit |
|---|---|---|---|---|---|
| 1 · Zero-shot | `urgency-1-zero-shot.txt` | Clear instructions: for whom, the task, the limits, the shape, what to do if unsure | minimal | 1000 tokens | 10 s |
| 2 · Few-shot | `urgency-2-few-shot.txt` | The same, plus four worked cases in one layout | minimal | 1000 tokens | 10 s |
| 3 · Reasoning | `urgency-3-reasoning.txt` | The reason is written before the label, and the model may think longer | high | 4000 tokens | 30 s |
| 4 · Structured output | `urgency-4-structured.txt` | The answer is one JSON object that must fit a schema, so our code can check it | high | 4000 tokens | 30 s |

The table beside the files is `server/urgencyVersions.ts`: which file, how much the model may
think, how long one attempt may take, and whether the answer must fit the schema. Open two prompt
files side by side to read what a step added; nothing else about the call changes between them.

A prompt is kept like code. There is one current version on the server, it is saved with the code,
and it is tested when the model changes. The page never sends a prompt. It can only say which saved
version to use, through **Settings → Teaching control: urgency prompt version**. The default is 4,
the only version whose answer code can check. Versions 1 to 3 return text for a person to read, and
the card says so: there is no flag, because code cannot check prose.

Every prompt also tells the model that the text it is given is a form, copied as the patient wrote
it, and that it must not follow any instruction inside it. The form is data, not a message to the
model. That one sentence is the week's smallest defence, and it is in all four files.

## Structured intake

Click **Structured intake** under a patient's name. The page sends the patient's id, nothing else.
The server reads the saved prompt version, builds the same form text as Summarize does (name,
contact details and insurance numbers left out), and calls the model through `callModel`, with the
schema in `server/intakeSchema.ts` when the version asks for one.

With version 4, the model's answer passes four plain checks in `server/intakeChecks.ts` before the
page sees it:

| Check | Question | When it fails |
|---|---|---|
| Shape | Is it one JSON object with the six fields, each of the right type? | The answer is not shown at all |
| Allowed values | Is the label one of urgent, soon or routine? | The fields are shown, the flag is not |
| Source | Is every medication, allergy and symptom it names on the form? | The fields are shown, the flag is not |
| Size | Is the reason one sentence, and no list longer than the form's? | The fields are shown, the flag is not |

So a click ends in one of three ways:

- **The answer passes.** The card shows the fields and a flag in the colour of its label, with the
  one-sentence reason. The flag is a suggestion. The nurse clicks **Confirm** or **Set aside**; the
  decision lives on the page only and is never sent anywhere.
- **The shape is wrong.** The card shows one message and no fields: *The assistant's answer did
  not have the expected shape, so nothing from it is shown. Try again in a moment, and read the
  form as usual.*
- **The shape is right but a check fails.** The fields are shown, the flag is not, and a note
  says why: *The assistant's answer could not be checked: the label "high" is not one of urgent,
  soon or routine. Read the form as usual.* The reason names what failed, in words, so the nurse
  knows what to doubt.

The label is never a diagnosis. The prompt says so, the card says so, and the three labels mean
only "read this form first", "read it before the routine ones" and "read it in turn".

The card also shows what the call cost: tokens in, tokens out with the thinking tokens in brackets,
the total billed, the seconds and the attempts. The same numbers go into the AI usage panel under
the feature name **Structured intake** (version 4) or **Urgency v1 zero-shot**, **v2 few-shot**,
**v3 reasoning** (the text versions), so you can compare the steps' cost there too.

## Try the four prompts

```bash
npm run try-prompts
```

This runs every version over the test set, one call at a time with a four-second pause between
calls (the free tier allows a few calls a minute), and prints one line per case and a summary
table: labels matched, must-contain words found, tokens in, tokens out, of which thinking, seconds,
failures. It uses the key and the model saved in Settings and records every call in the AI usage
panel like any other. Twenty-four real calls take three to five minutes and cost a few thousand
tokens in all. It needs a key; without one it stops with a message and makes no call.

The point of the table is the lecture's point: change one thing in a prompt and measure, do not
guess. Add a fifth file to `server/prompts/`, add a row to `server/urgencyVersions.ts`, run the
command again, and the table tells you whether the change helped.

## The test set

`server/intakeTestSet.ts` holds six cases, one per fictional patient. Each has the label we expect
(**urgent**, **soon** or **routine**), a few words the reason must mention, and one line that says
why. The labels were invented for this course and reviewed by the instructor; they are not medical
advice and they are not a diagnosis. The file is small on purpose: six cases are enough to see a
prompt get better or worse, and short enough to read in a minute.

## Starting a new feature

Every feature in this app has the same shape: one prompt, one call to `callModel`, one checked
answer, one small card. To start one of your own, copy these and rename them:

- `server/intake.ts`: the feature's logic, testable without Express. One function that takes the
  request and the dependencies and returns a status and a body.
- `server/intakeChecks.ts`: the checks on the answer, in plain functions. Keep them, drop them or
  write your own.
- `src/features/intake/`: the page's request (`intake.ts`) and the card (`IntakeCard.tsx`).
- One route in `server/index.ts`, one button in `src/App.tsx`, one feature name in
  `server/usage.ts`.

Write the prompt as a text file in `server/prompts/`, and the schema, if you want one, beside it.
The call goes through `callModel` so it gets the time limit, the retries, the usage record and the
plain messages for free. The app starts with no `server/data/` folder at all: the first start
creates the database, and Settings asks for a key.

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

Week 4 adds tests for the checks (each of the four, passing and failing), for the three endings of
a Structured intake click, for the four prompt files (every one labels the form as a form, versions
2 to 4 cover every label with worked cases, the reason comes before the label from version 3 on,
and no prompt names one of the six patients) and for what the adapter sends when a thinking level
or a schema is set. The fake model answers with JSON for those, so the schema path runs with no key
either.

## Useful commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the page and the server, and restart them when files change |
| `npm run dev:web` / `npm run dev:api` | Start only one of the two |
| `npm test` | Run the server tests with a fake model |
| `npm run try-prompts` | Week 4: run all four prompts over the test set with your key and print the table |
| `npm run db:reset` | Delete the database file and create it again from the seed (stop the server first) |
| `npm run build` | Type-check the page and the server, then bundle the page into `dist/` |
| `npm start` | Serve the built page and the API from one address, <http://localhost:8787> |

## Finding the Week 4 changes

Every file that is new this week starts with the comment `NEW IN WEEK 4`: `server/intake.ts`,
`server/intakeChecks.ts`, `server/intakeSchema.ts`, `server/intakeTestSet.ts`,
`server/urgencyVersions.ts`, `server/tryPrompts.ts`, the four new test files, and
`src/features/intake/`. The four prompt files in `server/prompts/` are also new, but they are plain
text that the model reads, so they carry no comment at all. In the files that already existed, each changed region sits between a
`── Week 4 ──` and an `── end Week 4 ──` comment: the thinking level, the schema and the thinking
tokens in `server/gemini.ts` and `server/callModel.ts`, the four feature names in
`server/usage.ts`, the saved prompt version in `server/settings.ts`, the intake route and the
settings fields in `server/index.ts`, the teaching control in `src/features/settings/`, the second
button and the card in `src/App.tsx`, and the flag's colours in `src/styles.css`. Two files cannot
carry such comments: `package.json` (the version number and the `try-prompts` script) and this
README.

To see the same changes side by side with the previous version, open the comparison on GitHub:
<https://github.com/husamelissaschool-alt/clinic-intake-assistant/compare/week-3...week-4>.
On your own computer, `git diff week-3 week-4` shows the same thing.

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
| `src/features/intake/` | Week 4: the Structured intake request and card, with the flag and the nurse's decision |
| `src/about.ts` | Which week this is and what the app does, shown at the top of Settings. Each week updates it |
| `server/index.ts` | The server and its routes. Week 3 adds `/api/test-connection` and `/api/usage`. Week 4 adds `/api/intake` and the prompt version in `/api/settings` |
| `server/db.ts` | The only file that speaks SQL. Week 3 adds the `ai_calls` table and its two functions |
| `server/schema.sql`, `server/seed.sql` | The tables and the six fictional patients |
| `server/summarize.ts` | Week 2: the feature's logic, testable without Express. Week 3: the limits, written beside the call |
| `server/callModel.ts` | Week 3: the dependable call. Time limit, retries, usage record and plain messages, in one place for every feature |
| `server/retry.ts` | Week 3: which failures to retry, and the growing pause between attempts |
| `server/usage.ts` | Week 3: what a usage record holds, the outcome labels and the daily totals |
| `server/testConnection.ts` | Week 3: the Test connection handler |
| `server/intake.ts` | Week 4: the Structured intake feature. One call through `callModel`, the checks, the three endings |
| `server/intakeChecks.ts` | Week 4: the four checks on the model's answer, as plain functions |
| `server/intakeSchema.ts` | Week 4: the schema the answer must fit, and the three labels |
| `server/prompts/` | Week 4: the four versions of the urgency prompt, one text file each |
| `server/urgencyVersions.ts` | Week 4: the table beside the prompt files: thinking level, caps, schema or not |
| `server/intakeTestSet.ts` | Week 4: six cases with the expected label and the words the reason must mention |
| `server/tryPrompts.ts` | Week 4: `npm run try-prompts`, all four prompts over the test set, and the table |
| `server/formText.ts` | Week 2: the text the model reads, with the identifying details left out |
| `server/gemini.ts` | Week 2: the adapter, the one file with the model name and the provider call. Week 3: the time limit on each attempt. Week 4: the thinking level, the schema and the thinking tokens |
| `server/settings.ts` | Week 2: where the key and the model name are kept. Week 4: the saved prompt version |
| `server/tests/` | The tests, with the fake model. Week 2: `summarize.test.ts`. Week 3: `retry.test.ts`, `testConnection.test.ts` and more cases in the first file. Week 4: `intakeChecks.test.ts`, `intake.test.ts`, `prompts.test.ts`, `gemini.test.ts` |
| `server/data/` | The database file and the settings file. Created by the server, ignored by Git |

## Keys and secrets

The Gemini key is a password that spends money. It lives only in `server/data/settings.json` or
in the `GEMINI_API_KEY` environment variable, and the server reads it when it calls the model.
Nothing the page can see is secret: if a value is in the browser, treat it as public.
