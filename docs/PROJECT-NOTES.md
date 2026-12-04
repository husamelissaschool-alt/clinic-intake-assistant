# Clinic Intake Assistant: Project Notes for Other Chats

Last updated December 4, 2026 by Husam El-Issa. A live copy of these notes is also at
<https://claude.ai/artifact/7pHyY3uvqXzZNMG6w2X9je>. When one copy changes, change the other.

## What this project is

This is content creation for the course **Building LLM-Powered Applications** (CSE-X414.22,
UC San Diego Extended Studies, Winter 2027), taught by Husam El-Issa. The course teaches one
pattern: a plain web app that gains one AI feature per week, with the model call kept on a
server and every secret kept out of the browser.

The teaching app is the **Clinic Intake Assistant**, a front desk screen for a small, invented
clinic called Harbor Clinic. A nurse sees today's patients on the left and the selected
patient's intake form on the right. Each week of the course adds one AI feature to it.
Students download the week's release from GitHub, run it on their own computer, and build the
same change themselves, by hand or with an AI coding tool.

Every patient, nurse, address, phone number and insurance ID in the app is fictional. The app
is a teaching example, not a medical product, and that disclaimer is printed on screen.

## The architecture, and why it changed on December 1, 2026

The first version of the app used Supabase: a hosted Postgres database, a sign-in screen, and
a Deno Edge Function that called Gemini. Running the Week 2 feature therefore needed a Supabase
account, a project, a nurse login, the Supabase command line tool or Docker, a deployed
function and a secret. That was judged too much for students in Week 2, and sharing one
instructor database with the whole class was rejected because of shared writes and the free
tier pausing.

The app was rebuilt so that **everything runs on the student's own computer with nothing to set
up**:

| Part | What it is | Where |
|---|---|---|
| Page | React 18, Vite 5, TypeScript | `src/` |
| Server | A small Express app, started by the same `npm run dev` | `server/index.ts` |
| Database | SQLite through Node's built-in `node:sqlite` module (Node 22.13+). One file, created from `schema.sql` and `seed.sql` on first start, ignored by Git | `server/db.ts`, `server/data/clinic.sqlite` |
| Model (Week 2) | Gemini, called from the server. The student's own free key, pasted once in a Settings panel and stored by the server in a Git-ignored file. The browser never talks to Google | `server/` (Week 2 files) |
| Prompts (Week 4) | Plain text files, one per version, saved with the code. The page never sends a prompt; it can only pick a saved version through a teaching control in Settings | `server/prompts/`, `server/urgencyVersions.ts` |

Rules that follow from this: no sign-in (a local app has nobody to keep out; sign-in came from
the original bundle, not from the course), no shared database, no fake or canned AI answers in
the running app (a release either has the real feature or no button for it), and only free
tools for students (Node and a Google account for a Gemini key).

The Supabase version still exists in Git history (commit 8099f8f and earlier) and can come back
as an optional late "take it hosted" week.

## Where everything lives

| What | Where |
|---|---|
| Public GitHub repository | <https://github.com/husamelissaschool-alt/clinic-intake-assistant> (account `husamelissaschool-alt`) |
| Branch | `main` only. No other branches. |
| Tags | `baseline` at b37366c, a commit beside `main` (the Week 2 version with the Week 2 files taken out, same look, Settings panel with only the description). `week-2` at 4b38c0b. `week-3` at 1f4a00e, pushed December 2, 2026, with release "Week 3: a dependable AI call" marked Latest. `week-4`: from Week 4 on, Husam creates the tag and the release himself from commands Claude Code gives him; see the state section for whether it exists yet. |
| Releases | <https://github.com/husamelissaschool-alt/clinic-intake-assistant/releases> |
| Compare views | Week 2: <https://github.com/husamelissaschool-alt/clinic-intake-assistant/compare/baseline...week-2>. Week 3: <https://github.com/husamelissaschool-alt/clinic-intake-assistant/compare/week-2...week-3>. Week 4: <https://github.com/husamelissaschool-alt/clinic-intake-assistant/compare/week-3...week-4> (works once the `week-4` tag is pushed) |
| Handoff folder between the content chat and Claude Code | `Course Content\` beside the clone. Its README is the contract: Claude Code reads `For Claude Code\` (requests, briefs, decks as text) and writes only in `From Claude Code\` (plans, demo notes). Nothing from that folder is copied into the repo. The older `course-materials\` folder is superseded by it |
| Local clone on the computer named devsam | `C:\Users\Husam\OneDrive\Documents\Claude\UCSD - Building LLM-Powered Applications - CSE-X414.22\clinic-intake-assistant` |
| The original bundle the repo was cloned from | `clinic-intake-assistant.bundle` in the folder above the clone (the Supabase version) |
| Week 2 demo guide (Claude Doc) | <https://claude.ai/artifact/1KicDBQ3DwKdKQAbaP77Eh> |
| Week 3 demo guide (Claude Doc) | <https://claude.ai/artifact/SajjfLWYgMTvv6VHXHv97K> |
| Week 4 demo guide (Claude Doc) | written December 4, 2026; the link is in the Claude Doc copy of these notes and in `Course Content\From Claude Code\Week04_Demo_Notes_from_Claude_Code.md` |
| These notes (Claude Doc) | <https://claude.ai/artifact/7pHyY3uvqXzZNMG6w2X9je> |
| These notes (in the repo) | `docs/PROJECT-NOTES.md` on `main` |

## How the weekly releases work

The repository holds one line of commits on `main`. Each week of the course gets a Git tag and
a GitHub release with the same name, so students can download that week's code as a zip and
compare any two weeks with `git diff`. The release is the thing students use; the tag is what
the release points at. A release zip is the whole app, seed included: `npm install` and
`npm run dev` are the only steps.

| Week | Tag and release | What it adds |
|---|---|---|
| Baseline | `baseline` | The front desk with no AI: today's patients and the intake form, served from the local SQLite database. |
| Week 2 | `week-2` | A **Summarize intake** button. The page asks the local server; the server builds the form text, adds the instructions and the student's Gemini key, calls `gemini-3.5-flash-lite` and returns a three-line summary marked as AI generated. A Settings panel to save the key and to change the model name when one is retired. Tests with a fake model, `npm test`. |
| Week 3 | `week-3` | **A dependable AI call.** No new AI feature. The server puts a time limit on every attempt (10 s), retries 429/500/503/504 and dropped connections up to 3 attempts with pauses of about 1 s and 2 s plus jitter, never retries 400/401/403/404, and gives a plain message when every attempt fails. A **Test connection** button in Settings. An **AI usage** panel over a new `ai_calls` table (time, feature, model, tokens in/out, seconds, attempts, outcome; never text). 27 tests. |
| Week 4 | `week-4` | **Prompt engineering.** A **Structured intake** button: the model reads the form into named fields (reason for visit, symptoms, medications, allergies) and suggests **urgent**, **soon** or **routine** with a one-sentence reason that quotes the form. Four versions of the prompt as text files in `server/prompts/` (zero-shot, few-shot, reasoning with the reason first and thinking level high, structured output with a JSON schema), a **teaching control** in Settings that picks the version (default 4), four plain checks in code (shape, allowed values, source, size) with three endings, a flag the nurse confirms or sets aside, thinking tokens counted inside tokens out and shown on their own, `npm run try-prompts` over a six-case test set. 59 tests. |
| Week 5 and later | not made yet | Candidates: streaming (Week 5), evaluation (Week 8), a hosted database and sign-in as an optional "take it hosted" week. |

In Week 2 the lesson is the shape, not the feature: browser to our server to the model, with the
key and the instructions on the server. The server sends the model only the form text, which
leaves out the patient's name, contact details and insurance numbers.

## State as of December 1, 2026

**Done.**

- The baseline was rebuilt on the local server with SQLite (see the architecture section) as
  commit 9fce171 and tagged `baseline` again. `npm run build` passes and the page shows the six
  patients from the database in the browser.
- Week 2 was rebuilt on the local server in the commit after it and tagged `week-2` again:
  `POST /api/summarize`, the Gemini adapter, `GET`/`PUT /api/settings`, the Settings panel, and
  nine tests with a fake model (`npm test`). Checked on devsam: build and tests pass; in the
  browser, with no key the button says to add one in Settings, and with a wrong key the message
  says Google did not accept it. A real summary has not been produced on devsam because no real
  key is saved there.
- Later on December 1 the baseline was rebuilt as a side commit beside main (b37366c): the Week 2
  version minus the Week 2 files, so Week 1 and Week 2 share the new look and the diff between the
  tags is exactly the feature. The Settings button and its panel (description of the version, from
  src/about.ts) belong to the baseline; Week 2 adds the key and model sections under it.
- On December 1 the look was redone after a design review: a white top bar with a logo mark instead
  of the blue sidebar, Plus Jakarta Sans from Google Fonts (system font when offline), white cards
  with icon tiles and badge pills, a blue footer with the disclaimer, and the record number shown
  bold next to the name and on the form. The `baseline` release keeps the old look; `week-2` was
  moved to include the new one, and the README says the restyle carries no Week 2 markers.
- The Supabase version (sign-in, Edge Function, Postgres migration) is still in Git history at
  commit 8099f8f and earlier.

- On December 1, 2026 the old tags were deleted on GitHub and the new ones pushed: `baseline`
  at 9fce171 and `week-2` at 209980b. GitHub had turned both releases into drafts; both were
  published again on the new tags with new descriptions, `week-2` marked Latest. Verified
  through the GitHub API. Any clone that fetched the old tags needs `git fetch --tags --force`
  once.
- The Week 2 guide was rewritten for the local-server version, with a by-hand path and an
  AI-tool path, and its diagram redrawn.

**Week 3, December 2, 2026.**

- Built from the Week 3 lecture text (43 slides, "Stack and Setup"), whose slide 41 names the
  demo: Test connection, a time limit with retries, and an AI usage panel. Nothing else was added.
  The lecture itself was left as written; the demo deck claims only what the code does.
- New server files: `retry.ts` (isRetryable, withRetry, the flowchart of slide 29),
  `callModel.ts` (the dependable call: time limit, retries, one usage record per call, plain
  messages; both AI features go through it), `usage.ts` (record type, outcome labels, totals),
  `testConnection.ts`. Changed: `gemini.ts` (AbortSignal timeout → ProviderError 504; fetch
  failure → ProviderError 0), `summarize.ts` (LIMITS constant beside the call; reply carries
  `seconds` and `attempts`), `db.ts` and `schema.sql` (`ai_calls`, created with IF NOT EXISTS on
  every start so a Week 2 database upgrades itself), `index.ts` (`POST /api/test-connection`,
  `GET /api/usage`).
- Page: Test connection section in Settings; `src/features/usage/` panel with the slide 36
  columns and a totals line; the summary card shows the server-measured seconds and "N attempts"
  when more than one; busy text "Reading the form. If the model is busy, the server waits and
  tries again." The page never retries.
- Decisions: retries are shown after the fact (a live "trying again" line needs streaming, which
  is Week 5); the lecture's optional second-model fallback is not built; the time limit is 10 s
  (the lecture names no number); 3 attempts and 1 s / 2 s pauses match slides 27 and 30.
- Committed as 1f4a00e on main, tagged `week-3`, release "Week 3: a dependable AI call" published December 2, 2026 and marked Latest.
- Verified on devsam with a real key: Test connection answered in 0.8 s; a real summary in 0.7 s;
  a wrong model name gave the 404 message on one attempt and a highlighted failed row in the
  usage panel. `npm test` = 27 passing, `npm run build` passes.

**Week 4, December 4, 2026.**

- Built from `Course Content\For Claude Code\Week04_Request_for_Claude_Code.md` and the Week 4
  lecture text, after a plan (`From Claude Code\Week04_Plan_from_Claude_Code.md`) that Husam
  approved. The lecture is the specification; the demo deck claims only what the code does.
- New server files: `intake.ts` (the feature: one call through `callModel`, the checks, three
  endings), `intakeChecks.ts` (parseShape, checkAllowedValues, checkSource, checkSize,
  checkAnswer), `intakeSchema.ts` (the JSON schema and the three labels), `urgencyVersions.ts`
  (the table beside the prompt files), `intakeTestSet.ts` (six cases, labels invented for the
  course and reviewed by the instructor), `tryPrompts.ts`, and `prompts/urgency-1-zero-shot.txt`
  to `urgency-4-structured.txt`. Changed: `gemini.ts` (`thinking_level` in `generation_config`,
  top-level `response_format` with `mime_type: application/json` and the schema, `status:
  incomplete` becomes a 502 error, `total_thought_tokens` added into tokens out and reported as
  `thoughtTokens`), `callModel.ts` (`thinkingLevel`, `responseSchema` in the limits), `usage.ts`
  (four feature names), `settings.ts` (`urgencyPromptVersion`, default 4), `index.ts`
  (`POST /api/intake`; the version in `GET`/`PUT /api/settings`).
- Page: `src/features/intake/` (request and card: fields, flag in the colour of its label,
  Confirm / Set aside kept in page state only, cost line with thinking tokens in brackets, and a
  note when a text version was used); a second button beside Summarize; the teaching control
  select in Settings; Week 4 block in `styles.css`.
- Decisions: the flag is a suggestion and the nurse's decision never leaves the page; versions 1
  to 3 return text and no flag because code cannot check prose; the "If unsure" rule is "choose
  soon"; every prompt tells the model the form is data and not instructions; thinking tokens
  are billed as output, so they are counted inside tokens out everywhere and shown separately on
  the card and in the try-prompts table; the try-prompts run paces calls four seconds apart for
  the free tier.
- Verified on devsam with a real key (model saved there: gemini-3.1-flash-lite): Structured
  intake on Daniel Reyes gave urgent with the fields right and 1145 thinking tokens in 3.5 s;
  version 1 on the same form gave a two-line text answer in 0.7 s with no flag; Confirm shows
  "Confirmed by the nurse"; both rows appear in the AI usage panel. `npm test` = 59 passing,
  `npm run build` passes. The try-prompts table is in the Week 4 demo notes.
- Committed on `main` December 4, 2026. The `week-4` tag and release are Husam's to create (the
  commands are in the Week 4 demo notes); until then the Week 4 compare link does not resolve.
- A small test fix went in as its own commit first: the adapter timeout test keeps Node alive
  during the fake timer, so the suite passes on Node 22 as well as Node 24.

**Open.**

- `week-4` tag and release, by Husam.
- Week 5 content has not been started.

## Rules and conventions every chat must follow

These came from Husam directly and apply to any chat working on this project.

- **Never ask for a GitHub password or token in chat.** If sign-in is needed, let Git or the
  browser open the sign-in page and Husam signs in there.
- **Never force-push. Never change or rewrite a commit.** New work is a new commit on `main`.
  Moving a tag means deleting it and creating it again, never rewriting history. Deleting a tag
  on GitHub is a command Husam runs himself.
- **If a repository already exists and is not empty, stop and ask** before pushing into it.
- **Do not edit project files unless asked.** When asked, make the change as one commit on
  `main` with a message that says why.
- **Every patient is fictional.** Never add real names, IDs, insurance cards or medical forms.
- **Everything students use must be free and local.** No account beyond a Google account for a
  Gemini key, nothing shared between students, nothing hosted.
- **Secrets stay on the server.** A key lives only in the Git-ignored file the server writes, or
  in an environment variable. The browser never holds a key and never calls a provider.
- **No fake AI.** The running app never invents a model answer. Without a key the button says
  to add one in Settings. A fake model exists only inside the tests.
- **No button or link for a feature that does not exist yet.** Add it in the week that builds it.
- **Mark every week's changes in the code.** New files start with `NEW IN WEEK N`; changed
  regions in existing files sit between `── Week N ──` and `── end Week N ──` markers; the
  README gets a *Finding the Week N changes* section.
- **Comment for students.** Every exported function and type has a one-line doc comment, and
  security choices are explained where they happen.
- **Every weekly guide shows two ways to make the week's change**: by hand, file by file with a
  visible check after each step, and with an AI coding tool, as prompts that work in Claude Code,
  Codex, Gemini CLI, Copilot or a chat window. Both end at the same checkpoint, and the release
  tag is the answer key. List free tool options for students who have no paid AI tool.
- **Commit author** is Husam El-Issa with the ucsd.edu address already on the earlier commits.
  Commits made with Claude end with `Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>`.
- **Demo guides** go in a Claude Doc, one per week, in the same shape as the Week 2 guide: what
  the app does, install and run, demo script, new feature, code changes, the two ways to make
  them, checks before tagging.
- **From Week 4 on, Husam creates the tag and the release himself.** Claude Code commits and
  pushes `main`, then gives him the tag and release commands and the release text.
- **The handoff folder is read-only except for `From Claude Code\`.** Nothing in `Course Content\`
  is copied into the repo. Project 1 (`Week04_Project1_Brief.md`) is the students' own work: the
  app must not build it or anything that resembles it.

## Tooling on devsam and the setup already done

- Windows 11, Node.js 24, Git with Git Credential Manager. No `gh` command line tool and no
  Python, so GitHub releases are made through the browser and small file edits through shell
  tools.
- The clone has a local Git setting that pins the GitHub username to `husamelissaschool-alt`,
  because the credential manager also holds a different GitHub account on this machine. Husam
  signed in to GitHub in the Claude desktop app's built-in browser, and that sign-in is what
  pushes and the release pages use.
- A dev server launch configuration exists in the session folder's `.claude/launch.json` (name
  `clinic-dev`). It runs `npm run dev`, which starts both the page and the server, so the app
  can be opened in the built-in browser. Do not set a generic `PORT` variable for it: the server
  reads `API_PORT` and defaults to 8787.
- A Gemini key is saved on devsam in `server/data/settings.json` (Git-ignored). The key must never
  be pasted into a chat and no chat opens that file; Husam enters or removes it in the app's
  Settings panel himself.

To start on another computer: clone the repo from GitHub, run `npm install`, then `npm run dev`.
The README covers the rest.

## A paragraph to paste into another chat

Copy this into any new chat, along with the link to these notes, so it starts with the right
picture:

```
I am creating course content for "Building LLM-Powered Applications" (CSE-X414.22, UC San Diego
Extended Studies, Winter 2027). The teaching app is the Clinic Intake Assistant: a React + Vite +
TypeScript page, a small local Express server, and a SQLite database built into Node, all running
on the student's own computer with nothing to set up. Every patient is fictional. The public repo
is https://github.com/husamelissaschool-alt/clinic-intake-assistant with one branch (main), a tag
and a GitHub release per week (baseline, week-2, week-3, week-4 so far). Each week adds one AI feature; students
download the release and rebuild the change by hand or with an AI coding tool. Read the project
notes at https://claude.ai/artifact/7pHyY3uvqXzZNMG6w2X9je (also docs/PROJECT-NOTES.md in the
repo) before doing anything. Rules: never ask me for a GitHub token, API key or password; never
force-push or rewrite commits; every patient stays fictional; everything students use is free and
local; secrets stay on the server; no fake AI answers; no buttons for features that do not exist
yet; mark each week's changes in the code with the Week N markers described in the notes.
```

When something in this document changes (a new week, a moved tag, a new rule), update both
copies: this file and the Claude Doc.
