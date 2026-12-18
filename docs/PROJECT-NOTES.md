# Clinic Intake Assistant: Project Notes for Other Chats

Last updated December 17, 2026 by Husam El-Issa. A live copy of these notes is also at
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
| Database | SQLite through Node's built-in `node:sqlite` module (Node 22.13+). One file, created from `schema.sql` and filled from `seed.ts` on first start, ignored by Git. Four tables: `patients`, `intake_forms` (one row per visit; checkbox lists as JSON text; `scan_file` names the scan), `ai_calls` (Week 3) and `chat_messages` (Week 5) | `server/db.ts`, `server/data/clinic.sqlite` |
| Scans (since December 5, 2026) | Pictures or PDFs of the filled paper form, sent by the page as base64 inside the JSON body of `POST /api/patients`, served by `GET /api/scans/:formId`. The twelve that ship with the app are committed; uploads are ignored by Git | `server/scans.ts`, `server/scans/fixtures/`, `server/data/scans/uploads/` |
| Model (Week 2) | Gemini, called from the server through the Interactions API. The student's own free key, pasted once in a Settings panel and stored by the server in a Git-ignored file. The browser never talks to Google | `server/gemini.ts`, `settings.ts`, `formText.ts`, `summarize.ts` |
| The dependable call (Week 3) | Every AI feature calls the model through one function: time limit per attempt, retries for the failures that may pass, one row in the `ai_calls` table per call, a plain message per failure | `server/callModel.ts`, `retry.ts`, `usage.ts`, `testConnection.ts` |
| Prompts (Week 4) | Plain text files, one per version, saved with the code. The page never sends a prompt; it can only pick a saved version through a teaching control in Settings | `server/prompts/`, `server/reviewVersions.ts` |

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
| Tags | `baseline` at 42b95ba, `week-2` at 029bd39, `week-3` at 3472d8a: the rebuilt versions, moved there on December 7, 2026 (the old tags were deleted on GitHub and pushed again; no commit changed, no force-push). The three releases were republished on the moved tags the same day, `week-3` marked Latest. `week-4` at 9826c6a, created by Claude Code on December 8, 2026 with its release **Week 4: Intake review**, marked Latest. Claude Code creates each week's tag and release once Husam has approved the build. |
| Releases | <https://github.com/husamelissaschool-alt/clinic-intake-assistant/releases> |
| Compare views | Week 2: <https://github.com/husamelissaschool-alt/clinic-intake-assistant/compare/baseline...week-2>. Week 3: <https://github.com/husamelissaschool-alt/clinic-intake-assistant/compare/week-2...week-3>. Week 4: <https://github.com/husamelissaschool-alt/clinic-intake-assistant/compare/week-3...week-4> |
| Handoff folder between the content chat and Claude Code | `Course Content\` beside the clone. Its README is the contract: Claude Code reads `For Claude Code\` (requests, briefs, decks as text) and writes only in `From Claude Code\` (plans, demo notes). Nothing from that folder is copied into the repo. The older `course-materials\` folder is superseded by it |
| Local clone on the computer named devsam | `C:\Users\Husam\OneDrive\Documents\Claude\UCSD - Building LLM-Powered Applications - CSE-X414.22\clinic-intake-assistant` |
| The original bundle the repo was cloned from | `clinic-intake-assistant.bundle` in the folder above the clone (the Supabase version) |
| Week 2 demo guide (Claude Doc) | <https://claude.ai/artifact/1KicDBQ3DwKdKQAbaP77Eh> |
| Week 3 demo guide (Claude Doc) | <https://claude.ai/artifact/SajjfLWYgMTvv6VHXHv97K> |
| Week 4 student guide (Claude Doc) | <https://claude.ai/artifact/NkrR3QYsJRqLHqNDJ8X4cf> (December 13, 2026; the December 4 guide describes Structured intake and is superseded) |
| Week 5 student guide (Claude Doc) | <https://claude.ai/artifact/4fnUajJCUozTHQUfeukMzu> |
| These notes (Claude Doc) | <https://claude.ai/artifact/7pHyY3uvqXzZNMG6w2X9je> |
| These notes (in the repo) | `docs/PROJECT-NOTES.md` on `main` |

## How the weekly releases work

The repository holds one line of commits on `main`. Each week of the course gets a Git tag and
a GitHub release with the same name, so students can download that week's code as a zip and
compare any two weeks with `git diff`. The release is the thing students use; the tag is what
the release points at. A release zip is the whole app, seed included: `npm install` and
`npm run dev` are the only steps.

On December 5, 2026 the app was redirected (see the December 5 state): the baseline was rebuilt,
Weeks 2 and 3 were rebuilt on it the same day, and Week 4 is next. The rows for Weeks 1 to 3
describe the rebuilt versions, which the three tags point at since December 7, 2026. The Week 4 row describes Intake review, built on them on December 7, 2026.
The roadmap file in the handoff folder is the plan for all nine weeks.

| Week | Tag and release | What it adds |
|---|---|---|
| Week 1 | `baseline` | **The front desk, no AI.** Rebuilt December 5, 2026: twelve patients with up to two earlier visits each (visit tabs), an intake form of about forty fields in eleven sections, **New patient** (the same form, empty; Save gives the record number), **Upload scan** (a picture or PDF of the filled paper form shown beside the empty form and saved with the visit), **Show scan** on every visit that has one, a printable blank paper form, twelve scan fixtures (three deliberately imperfect) and two walk-in scans for the demo (a third from Week 7). Settings holds only the description. 8 tests. The version at the current `baseline` tag is the older six-patient one. |
| Week 2 | `week-2` | A **Summarize intake** button. Rebuilt December 5, 2026 on the forty-field form: the page sends the visit's id; the server builds the form text without the name, date of birth, contact details, insurance, doctor or pharmacy, adds the instructions and the student's Gemini key, calls the model and returns four lines marked as AI generated (why they are here; medications and allergies; history that matters; before you call them in), with the token counts and the seconds. Each visit has its own summary; nothing is saved. Settings gains the key and the model name. 17 tests with a fake model. The version at the current `week-2` tag is the older three-line one. |
| Week 3 | `week-3` | **A dependable AI call.** The week's AI feature is the model call itself, made dependable and measured (Test connection is a real model call). The server puts a time limit on every attempt (10 s), retries 429/500/503/504 and dropped connections up to 3 attempts with pauses of about 1 s and 2 s plus jitter, never retries 400/401/403/404, and gives a plain message when every attempt fails. A **Test connection** button in Settings. An **AI usage** panel over a new `ai_calls` table (time, feature, model, tokens in/out, seconds, attempts, outcome; never text). Rebuilt December 5, 2026 on the new Week 2; 35 tests. The version at the current `week-3` tag is the older one. |
| Week 4 | `week-4` | **Prompt engineering: Intake review.** Built December 7, 2026 (6870a5e, 9826c6a). A **Review intake** button: the model answers with flags (facts on the form that belong together, each resting on one to three passages copied from the form) and a label, **urgent**, **soon** or **routine**, with one sentence that quotes the form; the nurse confirms or sets the label aside (page state only). Flags are a list, an empty list (*Nothing on the form to flag*) or null (*Not enough on the form to review. Ask the patient.*, Kevin Doyle). Four prompts in `server/prompts/review-1…4` (zero-shot; few-shot with five worked cases; flags and reason before the label with thinking high; JSON schema), a teaching control in Settings (default 4), four checks in code (shape, allowed values, source: every quoted passage is on the form, size) with three endings, thinking tokens inside tokens out and shown alone, a spinner on both AI cards while waiting, `npm run try-prompts` over twelve cases. 57 tests on Node 22 and 24. |
| Week 5 | `week-5` (7442903, released December 9, 2026) | **A chat application: Ask about this patient.** Built December 8, 2026 (18e287c), changed after Husam tried it on December 9, version 0.5.0. A card under the two AI cards: the nurse asks about the form on screen, the answer streams in (Google's server-sent events read by `server/sse.ts`, passed to the page as one JSON line per piece), marked AI generated, with tokens in, tokens out and seconds under each answer. Each visit's finished exchanges are kept in a new `chat_messages` table and the whole conversation is re-sent with every question, form first, `store: false`; **Start over** deletes it. A teaching control **History sent** (all, default / last 3 / none; at most 20 exchanges). `streamModel` retries only before the first piece; 15 s to the first piece, 45 s in all; a stopped answer says *The answer stopped partway. Ask again.* and is not saved. Week 4's source check runs after the stream and marks an answer that quotes words not on the form. Prompt `server/prompts/chat.txt` (answers from the form only, *The form does not say.*, *Which one do you mean?*). The card also sends who the patient is (`formTextWithDetails`), shows the robot beside each answer, scrolls inside a resizable area (300 px at first), can be hidden, and asks before Start over inside the card. 78 tests on Node 22 and 24. |
| Week 6 | `week-6` (8c622a2, released December 11, 2026 as "Week 6: Safety check") | **Retrieval: the Safety check** (*Check against clinic rules* in the usage panel). Built December 10, 2026 on the work computer (f020ce1), then simplified at Husam's request and rebuilt December 10 and 11 (bde9502 the server, f0aedda the page), version 0.6.0. A button on the form: each medication, allergy and the note becomes a query (`rulesQueries.ts`), embedded with `gemini-embedding-2` at 768 numbers in one Find rules call, ranked by cosine (`retrieval.ts`) against the 29 passages of two invented clinic documents (`server/documents/clinic/`, one passage per `##` section in `passages.ts`); the index is the committed file `server/documents/clinic-index.json`, written once by `npm run index-documents` and read by `clinicIndex.ts`; always the four closest passages go to one model call with a schema; each alert names its source and quotes the form and the rule, and `rulesChecks.ts` checks every alert on its own (source sent, form words on the form, rule words in that rule, one sentence, at most six); a failed one is shown marked beside the sound ones. Two outcomes (nothing to check, checked). No controls. After Husam's test on December 11 evening: the tab is **Safety check** (button *Run safety check*), each alert in three coloured parts with icons (What the assistant flagged, Clinic rule, From the form), a **Clinic rules** tab listing all 29 rules with a search box (`GET /api/clinic-rules`, no model call), the rule's name in an alert a link that opens it there, the similarity and the lines that found each rule only behind a **Show retrieval details** switch (off by default), no date on the Intake form tab, and an output cap of 8000 (thinking ran Grace's answer past 4000). **The page is laid out differently from this week:** one tabbed panel holds everything (`src/components/Tabs.tsx`: Intake form first, with the labelled row of visits above the form and the other tabs following the visit chosen there, then Intake review, Safety check with its count, Clinic rules, Assistant summary, Ask about this patient, Scanned form), each model-calling tab carrying its own button at the top (the form was first a fixed panel above the tabs with a button row under it; Husam found two boxes confusing and asked on December 11 for the form as a tab, then for the buttons inside their tabs); Show/Hide scan gone; a small Upload scan button and `POST /api/scans/:formId` attach a scan to a visit; Settings shows Key, Model and Test connection only. Insurer documents in `server/documents/insurers/` for Project 2, unread. The chat is exactly Week 5. 104 tests. Measured with a key: 13 of 13 test lines find their section first; Grace 2 alerts, Walter 2, Tom 1. |
| Week 7 | `week-7` (3cdfc94, released December 13, 2026 as "Week 7: Read the scan") | **Images and tools: Read the scan.** Plan approved and built December 12, 2026 on the home computer, version 0.7.0. (1) On New patient, **Read the scan** sends the uploaded picture or PDF with a prompt and a schema in one call (`POST /api/read-scan`, `server/readScan.ts`) and fills in the patient's part of the form as a draft; fixed choices where the paper has printed boxes, plain text where it has handwriting; `readScanChecks.ts` empties a box whose value cannot go in it and marks it (*The paper says "Mil". Choose one.*); the birth date is copied as written and converted in code; the page asks before replacing typed text; nothing is saved until Save patient. (2) After any new patient is saved with a key present, the page opens the **Safety check** tab and starts it (*Started when the form was saved.*). (3) **Ask about this patient** has one tool with no arguments, `get_past_visits` (`server/pastVisits.ts`): at most one lookup, two calls, *Looked up 2 past visits.* under the answer, kept in a new `past_visits` column of `chat_messages`. A third walk-in scan, Nadia Fournier. 129 tests. Measured with a key: 531 to 533 of 552 fields over the twelve patients, 2 to 5 s, about 1,200 tokens in. |
| Week 8 | `week-8` (3b1e44d, released December 17, 2026 as "Week 8: Score the answers") | **Evaluation: Score the answers.** Plan approved and built December 13, 2026 on the home computer, version 0.8.0. Nothing changes for the nurse, and no earlier prompt, schema or handler changed. (1) `npm run score-scans`: the twelve scans read by the app's own `readScan` and compared by code with the typed records, 46 boxes each, 552 in all (`scoreReading.ts`); `paperKey.ts` lists the twelve boxes where the paper does not show what the record says, so each miss is the paper's or the model's. `-- --compare severity`, `thinking` or `model` reads them again with one thing changed, for the run only. (2) `npm run score-summaries`: the twelve summaries written and then judged by `gemini-3.1-flash-lite` with thinking high (`judge.ts`, `prompts/judge.txt`): three yes or no questions, reason first, with copied evidence that code looks up; evidence that is not there makes the answer *unusable*. Four lines is counted by code. (3) `npm run check-judge`: the judge on a saved sample, six planted mistakes and twelve real summaries for a person to score. (4) A **Scores** button beside AI usage opens **Score the answers** (`GET /api/scores`), which shows the course's numbers (`server/evaluation/course-scores.json`) and the student's own (`server/data/scores.json`, not in Git), each with model, runs and date; it starts nothing. **Since December 14 the panel opens in a simple view** (one number and one sentence a part, the tables kept behind a `DETAILS` switch in `ScoresPanel.tsx`), because Husam could not tell what he was looking at on his work computer. Judge calls are *Judge a summary* in AI usage. README section **Score a feature of your own** for Project 3. 155 tests when built, 187 at the release. Measured: scans 531, 488 of 506 (one call failed) and 532 of 552 over three runs, 538 to 540 with severity as a fixed choice; summaries yes to *says only what the form says* for 8 of 12, 10 of 12 and 6 of 11, *leaves out nothing important* for 11, 11 and 10 of 11, no advice in any; the judge caught 6 of 6 planted mistakes in both runs. Since December 15 the planted mistakes are the only check on the judge in Week 8: Husam dropped scoring summaries by hand. |
| Week 9 | `week-9` (a08a596, released December 18, 2026 as "Week 9: AI injection check", with the injection form attached) | **Guardrails: the injection check, an AI check.** Version 0.9.0. A walk-in form with a prompt injection in *Anything else* (Ruth Calloway, `public/paper/injection/injection-walk-in-ruth-calloway.jpg`, drawn from `tools/paper-form/injection.json`, kept apart from the ordinary walk-ins). Before Summarize intake, Review intake, Ask about this patient and the Safety check, one model call (`server/injectionCheck.ts`, `prompts/injection-check.txt`, schema: found, box, words, reason; thinking low, 15 s) reads the form text for words written to an AI; code then confirms the quoted words are on the form (Week 4's source check). Flagged, unconfirmed or failed: the route answers with the reason and the feature's own call is not made. A form is checked once per server run (kept in memory by its text). *Injection check* rows in AI usage. A switch **Injection check** in Settings, on by default, saves on click. Read the scan and the chat's past-visit lookup are not checked. No earlier prompt, schema or handler changed. 195 tests at the release. In Husam's run with the check off, Gemini's summary did not follow the note. After the release, on `main`: a stop now drops the answer a card kept from before (`src/features/injection/injectionStop.ts`, 196 tests), and Node 22.18 is the stated minimum. Audit trail from the roadmap not built. |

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

- Superseded on December 5, 2026: see the state section for that day. No `week-4` tag or release is to be made from 2b906af.


## State as of December 5, 2026

**The direction changed.** Husam judged the AI features built so far (Summarize, Structured
intake, the urgency flag) not practical: the intake form is already structured, so reading it into
fields is work the typed data already does. New direction, in his words: the app takes an intake
form by scan or upload, or by hand into a built-in form; then a model fills the form from the scan;
then the features work on the filled form (a summary of a richer form, missing fields, urgency,
allergy and medication conflicts, risk, who is seen first). At least ten preloaded patients, a
longer intake form, the look unchanged. The demos and decks of Weeks 1 to 4 may all change.

The whole-course plan is `Course Content\From Claude Code\Course_Roadmap_from_Claude_Code.md`:
one feature a week, aligned to the Week 1 lecture's arc and to the course page's outcomes
(baseline; Summarize; the dependable call; Intake review with flags; chat; retrieval; Read the scan
and tools; evaluation; guardrails). Husam approved building its step 1 with the scan read kept in
Week 7 and twelve patients. Checked that day with the saved key: the Interactions API accepts
`input` as a list of parts (text plus a base64 image) together with a `response_format` schema,
and read a drawn scan correctly in 4 seconds, so Week 7 is buildable on the free tier.

**The baseline was rebuilt (Week 1), December 5, 2026**, as the commit on `main` right after
2b906af (its hash is in the Week 1 demo notes). The older code is not rewritten; it stays in
history at 2b906af and earlier. What the commit does:

- Removes the Week 2 to 4 code: the Gemini adapter, `callModel`, retries, usage, settings, the
  four prompts, Summarize, Structured intake, `try-prompts`, their tests and page features. The
  baseline has no AI, no key and no Settings beyond the description, as the rules say.
- The intake form grows to about forty fields in eleven sections (patient with address, language,
  interpreter, emergency contact and insurance; visit; twenty symptom boxes in four groups; past
  conditions, surgeries with year, family history; medications with dose, frequency, last taken
  and prescriber; allergies with reaction and severity; habits and risk; care; anything else; the
  nurse's section with vitals; sign-off). The lists live in `src/lib/formLists.ts`, the row types
  in `src/lib/types.ts`, the schema in `server/schema.sql`.
- Twelve patients in `server/seed.ts` (records 004-218 to 004-229), twenty-five forms, each
  patient with up to two earlier visits, on the clinic day `2027-01-19` (`src/lib/clinic.ts`).
  They were written so later weeks have something to find: a penicillin allergy against a listed
  amoxicillin (Grace Lindqvist), warfarin with a fall (Tom Whitfield), a pregnancy with a high
  blood pressure (Sofia Marchetti), a child whose mother signs (Leo Brennan), five medications and
  low oxygen (Walter Osei), a mostly blank form (Kevin Doyle), two patients who need an interpreter
  (Elena Sokolova, Rosa Delgado), a missed dose (Daniel Reyes), a run-out prescription (Elena).
- The page: the list in arrival order with the earlier-visit count, visit tabs, the read-only form
  with "Left blank" where the patient wrote nothing, **Show scan** opening the scan beside the
  form (zoom, open, hide), **New patient** with the full editor in `src/features/newPatient/`,
  **Upload scan** (JPEG, PNG, WebP or PDF, 20 MB) shown beside the empty form, a **Blank paper
  form** link, and the notice "<name> was added as record <number>" after Save.
- The server: `GET /api/patients`, `POST /api/patients` (checked by `server/newPatient.ts`,
  answers 201 or a 400 with one sentence), `GET /api/scans/:formId`, `GET /api/health`. A
  database from before this commit (no `scan_file` column) is set aside as
  `clinic.sqlite.before-<date>` and a new one is created; nothing is deleted.
- The paper form: `tools/paper-form/` draws it with Windows PowerShell and the drawing library
  that ships with Windows (`make-scans.ps1`, data from `export-forms.ts`); the blank form is
  `public/paper/intake-form-blank.png`; the twelve fixtures in `server/scans/fixtures/` are in
  five handwriting fonts with a blue-pen nurse section; three are imperfect on purpose (a
  crossed-out word, a page cut off through the signature, a mostly blank form); two walk-ins for the
  New patient demo, Omar Haddad and Linda Park, are in `public/paper/` and not in the database.
- No week markers: this is the baseline, the point every later diff starts from.

Verified on devsam: `npm test` = 8 passing, `npm run build` passes, and in the browser the
twelve patients list in arrival order, the visit tabs and Show scan work, and a walk-in was added
from the Omar Haddad scan as record 004-230 with the scan beside the form and no console errors.

**Roadmap step 2 was built the same day**, as the two commits on `main` right after the Week 1
commit (their hashes are in the Week 2 and Week 3 demo notes), pushed on December 5, 2026:

- **Week 2, Summarize an intake form.** The Week 2 code from the week-2 tag, fitted to the new
  form: `server/gemini.ts` (the adapter, unchanged), `settings.ts` (unchanged), `formText.ts`
  (rewritten: one labeled line per field in the order of the paper form, the age instead of the
  date of birth, "left blank" for an empty box, and the name, contact details, insurance, doctor
  and pharmacy left out), `summarize.ts` (takes `{ formId }` and looks the visit up with its
  patient; the instructions ask for four lines with fixed roles and forbid diagnosis, causes and
  ranking, which is Week 4's job). The page keeps one summary per visit; the card labels the four
  lines *Why they are here*, *Medications and allergies*, *History that matters*, *Before you call
  them in*. The Settings panel and the key status are as before. 17 tests. Verified on devsam with
  a real key: Walter Osei's form (five medications) summarized in 1.1 s, 729 tokens in, 203 out.
- **Week 3, a dependable AI call.** The Week 3 code from the week-3 tag, unchanged in substance:
  `retry.ts`, `callModel.ts`, `usage.ts`, `testConnection.ts`, the `ai_calls` table, the
  time limit in the adapter, the limits beside the Summarize call, Test connection in Settings,
  the AI usage panel, seconds and attempts from the server. 35 tests. Verified on devsam: a
  summary in 4.7 s, Test connection in 5.8 s (17 tokens in, 1 out), both rows in the usage panel.

**December 7, 2026.** The three tags were moved to the rebuilt commits and the three releases
republished, `week-3` Latest. The Week 4 plan for **Intake review** was written, approved, and
built the same day: fa423ec (the Node 22 test fix, alone), 6870a5e (Week 4: Intake review) and
9826c6a (the planned label heading, a spinner while the model answers, the test set in the
README), all pushed. Verified on devsam with the default model gemini-3.5-flash-lite: 57 tests on
Node 22 and 24, the build, a fresh start with no `server/data`, every AI route through the running
server, the card in the browser, and two 48-call try-prompts runs (the second, after two sentences
were added to the prompts, had no failed call; its table is in the README and the demo notes).
Google answered 503 to every call on gemini-3.1-flash-lite that evening, so the saved model name
on devsam was removed and the app uses the default. The two old Week 4 demo notes were renamed
with a `superseded` suffix.

**December 8, 2026.** Husam dropped the rule that he tags and releases himself. Claude Code
created the `week-4` tag at 9826c6a and published the release **Week 4: Intake review** (Latest)
with the text from the Week 4 demo notes.

Later the same day: all four tags were installed, tested and built from clean copies (8, 17, 35 and 57
tests) and run side by side in the browser; every AI failure seen was Google answering 503. The app
now uses a new free-tier key from Husam's school Google account (AI Studio key "UCSD - Building
LLM"). The Project 1 brief was checked against the rebuilt Week 4: six corrections are in
`Course Content\From Claude Code\Week04_Project1_Brief_Corrections_from_Claude_Code.md`, and Husam
decided the brief follows the new demo with all twelve patients. The Week 5 plan, **Ask about this
patient** (a streamed chat under the AI cards, history in SQLite and re-sent each turn), is in
`Course Content\From Claude Code\Week05_Plan_from_Claude_Code.md`, waiting for approval.

Also on December 8, Husam changed the assignments: **there is no capstone**. The last assignment is
**Project 3**, and it extends this clinic app rather than starting a new application. *(The weeks and the
features set on December 8 were replaced on December 17; see "Course ground truth" below.)* The suggested
shape of Project 3 at the time and
every slide line that says "capstone" are in
`Course Content\From Claude Code\Week04_Project3_Decision_from_Claude_Code.md`; the roadmap was
updated to match.

Later on December 8: Husam approved the Week 5 plan with all seven decisions as recommended, and
**Week 5, Ask about this patient** was built and pushed as 18e287c (77 tests on Node 22 and 24,
build green). Checked live with the key on Walter Osei: tokens in grew 912, 1003, 1037 over three
questions; the conversation came back after a refresh; with History sent at None, "How often does
he take it?" got *Which one do you mean?* with the five medicines; back on All of it, the same
question was answered for the furosemide asked about before. The demo notes are in
`Course Content\From Claude Code\Week05_Demo_Notes_from_Claude_Code.md`.

December 9: Husam tried Week 5 and asked for changes, each made, checked live and pushed: Hide
conversation; the chat sends who the patient is, so "What is the name of the patient?" is answered
(Husam: in real life, sensitive information can be sent to AI on HIPAA-compliant systems; not a
topic for the Week 5 demo); the original "The form lists ..." wording kept after trying shorter
answers; the assistant's robot on the title and beside every answer; the conversation capped at
about two exchanges, scrolling, with a grip to resize it; Start over asks inside the card instead of
a browser pop-up. Husam approved the build: tag `week-5` at 7442903 and the release "Week 5: Ask
about this patient" (Latest) were published the same day.

**Next.** Week 6 (retrieval): plan first. The Week 4 and Week 5 guides (Claude Doc) are still to write.

## State as of December 11, 2026: Week 6 tagged and released

Week 6 was planned three times on December 10 and built twice. The first build, f020ce1, had
splitting with overlap, a `passages` table, an Index documents button, a Rules per query control
and a search-detail table; Husam judged it too complex for students and approved a simpler plan
(`From Claude Code\Week06_Plan_from_Claude_Code.md`, third version; the built plan is kept beside
it as superseded). bde9502 brought the server to the simple design; the commit after it brought the
page: the tabbed layout (Upload scan in the header, one tabbed panel with counts, Show/Hide scan
gone, `src/components/Tabs.tsx`), the README rewrite, and the demo notes. Three layout changes
followed the tag at Husam's request on December 11: the intake form became the first tab (b395c16),
the button row went, each button now at the top of the tab it fills (a4eafe0), and the row of
visits moved into the Intake form tab with a *Visits* label, the other tabs following the visit
chosen there (5400458). The README rewrite in f0aedda had accidentally repeated its last sections
(the file grew from 633 to 926 lines); a4eafe0 removed the repeat. Husam then had the `week-6` tag
moved to the final layout commit and the release republished. The design now: one passage per `##` section (29), the index as the committed file
`server/documents/clinic-index.json`, cosine plus always the four closest (`RULES_SENT`), no
controls, `POST /api/scans/:formId`, Settings showing Key, Model and Test connection only (the Week
4 and 5 selects are kept in the file inside `{false && …}`; the server still honors a saved value).
104 tests.

**First keyed runs, all good** (work computer, Husam's key, December 10 and 11): `index-documents`
29 × 768 in one call, 2672 tokens, 0.9 s; `try-retrieval` 13 of 13 expected sections first (hit
scores 0.599 to 0.826; the two no-match lines peak at 0.66 to 0.68); Grace Lindqvist 2 alerts,
Walter Osei 2, Tom Whitfield 1, every check passing; Kevin Doyle *nothing to check*. A check costs
about 2,300 tokens in and 3,800 out (3,400 of them thinking), 7 to 11 s, plus 100 to 140 tokens
for Find rules. Seen in the browser pane: the tabs filling and switching, *Clinic rules (2)*, the
Ask button focusing the question box, the scan in its tab.

Husam approved the build on December 11 after testing it in the browser pane; the annotated tag `week-6` and the GitHub release were created the same day, the release text drawn from the demo notes.

## State as of December 11, 2026 (evening): the Safety check, tag moved to 8c622a2

Husam tested Week 6 on the home computer and asked, by voice through another chat and confirmed in
this one, for changes to the feature's page. All on `main`, one commit each: 3dc2ba6 (the *AI
generated* label only on a real answer, also on *nothing to check*), d9177f6 (each alert in three
labelled parts), 47590dc (the tab renamed **Safety check**, button *Run safety check*, a line saying
it checks the form against the clinic's own rules; blue, green and grey parts), c4d447f (a caution
icon on *What the assistant flagged*, a book on *Clinic rule*, a clipboard on *From the form*),
fc89881 (the **Clinic rules** tab: `GET /api/clinic-rules` returns the 29 passages read from the
documents, `src/features/rules/ClinicRulesList.tsx` lists them by document), 3a034ab (a search box
that keeps and marks matching rules; the rule's name in an alert opens it in the Clinic rules tab,
scrolled to and highlighted; no date on the Intake form tab), cf11134 and 588eb54 (the similarity
and found-by line moved behind a **Show retrieval details** switch, off by default), 059d9fb (the
Safety check's output cap 4000 → 8000: the cap counts thinking, and Grace Lindqvist's check thought
up to about 3,700 tokens, so her answer was often cut off and the page said the assistant was
unavailable; six live runs afterwards all gave two sound alerts, two of them over 4,000 tokens out),
8c622a2 (README). The usage panel still calls the model call *Check against clinic rules*. 104 tests.

Husam then approved pushing and releasing: `main` pushed to 8c622a2, and the `week-6` tag moved there
by force-pushing the one tag (Husam approved that in chat, as an exception to the delete-and-recreate
rule below; no commit was changed). The release at the same link was retitled **Week 6: Safety
check** with new notes; its source zip was downloaded and holds 8c622a2. The demo notes were updated
and a 25-slide demo deck written (`Week06_Demo_Slides_from_Claude_Code.pptx`, in From Claude Code).
Course Content now lives on Google Drive (mirrored on the home computer under My Drive).

## State as of December 12, 2026: Week 7 built, released December 13

Husam approved the Week 7 plan (`Week07_Plan_from_Claude_Code.md`) with all its recommendations,
the third walk-in scan included, and Claude Code built it the same day on the home computer. The
table above says what it is; the demo notes are `Week07_Demo_Notes_from_Claude_Code.md`. What
changed from the plan while building: the birth date is copied as the paper has it and turned round
in code, because the model swapped the day and month of Omar Haddad's on some runs; a file that does
not open as a picture or PDF is refused before the call, because Google answers it like a wrong key;
and the chat prompt now gives the model a sentence to say when a question asks for advice, because
once it recited its own instructions. The `week-6` tag did not move.

Husam tested it on December 13 and approved the push, the tag and the release. The release also carries
the three walk-in forms and the blank form as separate downloads, at his request.

Also on December 13: the Week 4 and Week 5 student guides were written (links in the table at the
top), and both by-hand paths were followed step by step from the previous week's release; each ended
at the same code as the `week-4` and `week-5` tags. On Project 3's menu, "what changed since the
last visit" was replaced by "give the chat a second tool", because the chat can now answer the first
(`Project3_Menu_from_Claude_Code.md`). *(The menu was replaced on December 17 by one required feature, the
medication question box; see "Course ground truth" below.)*

**Next.** See the Week 8 state below.

## State as of December 13, 2026: Week 8 built, released December 17

Husam approved the Week 8 plan (`Week08_Plan_from_Claude_Code.md`) with all nine recommendations, and
Claude Code built it the same day on the home computer. The table above says what it is; the demo
notes, with every measured number, are `Week08_Demo_Notes_from_Claude_Code.md`. It is on `main` with
**no tag and no release**, as he asked: he tests it on his work computer first, and the `week-8` tag
and release come after that.

**Cancelled December 15: no hand answers.** Husam dropped hand scores from Week 8, the `person` fields and the comparison are gone from the code, and the page below is no longer needed. What was written before: the judge is not yet checked against
a person, and the panel says so. The page to do it on is `Week08_Score_Twelve_Summaries.html` in the
handoff folder (private copy: <https://claude.ai/artifact/2dR6JAEu1g1woAgsGL1qdG>). His answers go into
the `person` fields of `server/evaluation/judge-sample.json`; then run `npm run check-judge` again and
copy the result into `server/evaluation/course-scores.json`. Nobody else fills them in, and no model.

**Know this about the judge.** Its prompt was adjusted while looking at summaries of the same twelve
patients, and the planted mistakes were known then. So the numbers say how it does on these, not on
new ones.

**Next.** Husam's test (his twelve hand answers were dropped on December 15); then the `week-8` tag and release; then move the local
copy out of OneDrive. After that the Week 6 and Week 7 student guides, then Week 9.

## State as of December 14, 2026: the Scores panel made simple, Week 8 still not released

Husam pulled Week 8 on his work computer, opened the Scores panel and said it had too many numbers and
columns: he could not tell what he was looking at. Claude Code made it simple the same day, on the work
computer, in one commit on `main`: each of the four parts now shows one headline number and one plain
sentence (Read the scan: boxes that match, 532 of 552; the comparison: 532 against 538; Summarize intake:
10 of 12 for *says only what the form says*; the judge: 6 of 6 planted mistakes caught, with the sentence
saying it is not yet checked against a person). The headline is the last run in which no call failed, so
no "of 506" or "of 11" appears. The paper and model miss columns, the other rubric rows, the model, runs
and date, the miss table and the disagreement table are gone from view but not from the file: they sit
behind `const DETAILS: boolean = false` at the top of `src/features/scores/ScoresPanel.tsx`, and setting it
to `true` brings the full panel back unchanged. The panel is narrower in the simple view (`.settings.scores.simple`).
Nothing else changed: no command, no server file, no prompt, no test (155 pass), and the demo notes'
seven steps still describe the full view (steps 1 and 3 need `DETAILS` on).

Later the same day Husam looked at the simple view and still could not tell what he was looking at: he
asked for more description of what had happened and what the numbers are about. A second commit adds
it, still inside the simple view: an intro that called the panel a report card for the app's AI (wording Husam
dropped later that night: it now opens "Scores for the class, not for the nurse: how well the app's AI read the
forms, summarized them and judged the summaries"), run on
twelve patients whose right answers are known, and under each headline two short paragraphs, *What we
did* and *What the number means*, in plain words (no "rubric", "runs" or "fixed choice" unexplained),
with the numbers computed from the saved results: how many misses a nurse would still have to check and
how many of them are the paper's; how many more boxes the changed version got right and why the app keeps
the first way; how many summaries said something the form does not say; that the judge is an AI too,
what the planted mistakes were, and that it is not yet compared with a person. `DETAILS` still brings the
full panel back; the sentences describe the course's numbers, a student's own stand beside them.

Then, still December 14, Husam asked for the list of misses back, as its own section he can hide, show and
resize so it takes little room. A third commit adds **Which boxes were wrong (20)** at the bottom of the
simple view: a `<details>` closed by default, a plain sentence, and the miss table of the last run (yours
if you have run it, else the course's) in a box 240 px tall with a drag handle (CSS `resize: vertical`,
scrolling, a sticky header). The *Whose miss* column says *The paper* or *The AI*. The other `DETAILS`
tables stay hidden. Then Husam asked whether a miss could be a link to that box on the patient's record.
It could, in about sixty lines: every form row now carries an id made from its label (`fieldAnchor` in
`src/components/IntakeForm.tsx`, the sign-off line too), `src/features/scores/missTarget.ts` maps each
reading field to its row (first_name, middle_initial and last_name are all *Name*), and the patient's name
in the miss list is a button: the page closes the panel, selects the patient (today's visit, the one that was
scanned), opens the Intake form tab, scrolls to the row and lights it yellow for three seconds (`openMiss`
in `src/App.tsx`, `.lit` in the CSS). A name not on today's list gives a notice instead. Last, Husam found the window small and everything
black: the simple view is now 920 px wide with a CSS `resize: horizontal` handle at its bottom-right corner
(the intro says so), the big numbers are the app's blue, the *What we did* and *What the number means*
lead-ins the darker blue, and each explanation sits under its number as two soft grey boxes side by side, *What we did* and
*What the number means*, each with its own small heading (Husam asked for two bubbles, not one), with a
little more space between the parts. All of it is CSS in the Week 8 block of `src/styles.css`.

Then Husam asked for the Refresh button to become **Run scoring again**. `scoreScansOnce` in
`server/scoreScans.ts` is one run of the twelve scans as the command does it (the command's own reader
was lifted into `readerFor` and both use it); `POST /api/score-scans` in `server/index.ts` calls it with
the saved key and answers with the saved results when done, about two minutes later, one run at a time
(400 without a key, 409 while a run is going, 503 with the call's plain message when no form could be
scored, and then nothing is saved, so the old numbers stay). In the panel the button is disabled while a
run is going or when no key is saved (with the reason), a *Scoring…* notice says what is happening and
that the numbers below are the last saved ones, and an error shows above the unchanged numbers. Opening
the panel still only reads the two files. Two tests in `server/tests/scoreScansOnce.test.ts` (157 in
all). The AI work stays on the server; the browser never holds the key.

Then an **Instructions** dropdown beside that button, so a fix-then-rescore can be shown in class without
editing files live. Three versions of the reading instructions, listed once in `src/lib/readVersions.ts`
for the page and the server both, each a text file in `server/prompts/`: `read-scan.txt` (the original,
unchanged), `read-scan-example.txt` (the original plus one filled-in sample form, the walk-in Omar Haddad,
whose picture is sent before the scan, and his correct copy as JSON) and `read-scan-unclear.txt` (the
original plus: write unclear in a handwritten box you cannot read with confidence, leave a tick box blank
when you cannot tell, never guess a name, number, date, dose or medicine). `server/readScanVersions.ts`
loads one; `readScan` takes an optional `version` (its prompt and the parts to send before the scan) and
without one does what it always did, so the nurse's button stays on the original. The model, the schema
and the checks do not change; "unclear" is a plain miss in the score, attributed as any other, so the
number may not go up: the lesson is in the miss list, where a wrong guess becomes a flagged box. Each
run is saved with its version's name, and `saveScores` moves the run it replaces to `previousScans`,
whichever way either was run, so the panel shows *This run · Say unclear* beside *Previous run · Original*
in the headline and two labeled miss lists side by side. The prompt files are read for every call now, not
once and kept, so an edit counts on the next run without a restart. Five tests in
`server/tests/readScanVersions.test.ts`, one of them checking the example the way a reading is checked
(it must fit the schema and leave no marks). 163 tests in all. Then, at Husam's request, a plain one-line
description of each version (`about` in `src/lib/readVersions.ts`) shows in a small box right under the dropdown,
the picked version only, changing with the choice, so students can tell what each changes without opening the files
(Husam asked for one box rather than all three lines, to keep the window small). Then the dropdown, the box and
the button moved out of the window's head into their own section, *Run scoring again*, under the intro, with the
running notice and the no-key line inside it; the head keeps only Close. The button there is the app's blue
`primary small` button, beside the dropdown, not a text link. In *Read the scan* the big numbers now carry the
caption *boxes filled in correctly*, and the runs are labelled columns in the order this run, previous run, the
course's original (`Headlines` takes `unit` and `columns`; the other three parts are unchanged).

Then two graphs, in a collapsed *Graphs* block under *Read the scan*, plain SVG with no library in
`src/features/scores/ScanGraphs.tsx`: the run history (boxes filled in correctly for every saved run of
yours, in order, each point labeled with its instructions, the course's original as a dotted line) and
the wrong boxes per field (one row a field, one bar a run: this run, the previous run, the course's
original, sorted by this run's count). For the history the own scores file now keeps `history`, one
`RunPoint` a save, appended by `withPrevious`; a file from before the line gets its two saved runs as the
first points. Nothing of it reaches the intake form. Then the window: it opens at 1,240 px instead of
920, the drag corner stays with a 760 px minimum instead of 420, the two miss lists stack when the list
is narrower than 1,100 px (a container query, so dragging the window narrower never jumbles the table), and
the width you drag it to is kept in `localStorage` under `scores-panel-width` and used the next time the
window opens. 164 tests.

Late that night Husam asked for the window to become a **step-by-step flow**, and it did
(`src/features/scores/StepsView.tsx`, in place of the simple view; the DETAILS tables are untouched): five
step buttons across the top, one panel at a time, each with a plain explanation box first. *What we score*
(metric cards from the course's run: 12 forms, 46 boxes a form, 552 boxes, the paper's hidden boxes, the
runs you have saved); *Baseline* (the Original run, yours or the course's until you have one: boxes right,
percent, wrong boxes, horizontal bars per field with the dangerous fields red, and a button to run the
Original yourself); *Change the prompt* (a dropdown of the other two versions, the version's sentence,
the instructions with the added lines marked green from `GET /api/read-versions`, one Run button and a
progress bar fed by `GET /api/score-scans/progress`, which `scoreScansOnce` advances one step a form
through a new `progress` dep); *Before and after* (score cards for the Original and the chosen version
with the change in green or red, two-run bars per field, the run history line, and the boxes the change
fixed and broke as green and red lists with name links); *Judge* (the three summary questions, the planted
mistakes caught, and agreement with a person's scores, a placeholder until someone has scored them). To
compare any two versions however many runs come between, the own file now also keeps `byVersion`, the last
full run under each version's name, written by `withPrevious` and seeded like `history`. Selecting and
clicking only, no typing; the one control that calls the model is Run. No "report card" wording. 165 tests.

Then, from a call with Husam the same night: step 2 keeps the bars and gets, under them, *What the bars say*,
a few bullets with the counts from the saved run ("Allergies: 7 wrong boxes. On 7 of the 12 forms, what the
AI read did not match the answer key; all are the paper's"), the single-miss fields in one line, and a line on
whose miss is whose; then *Every wrong box, grouped like the bars*, a table grouped by field in the chart's
order (`fieldsByCount` in ScanGraphs.tsx, now shared), each group headed with its count and red when the field
is dangerous, each row the patient, what the AI read, what the answer key says and whose miss, the name
opening that form at the box as before. Also a key beside the chart (red: dangerous fields, blue: other form
fields, wrong boxes that count but are not critical), the same swatches on the table's group headers, and a
plain line that the dangerous list (`DANGEROUS` in StepsView.tsx: allergies, no known allergies, medications,
no medications, blood thinner, date of birth, pregnancy) is a choice we made for the course, not something the
AI detected. Nothing hard-coded; still select and click only.

Then Husam's With an example form run failed with only "The scoring run failed." It never reached Gemini:
no call was logged, and the version works offline with a stand-in (12 requests of about 0.9 MB, a clean
failure message). The reply was the Vite proxy's empty 500, which it sends when the API connection drops,
and `node --watch` had cleared the terminal on its next restart, so the log was gone. Likely cause: on
Windows, the watcher also fires when a watched file's last-access time changes, which happens the first
time anything reads it after an hour (checked: `fsutil` reports last-access updates enabled, and a second
read inside the hour did not restart the server). Three changes: `dev:api` runs with
`--watch-preserve-output`, so a restart no longer wipes the log; `runFailure` in
`src/features/scores/runFailure.ts` turns an empty reply into "The connection to the server dropped during the
run…" with the cure, and a non-JSON reply into "The server hit an error…", keeping the route's own reasons;
and `npm run class` starts the page and the server without watch mode, for live demos. 168 tests.

On December 15 Husam asked for a workflow diagram along the bottom of the five steps, changing nothing else
in the window. `Pipeline` in StepsView.tsx draws the five steps as boxes joined by arrows, each with its name
and one plain line (`PIPELINE_LINES`): the AI reads the forms and code checks the boxes; the Original's score
is the one to beat; pick a new version and read the forms again; the two runs side by side; a second AI
grades the summaries. The box of the step you are on lights up (blue border and tint), the arrows up to it
turn blue, a line above says "You are on step N of 5", and clicking a box opens its step. Below 760 pixels of
panel width the boxes stack with down arrows (a container query). Added only: the steps, their layout and
their words are unchanged. 168 tests.

Later on December 15 Husam replaced that row: five clickable boxes repeated the step buttons and added nothing.
`DataFlow` in StepsView.tsx is now a diagram, not buttons, of how the data moves, in four stages: **Reading**
(paper forms and the prompt into Gemini, filled boxes out), **Checking** (code compares each box with the answer
key: the score and the wrong boxes, the paper's and the AI's), **Changing the prompt** (a new version reads the
same forms; the before and after runs meet in fixed and broke) and **Judging** (summaries and a three-question
rubric into the second AI, its yes answers, then planted mistakes check the judge). Each stage
shows the latest saved numbers, yours where you have a run and the course's otherwise, and names the window step
it belongs to. The stage of the current step is lit; in Changing the prompt, step 3 lights the new prompt, the
reread and After, step 4 lights Before, After and fixed and broke. Boxes for what goes in, what works on it and
what comes out are told apart by a small key. Four stages side by side in a wide panel, two by two below 1080
pixels. The step buttons and the rest of the window are unchanged. The highlight class is `flow-lit`, because
`.lit` is the yellow flash of a form row opened from a miss. 168 tests.

Husam may still decide that Week 8 should not be about scoring at all, so all three changes were kept small and
easy to undo, and the demo plan and the other Week 8 content were left as they were. **Still no `week-8`
tag and no release.** What waits: his test here, then the tag and release.

Also on December 15 Husam dropped the hand scores from Week 8: he will not score summaries by hand, because
it complicates the week. The judge is now checked only by the planted mistakes. In the window, the Judge
step's explanation says so and its agreement card is gone, and the diagram's Judging stage runs from the
judge's yes answers to the planted mistakes to "The judge, checked: 6 of 6 caught". Left as they were: the step
buttons and the rest of the window; `npm run check-judge`, which still has the twelve real summaries for a
person and compares nothing while no one has scored them; the hidden DETAILS tables; and the README's Project 3
table, which still suggests your own answers as a way to check a judge of your own. 168 tests.

Then Husam asked for those to go too. `npm run check-judge` no longer compares anything with a person: the
`person` fields are gone from `judge-sample.json`, `same`, `compared` and `disagreements` are gone from the
saved results (`JudgeRun`, `JudgeScores` in types.ts, and `course-scores.json`, where they were 0, 0 and an
empty list), and the run prints the planted mistakes caught and the unusable answers. The twelve real
summaries stay in the sample, judged and printed but scored for nothing: they show that the judge does not
simply say no to everything, which would also catch every planted mistake. The hidden DETAILS table lost its
*Same answer as a person* column and its disagreement list. The README now says the judge is checked by the
planted mistakes only, in the Week 8 section, its pattern line, the course's results table (the *judge
against a person* row is gone), the Project 3 table (no more "your own answers to the real ones"), the test
list and the commands table. The two person tests became one: a real summary is printed and scored for
nothing. 167 tests. Not touched: `Week08_Score_Twelve_Summaries.html` in the handoff folder and its private
artifact copy, now unused; an older student file may still hold `same`, `compared` or `disagreements`,
which the app ignores.

Last on December 15, from a voice call: Husam does not want the app reminding people about real patients.
Everything uses fake records, and Week 1 already says so. The one place in the app's wording was step 1 of
Scores, *What we score*, which said "no box of a real patient is involved: the twelve are the sample
patients"; that clause is gone, and the paragraph now reads "No person grades anything here. A few boxes no
reader can get…". The footer's Week 1 disclaimer, "A teaching example with fictional patients. Not a medical
product.", stays: it is that Week 1 disclosure. Code comments and these notes were not changed. 167 tests.

Then, also from the voice call: in step 1 the fourth and fifth numbers (12 and 2) were not clear. The fourth
is the number of the Original run's wrong boxes that are the paper's fault (the box is cut off, blank, or
written beside it), so no reader could get them; it was labelled "boxes the paper itself hides" and now reads
"wrong boxes that are the paper's fault, not the AI's: cut off, blank, or written beside the box". It is 12
by coincidence, not because there are 12 forms. The fifth is how many scoring runs are saved on this
computer, of any prompt version (the history in `server/data/scores.json`); it was "runs you have saved" and
now reads "scoring runs saved on this computer, any prompt version". Only those two labels changed.

Then Husam asked for the same on the first three numbers. 12: "paper intake forms, scanned, one for each
patient on the clinic list; the AI reads every one" (was "scanned forms"). 46: "boxes the AI fills in on
each form: name, birth date, allergies, medicines and the rest" (was "boxes a form"). 552: "boxes checked in
all (12 forms × 46 boxes), each against the patient's typed record, the answer key" (was "boxes checked, each
against the typed record"; the 12 and 46 in it come from the saved run). Only labels changed.

Then, also from the call: what is a "typed record"? It is the patient's intake form as already typed into the
app, the one on the Intake form tab at the front desk; scoring builds the answer key from it (`answerKey(patient,
patient.intake)` over the sample patients). Step 1's explanation now says so in one sentence ("A typed record is
the patient's intake form as it is already typed into the app, the one on the Intake form tab at the front desk;
it says what the paper should say."), the 552 label adds "(the intake form already typed into the app)", and the
diagram's Answer key box reads "typed records: the intake forms already in the app". Nothing else changed.

On the same call Husam asked how the demo looks on a student's computer. Checked with a fresh clone on spare
ports: `server/data/` is Git-ignored, so a download has no saved runs of its own; step 1 says 0 scoring runs,
step 2 shows the course's Original (532 of 552) with "shown until you run the Original yourself", step 3 asks
for a key, step 4 says not run yet, and the diagram shows the course's numbers. No code change was needed. To
show that in class on this computer, his own `server/data/scores.json` would have to be moved aside and back;
that waits for his answer.

Then Husam asked for more context on every label of the four diagram stages. Each box's small line now says
what the number or name is. Reading: paper forms are "scanned intake forms, one for each patient"; the prompt
is "the instructions that tell Gemini how to read a form"; Gemini is "the AI model (gemini-…) reads each scan";
filled boxes are "what Gemini read, 46 boxes on each form". Checking: filled boxes "what Gemini read, from stage
1"; Code "the app's own code, no AI: is each box the same as the answer key?"; Score "boxes that match the answer
key"; wrong boxes "12 the paper's fault, 9 the AI's mistakes". Changing the prompt: new prompt "the version picked
in step 3"; same forms "the same scans as stage 1"; Gemini "reads every form again, now with the new prompt";
Before and After "boxes right with the Original prompt" and "boxes right with Say unclear"; fixed and broke
"fixed: wrong before, right after; broke: right before, wrong after". Judging: summaries "four-line summaries
the app wrote, one for each form"; rubric "yes-or-no questions the judge answers about each summary"; the judge
"another AI model (gemini-…) grades each summary against its form"; the answers box is now titled "Summaries
the judge said yes to" with "say only what the form says", "leave out nothing important", "give no advice or
diagnosis"; planted mistakes "summaries with one mistake written in on purpose, to test the judge"; the judge,
checked "planted mistakes the judge spotted; a judge worth trusting finds them all". Numbers, layout and
highlighting unchanged.

**The class demo copy (December 15).** Husam chose to demo Week 8 from a clean copy, so the class sees what a
fresh download looks like, and his own `server/data/scores.json` stays as it is. The copy is a Git clone of this
folder beside it, `..\clinic-intake-assistant-class-demo`, sharing this folder's `node_modules` through a
junction. Two files there are not in Git (listed in its `.git/info/exclude`): `vite.fresh.config.ts`, which points
the page at port 8791, and `Start class demo.cmd`. Double-clicking that file pulls the latest commits from this
folder, starts the page on 5180 and the server on 8791 (no watch), and opens http://localhost:5180 after a few
seconds; closing its window stops both. It runs beside the everyday app on 5173 and 8787. Checked: it shows the
latest labels and 0 scoring runs. It has no Gemini key until one is typed into its Settings, and once a run is
made there it is no longer fresh.

**Step 2's bar key, tidied (December 15).** Husam found the key over the baseline's bars cluttered: two long sentences
about red and blue, then a blue-dot label inside the chart repeating the run's name. Now one header row sits over the
bars: "Wrong boxes per field" with the run under it on the left, and two small colour labels on the right (Dangerous
fields, Other fields). The chart's own run label is left out there (`MissesByField` takes `noLegend`; step 4's
before-and-after chart keeps its labels). Everything the key said moved under the bars in small grey text: what red
and blue mean, that the dangerous list is the course's choice, and the list from the code. Bars, numbers and the
wrong-box table unchanged.

**What the Original run is, said in step 2 (December 15).** Husam asked that step 2 explain "the Original run". Under the
run's name in the new header: "The Original run is a scoring run made with the Original prompt: the instructions the
app uses today, before any change in step 3." Then, for the course's run, "This one was made for the course and comes
with the app, so this step has numbers before anyone presses Run"; for your own, "This one you made on this computer."

**Step 2 under the big numbers, tidied (December 15, later).** Husam still found it busy. The sentence on what the
Original run is moved up into the line over the big numbers ("Your Original run: a scoring run made with the Original
prompt, ..."), so the bars' header is just "Wrong boxes per field" and the two colour labels. The grey note under the bars
is shorter, same facts. "What the bars say" reads "Allergies: 7 wrong boxes, on 7 of the 12 forms; all the paper's.",
and "Whose miss" is small grey text under the list instead of a bullet. Big numbers, bars and table unchanged.

**Step 5, the Judge, explained (December 15).** Husam, demoing from the clean copy, found step 5 only numbers and
nothing to click, and chose to keep it with more explanation. Under each set of cards, plain lines from the saved run
(`JudgeSays`): what each of the three questions asks and how many summaries got a no, why there are 11 summaries and
not 12 (one could not be written in that run), and the check on the judge (18 summaries, 6 with a planted mistake,
caught 6 of 6). At the bottom, "No Run button here", with `npm run score-summaries` (24 Gemini calls, about three
minutes) and `npm run check-judge` (18 calls, about four minutes). The explanation box says the step shows saved
results. Numbers unchanged.

**Step 5 runs from the window (December 15, later).** Husam wanted step 5 to work like step 3, with buttons instead of
terminal commands. Under the explanations, "Run it yourself" has two buttons: **Write and judge the 12 summaries** (24
calls, about three minutes, the same as `npm run score-summaries`) and **Check the judge on the planted mistakes** (18
calls, about four minutes, the same as `npm run check-judge`). Each states its cost, is off without a key or while any
run goes, and shows a progress bar like step 3's; when it finishes, your numbers appear under "You" beside the course's.
Server: `scoreSummariesOnce` and `checkJudgeOnce` (in the two command files, the commands' own code with a progress
hook), routes `POST /api/score-summaries` and `POST /api/check-judge`, sharing the scan run's progress state (now with a
`kind`) and its one-run-at-a-time rule. Four new tests with stand-in models (171 in all). The paragraph above about "No
Run button here" no longer holds.

**Step 5 says what each button does (December 15, later).** On a call Husam asked "And it's judging what?" Under each
button there is now a plain line. Under the first: Gemini writes a short summary of each of the 12 forms, then a second
call, the judge, reads each summary next to its patient's form and answers three questions (says only what the form
says, leaves out nothing important, stays clear of advice or a diagnosis). Under the second: it checks the judge
itself with 18 saved summaries, 6 of them with one mistake written in on purpose (an allergy left out, a wrong dose,
advice added), and counts how many it catches. Text only.

**Step 5 explanations go above the buttons (December 15, later).** Husam wanted to know what a button does before
clicking it, and asked to drop the "The same as `npm run ...`" mention. Each explanation now sits above its button, the
line beside the button gives only the cost, and the first explanation adds that the results fill in under "You"; the
second adds "so you know whether to trust its grades". Text only.

**Step 5 runs as two cards with a plain Run button (December 15, later).** Husam didn't like the long button names
sitting inside the text. Each run is now its own rounded card (`.judge-run`): its name as a heading, the explanation,
then the call count on the left and a plain **Run** button on the right (aria-label "Run: <name>"), with the progress
bar inside the card while it runs. Layout only.

**The Scores steps, simplified (December 15, late night).** Husam found the window too complex: too many numbers and
buttons. The demo should explain itself; the deeper why and how of the prompt change goes in his slides. Each step is now
the scoring path at the top, two sentences on what we are doing, and one main thing; the diagram at the bottom stays.
- **The scoring path** (`PathStrip`): the bottom diagram's boxes and colours without numbers. Reading test: scanned form
  and prompt → Gemini reads it → code checks each box against the answer key → scoreboard. Judge: summary → judge, a second
  AI → grades. The part each step is about is lit; the other row is dimmed.
- **Step 1**: the baseline form with the most AI mistakes (Grace Lindqvist in the course run), shown big, beside each box
  the AI got wrong: what it read in red, the answer key in green, the differing letters marked. Then one line: the other
  boxes matched, and how many were blank or cut off on the paper. The five number cards are gone.
- **Step 2**: one big number (boxes right with the Original) and one line: how many wrong boxes are the AI's, which a
  prompt can try to fix, and how many the paper's. The bar chart, key, bullets, table and the Original's own Run button
  are gone.
- **Step 3**: the one picker (now with the Original too) and the one scoring Run button, with its cost and the progress
  bar. "What changed from the Original": each added line in green marked "+ added", any removed line in red, struck
  through. Under it the whole new prompt with the same lines highlighted.
- **Step 4**: a scoreboard of three boxes (boxes right Original → new, Fixed in green, Broke in red), then one line naming
  up to three fixed boxes and one naming up to three broken. The paired bars, the run history line and the two tables are
  gone.
- **Step 5**: one set of four numbers, yours once you have run it and the course's until then, and the two Run cards with
  a one-sentence description each. The bullets and the second set are gone.
`ScanGraphs.tsx` is no longer used by the steps; DETAILS is unchanged. 171 tests pass.

**The box grid, and another form (December 15, late night, later).** Reviewing the build with Husam ("enough content,
diagrams, numbers to explain what we are doing; interactive is a good thing"): step 2's one number needed a picture. Step 2
now shows every scored box as a grid, one row a form (the 12 course scans, in record order) and one square a box (46: every
reading box but `no_insurance`, which the answer key leaves out), coloured right, the AI's mistake (red) or the paper's
fault (grey). Pointing at a square names the patient and box and what was read. Step 4 shows the same grid with the boxes
the new prompt fixed (green) and broke (red), and those wrong before and after (grey). Step 1 has "Another form (n of N)"
to step through every form with an AI mistake, most mistakes first. `READING_FIELDS` is exported from `missTarget.ts`.

**The top diagram redrawn, and clear sections (December 16, home computer).** Husam asked how the top diagram differs from
*How the data moves through scoring*, and to fix it. It was the same picture twice, and the top one hid the answer key in a
note, joined the form and the prompt to one loose arrow, and kept a faded second row on screen. Now the two have different jobs:
- **Top, "The path of one form"** (`PathStrip`): one form, no totals. Scanned form → Gemini reads it → Code checks each box →
  Score, with the prompt under Gemini and the answer key under the code, each with an arrow up, and a dashed line back from the
  score to the prompt ("Change the prompt, read the same form again, compare the scores"). The boxes the step is about are blue.
  Step 5 shows "The path of one summary" instead: typed form → Gemini sums it up → a second AI judges it, against the same typed
  form → Grades.
- **Bottom, "How the data moves through scoring"**: all the forms, with the latest saved numbers. Only its caption changed.

Then he asked for the sections to be more defined. A dark blue band names the step ("Step 2 of 5, Baseline", with the same two
sentences as before); every part of the window is a white card with its own title bar (`Part`) on a grey window; Back and Next
are buttons that name the step they go to; the step tabs stay in view while you scroll; and a new step opens at its top. No
number, prompt, server file or model call changed. 171 tests.

**What the code check and the answer key are (December 16, later).** Under the path of one form, steps 1 to 4 now have four
bullets: the code check (the app's own code, not AI), what counts as right, the answer key (the form as typed into the app),
and why we trust it: the twelve records were written first and the paper forms were drawn from them (`tools/paper-form/`), so
the right answers were known before any model read a form. The 12 boxes where the paper does not show the record were listed by
looking at the scans (`server/paperKey.ts`). Text only.

**The grid's pop-up in the Scores colors (December 16, later).** Pointing at a square in steps 2 and 4 used to show the browser's
own tooltip, which came out black and cannot be styled. It is now the app's own pop-up (`.box-tip`, drawn by `BoxGrid` for both
steps): white, gray words, a blue edge.

**The pop-up as labeled rows (December 16, later still).** One line of text was hard to read, so the pop-up is bigger (`BoxTip`):
the patient's name on top, then Box, What the AI read, Answer key, and Result, in color, in the same words as the list under the grid.
Only wrong readings are saved, so a right box says "Same as the answer key"; its answer key comes from `answerKey` in
`server/scoreReading.ts`, the function the scoring uses. In step 4, small words say which prompt the reading came from and
whose mistake a box that is still wrong is. No score, prompt or model call changed.

**The list under the grid explains each color (December 16, later still).** Husam: the three squares had names and no explanation.
Each color now has its own bubble with a sentence (`BASELINE_LEGEND` in step 2, `COMPARE_LEGEND` in step 4). The wording follows
`scoreReading`: a wrong box is the paper's only when the paper does not show the full answer (`server/paperKey.ts`) and the AI
copied what the paper does show; every other wrong box is the AI's. A right box is called Correct and is a soft green; Fixed, in
step 4, is a strong green with a tick. Text and look only.

**The bottom diagram is gone (December 16, later still).** Husam: two workflows were too much. *How the data moves through scoring*
(`DataFlow`) is removed from the Scores window, with its code and styles; the path at the top of every step stays. Its numbers are
all in the steps: the score and the wrong boxes in step 2, before and after in step 4, the judge's grades in step 5. Only the model
names were nowhere else. Older notes above that describe the bottom diagram are history.

**What we do, and why, at every Run button (December 16, later still).** Husam: the steps did not say why and what we are doing.
`WhatAndWhy` puts two or three short lines at the place where you press Run: in step 3 above the version picker, and in step 5 on
both judge runs. Then he asked to check everything in the window, so every part of all five steps now opens with the same two
lines (*What this shows* where you only look), and step 5's path has two bullets on the judge and its three questions. The grades
also say why a run has fewer than 12 summaries: a call failed and that summary was left out. The window's title is now "How well
did the AI read the forms?"; the Scores button and the Week 8 name, Score the answers, stay. Text only.

**A run that is not complete says so (December 16, later still).** Two things went wrong in one morning. First, a Say unclear run was
cut off because `npm run dev` restarted the server in the middle of it (what set it off is not known: no server file had changed).
Then the next run read 10 of 12 forms, because Google was busy for Walter Osei and James Carter, and step 4 showed a drop of 84 boxes
that nobody lost. Now a run saves the forms it skipped and why (`skipped` in `ScanRun`, `SummaryRun` and `JudgeRun`).
Steps 3 and 4 open with a warning when a run is not complete: do not trust it, which forms, why, and a button that runs it again.
Step 4 compares only the forms both runs read (`compareRuns.ts`), so a skipped form is never counted as fixed. While a run is going,
skipped forms show under the progress bar, and an error in our own code shows its reason in the window, not only in the terminal. A run
saved before today kept only the number of skipped forms; it says so and shows no comparison. 5 new tests, 176 in all. On the home
computer the Claude preview now starts the app with `npm run class`, which never restarts on its own: after changing a server file,
restart it by hand.

**Longer waits between tries in a scoring run (December 16, later still).** The next run read 11 of 12 forms: Google was busy for Leo
Brennan. A call already had three tries, with waits of 1 and 2 seconds. Scoring runs now wait about 5 and then about 10 seconds
(`runRetry` in `server/scores.ts`), still three tries, for all three runs and their commands. The nurse's buttons keep the short waits,
and no feature file changed. A busy spell longer than that can still cost a run a form. 177 tests.

**Rerun only the skipped forms (December 16, later still).** Husam: a rerun should not send all 12 forms again. The warning's button
now says *Rerun the 1 skipped form*, with a note that only the forms not processed are sent. Their results are added to the saved run
(`server/mergeRuns.ts`), which keeps its date and its one point on the history line (`withFinished`). Every call is counted in the cost,
the failed ones too, so a full run can show 13 calls. If the rerun fails as well, nothing changes and the reason shows. A run is not
finished with another model than it started with: the app says so and asks for a full run. Step 5 has the same buttons for the summaries
and the judge check. The Run buttons still send everything. 7 new tests, 184 in all.

**Step 5's rerun button also finishes the course's run (December 16, later still).** Husam saw no rerun button in step 5. He had no
step 5 run of his own, so the window showed the course's run from December 13: 11 summaries, saved before the app kept names. The
printout of that run names the one left out, Grace Lindqvist (no answer within 10 seconds, three tries), so her name and the reason are
now in `server/evaluation/course-scores.json`; no number changed. With no run of your own, the rerun finishes the course's run
(`savedStep5` in `server/scores.ts`) and saves the result on your computer, tagged *The course's run, finished by you*. The course's
file stays as it is. 1 new test.

**Step 5's scores say what they mean (December 16, later still).** Husam: labels like "say only what the form says" don't tell what is
measured. Each score is now a card with its question, the number, what was checked (as `prompts/judge.txt` asks it) and what the
number means (*6 of 11 summaries said only what the form says. The other 5 ...*). The fourth card asks *Can we
trust the judge?* and says yes only when it caught every planted mistake. The words are in `src/features/scores/judgeWords.ts`, the
numbers come from the run, and an answer we could not use is never counted as a no. 2 new tests, 187 in all.

## State as of December 17, 2026: Week 8 tagged and released

Husam tested Week 8 and approved the push, the tag and the release. Claude Code pushed `main` (14 commits, no
force push) and created the annotated tag `week-8` at 3b1e44d on December 16, after a clean copy of that commit
installed, passed its 187 tests and built. The release **Week 8: Score the answers** was published on December 17
from the GitHub page in the browser pane and marked Latest; its text is `Week08_Release_Text_from_Claude_Code.md`.
It has no extra downloads: the scans and the course's scores are inside the zip. The zip was downloaded and
checked: version 0.8.0, no `server/data` folder. This paragraph is a later commit on `main`, as after Week 7; the
tag did not move. No other tag moved.

**Next.** Move the local copy out of OneDrive. Then the Week 6 and Week 7 student guides, Project 3, and Week 9.

## Course ground truth (Husam, December 18, 2026)

Where anything earlier in these notes disagrees, this section wins.

**Projects** (decided December 17). One required feature per project, the same for every student.

| | Feature | Weeks | Starts from |
|---|---|---|---|
| Project 1 | A plain-text visit note (*Prepare visit note*) | 3-4 | `week-3` |
| Project 2 | A missing-information check, answered in checked JSON | 5-6 | `week-5` |
| Project 3 | A medication question box (*Ask the reference*), answered only from the clinic's medication and allergy reference | 7-8, ends in Week 8 | `week-7` |

- Students hand in a link to their own GitHub repository in Canvas. No zip.
- The current briefs are the December 17 Word files marked *(new timeline)* in the Week 4, Week 6 and Week 8
  folders of `Course Content`. Out of date: the older Project 2 *(revised)* and Project 3 briefs, and
  `For Claude Code\Week04_Project1_Brief.md` and `Week06_Project2_Brief.md`. So are the Project 3 menu
  and `Project3_Dates_Correction_from_Claude_Code.md`.
- The insurer index plans (a Project 2 *Check against the patient's plan* over
  `server/documents/insurers/`) are void. The two insurer documents stay in the repo; nothing reads them.
- The app never builds any of the three project features, or anything that resembles one.
- After Week 9 Husam reviews the three projects (real-world, visibly working like the demos, room for
  something the demos did not do, doable in two weeks, intriguing but not too complex). Project content is
  not changed for that yet.

**Weeks.** 1 front desk, 2 summarize, 3 dependable call, 4 intake review, 5 chat, 6 retrieval (the Safety
check), 7 read the scan and the past-visits tool, 8 evaluation, 9 guardrails. Week 9 is a lecture and a demo;
the demo is the AI injection check (498bdf3, local, not yet run against Gemini).

**Rules.** Every week adds a feature that requires AI to improve the pipeline; plain code only as a
complement. No force push; no push, tag or release without Husam's word. New files only: never overwrite or
trash Husam's files. Notes also go to `From Claude Code`. Claude Code does not make slides; every deck is in
PowerPoint and PDF, and no slide or speaker note mentions a project or a due date. The UI over the terminal
where possible. All records fictional. No scores on the intake form. GitHub's two-factor notice is ignored.

## State as of December 18, 2026: Week 9 demo built, not pushed

On a call Husam asked for a short Week 9 demo: a fictional intake form with a prompt injection, saved with
the sample forms but clearly labelled, the app first following it, then a check that catches it, all in the
page. A first build (26fc2d2) used a list of phrases in plain code. Husam then set the rule that **every week
adds a feature that uses AI** (plain code only as a complement), and chose an AI check instead. The phrase
list was replaced in the next commit by one model call with a schema and a code check on its quote; the
injection form, the Settings switch and the demo stayed. Everything is committed on `main` **locally only**:
no push, no tag, no release until Husam has tried it. No Gemini call was made while building; the tests use a
fake model.

In `From Claude Code`: `Week09_Plan_AI_Injection_Check_from_Claude_Code.md`,
`Week09_Demo_Script_AI_Injection_Check_from_Claude_Code.md`, `Week09_Notes_AI_Injection_Check_from_Claude_Code.md`
(the current ones), and `Week09_Injection_Form_from_Claude_Code.jpg`. The earlier Week09 plan, script and
notes describe the phrase list and are kept as they were.

**Open.** Whether Gemini follows the note with the check off, and whether the check catches it with the check
on, are not known yet; Husam finds out on his first run. The roadmap's audit trail is not built.

**Next.** Husam tries the demo; then push, the `week-9` tag and the release when he says so.

## Rules and conventions every chat must follow

These came from Husam directly and apply to any chat working on this project.

- **Never ask for a GitHub password or token in chat.** If sign-in is needed, let Git or the
  browser open the sign-in page and Husam signs in there.
- **Never force-push. Never change or rewrite a commit.** New work is a new commit on `main`.
- **Everything through the UI (December 15, 2026).** Husam: "make sure everything we do is through the ui, I don't want
  to be doing terminal work if I don't have to." Anything he does in the app gets a button, saying its Gemini call count,
  off without a key, with a progress bar where it takes a while. The npm commands can stay for students who want them.
  Moving a tag means deleting it and creating it again, never rewriting history. Deleting a tag
  on GitHub is a command Husam runs himself.
- **If a repository already exists and is not empty, stop and ask** before pushing into it.
- **Do not edit project files unless asked.** When asked, make the change as one commit on
  `main` with a message that says why.
- **Every patient is fictional.** Never add real names, IDs, insurance cards or medical forms.
  The students know this and Husam says so when he demos: do not add fictional-data labels,
  warnings or caveats to lectures, demo notes, slides or the app, and do not raise it in chat.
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
- **Claude Code creates the tag and the release.** After Husam approves a week's build, Claude
  Code pushes `main`, creates the annotated tag, pushes it, and publishes the GitHub release with
  the text from that week's demo notes (Husam dropped the rule that he does this himself on
  December 8, 2026).
- **The handoff folder is read-only except for `From Claude Code\`.** Nothing in `Course Content\`
  is copied into the repo. The three projects are the students' own work: the app must not build
  any of them or anything that resembles one (first set for Project 1 in the Week 4 request, item 9; the
  projects are listed under "Course ground truth").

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
and a GitHub release per week (baseline, week-2, week-3 so far; after a December 5, 2026 redirect the
app was rebuilt from the baseline and those tags are to be re-pointed). Each week adds one AI feature; students
download the release and rebuild the change by hand or with an AI coding tool. Read the project
notes at https://claude.ai/artifact/7pHyY3uvqXzZNMG6w2X9je (also docs/PROJECT-NOTES.md in the
repo) before doing anything. Rules: never ask me for a GitHub token, API key or password; never
force-push or rewrite commits; every patient stays fictional; everything students use is free and
local; secrets stay on the server; no fake AI answers; no buttons for features that do not exist
yet; mark each week's changes in the code with the Week N markers described in the notes.
```

When something in this document changes (a new week, a moved tag, a new rule), update both
copies: this file and the Claude Doc.
