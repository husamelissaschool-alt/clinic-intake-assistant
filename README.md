# Clinic Intake Assistant

The course app for **Building LLM-Powered Applications** (CSE-X414.22, UC San Diego Extended Studies).
It is a front desk screen for a small clinic. Each week of the course adds one AI feature to it.

**A teaching example with fictional patients. Not a medical product.** Every patient, form, scan,
clinic and insurer in this repository is invented. Never load a real ID, a real insurance card or a
real medical form into it.

## This version: Week 1 (the front desk, no AI yet)

This is the starting point. It does the front desk's work by hand, so that each later week can
hand one piece of that work to a model and show what changed for the nurse.

- **Today's patients** on the left, in order of arrival: twelve of them, each with today's form
  and up to two earlier visits.
- **The intake form** on the right, exactly as the patient filled it in, section by section:
  patient, visit, symptoms, history, medications, allergies, habits and risk, care, anything else,
  the nurse's section and the sign-off. About forty fields. A blank field says so; the form never
  invents a value.
- **Visit tabs** above the form switch between today and the earlier visits. A dot on a tab means
  that visit has a scanned form.
- **Show scan** opens the scanned paper form beside the typed one, with a zoom and an **Open**
  link to the picture itself.
- **New patient** opens the same form, empty, for a walk-in. **Save patient** writes it to the
  database; the server gives the record number and the patient joins the list at the arrival time
  entered.
- **Upload scan** on that screen takes a picture or a PDF of a filled paper form and shows it
  beside the empty form, so the nurse types from it. The scan is saved with the visit and can be
  opened again from the patient's page.
- **Blank paper form** is the printable page the clinic hands to patients, so you can fill one in
  by hand, photograph it and upload it.
- **Settings** holds only the description of this version.

There is no AI in this version, no key to paste and nothing to sign in to. Everything runs on
your own computer.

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
                                                   └──reads──▶  server/scans/fixtures/   (the twelve scans)
                                                                server/data/scans/uploads/ (yours)
```

- **The page** is React with Vite and TypeScript, in `src/`. It shows what the server gives it and
  sends back only what the nurse typed, plus the scan as a file.
- **The server** is a small Express app in `server/`. It owns the database and the scan files.
- **The database** is SQLite, built into Node.js. It is one file, created from `server/schema.sql`
  and filled from `server/seed.ts` the first time the server starts. Two tables: `patients` and
  `intake_forms`, one row per visit, with the checkbox lists stored as JSON text.

The server has four routes:

| Route | What it does |
|---|---|
| `GET /api/health` | Says the server is up |
| `GET /api/patients` | Every patient with every visit, newest visit first |
| `POST /api/patients` | Saves a new patient and today's form, with the scan if one was attached. Answers `201` with the patient, or `400` with one sentence that names what is wrong |
| `GET /api/scans/:formId` | The scan of one visit, as the picture or PDF it was |

## Test it

```bash
npm test
```

Eight tests, no network: the database is created in memory from the schema and the seed, a patient
is added and read back, the next record number follows the highest one, a scan is attached to a
visit; and the checks on what the page sends (the required fields, the dates and times, the pain
score, the kinds of file a scan may be, lists with broken lines dropped). The tests use the same
code as the running app.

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

This is the baseline, so there is nothing to find yet. From Week 2 on, every file that is new in a
week starts with the comment `NEW IN WEEK N`, and in the files that already existed each changed
region sits between a `── Week N ──` and an `── end Week N ──` comment, so you can see exactly
what the week added without reading a diff. Two files cannot carry such comments: `package.json`
and this README.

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
| `src/features/settings/` | The Settings panel, with the description of this version |
| `src/lib/` | Loading and saving through the server, the row types, the form's checkbox lists, the clinic day, formatting |
| `src/about.ts` | Which week this is and what the app does, shown at the top of Settings. Each week updates it |
| `server/index.ts` | The server and its four routes |
| `server/db.ts` | The only file that speaks SQL |
| `server/schema.sql`, `server/seed.ts` | The two tables, and the twelve fictional patients with their twenty-five forms |
| `server/newPatient.ts` | The checks on what the page sends when a patient is saved |
| `server/scans.ts` | Where scan files live, which kinds are allowed, and saving an upload |
| `server/scans/fixtures/` | The twelve scans that ship with the app |
| `server/tests/` | The tests, `npm test` |
| `server/data/` | The database file and uploaded scans. Created by the server, ignored by Git |
| `public/paper/` | The blank paper form and the two walk-in scans |
| `tools/paper-form/` | The program that draws the paper form and the scans, with its own README |

## What the later weeks add

One AI feature a week, each one something the nurse cannot get from the typed data alone: a
summary of the long form (Week 2), a call that can be leaned on, with a time limit, retries and a
usage record (Week 3), a review of the whole form with a flag and a reason (Week 4), a chat about
the patient (Week 5), answers from the clinic's own documents (Week 6), the model reading the scan
into the form and calling tools (Week 7), scoring it all (Week 8) and guardrails (Week 9). From
Week 2 on the pattern is always the same: **browser to our server to the model.** The key and the
instructions stay on the server; the browser never talks to the model and never holds the key.
