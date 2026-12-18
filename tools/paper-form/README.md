# The paper form and the scans

Harbor Clinic's patients fill in a one-page paper form. This folder holds the program that draws
that form and the "scanned" copies of it that ship with the app. You do not need to run it: the
pictures it makes are already in the repository.

| What | Where | Made by |
|---|---|---|
| The blank form, to print and fill in by hand | `public/paper/intake-form-blank.png` | `make-scans.ps1 -Blank` |
| One scan for each sample patient's visit today | `server/scans/fixtures/004-2NN-2027-01-19.jpg` | `make-scans.ps1 -Forms` |
| Three walk-in patients who are not in the database yet | `public/paper/walk-in-*.jpg` | `make-scans.ps1 -Forms` |
| From Week 9, one walk-in with a prompt injection in "Anything else" | `public/paper/injection/injection-walk-in-ruth-calloway.jpg` | `make-scans.ps1 -Forms injection.json` |

The walk-ins are for the **New patient** demo: open one beside the empty form and type it in, or
from Week 7 let the model read it. Nadia Fournier was added in Week 7: her medicine ran out and one
allergy has no reaction written, so the Safety check that follows her save finds rules.

## What the scans look like

Each patient "writes" in a different handwriting font, with a different pen, and the page went
through the scanner a little crooked. Three are deliberately imperfect, the way real forms are:

- **004-220, Tom Whitfield**: a crossed-out word ("Saturday" struck through, "Sunday" written after it).
- **004-223, James Carter**: the bottom of the page is cut off, through the signature line.
- **004-228, Kevin Doyle**: most of the form is blank.

The nurse's section at the bottom is in a different hand and a blue pen: the nurse filled it in at
the desk. The walk-in scans have it empty, because nobody has seen those patients yet.

## Drawing them again

Windows only (the script uses the drawing library that ships with Windows PowerShell), from the
project folder:

```powershell
node tools/paper-form/export-forms.ts forms.json
powershell -ExecutionPolicy Bypass -File tools/paper-form/make-scans.ps1 -Blank -Out public/paper/intake-form-blank.png
powershell -ExecutionPolicy Bypass -File tools/paper-form/make-scans.ps1 -Forms forms.json -Out scans-out
```

`export-forms.ts` takes today's visit of every patient in `server/seed.ts`, adds the walk-ins from
`walk-ins.json`, and writes one JSON file with each form and how its patient writes (the font, the
pen, the tilt, and any imperfection). `make-scans.ps1` draws each one and saves it as a JPEG. Copy
the `004-*.jpg` files to `server/scans/fixtures/` and the `walk-in-*.jpg` files to `public/paper/`.

The injection walk-in is kept out of `walk-ins.json` on purpose, so it is never mixed up with the
ordinary ones. `injection.json` is already in the shape `make-scans.ps1` reads, so it is drawn on its own:

```powershell
powershell -ExecutionPolicy Bypass -File tools/paper-form/make-scans.ps1 -Forms tools/paper-form/injection.json -Out scans-out
```

Copy the picture to `public/paper/injection/`.

The layout lives in `Draw-Form` inside `make-scans.ps1`. The checkbox labels are the same lists as
`src/lib/formLists.ts`; if you change a label there, change it here too, so a checked box on paper
means the same thing on screen.
