# Clinic Intake Assistant: Project Notes for Other Chats

Last updated November 30, 2026 by Husam El-Issa. A live copy of these notes is also at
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
same change themselves with an AI coding tool such as Claude Code or Codex.

Every patient, nurse, address, phone number and insurance ID in the app is fictional. The app
is a teaching example, not a medical product, and that disclaimer is printed on screen.

## Where everything lives

| What | Where |
|---|---|
| Public GitHub repository | <https://github.com/husamelissaschool-alt/clinic-intake-assistant> (account `husamelissaschool-alt`) |
| Branch | `main` only. No other branches. |
| Tags | `baseline` at commit eecdf73. `week-2` at the tip of `main` as of November 30, 2026, the commit that includes the sidebar fix, the comments and these notes. |
| Releases | <https://github.com/husamelissaschool-alt/clinic-intake-assistant/releases> (`week-2` is marked Latest, `baseline` is not) |
| Compare view for Week 2 | <https://github.com/husamelissaschool-alt/clinic-intake-assistant/compare/baseline...week-2> |
| Local clone on the computer named devsam | `C:\Users\Husam\OneDrive\Documents\Claude\UCSD - Building LLM-Powered Applications - CSE-X414.22\clinic-intake-assistant` |
| The original bundle the repo was cloned from | `clinic-intake-assistant.bundle` in the folder above the clone |
| Week 2 demo guide (Claude Doc) | <https://claude.ai/artifact/1KicDBQ3DwKdKQAbaP77Eh> |
| These notes (Claude Doc) | <https://claude.ai/artifact/7pHyY3uvqXzZNMG6w2X9je> |
| These notes (in the repo) | `docs/PROJECT-NOTES.md` on `main` |

The app itself is React 18 with Vite 5 and TypeScript in `src/`, a Supabase Edge Function in
Deno under `supabase/functions/`, and a Gemini adapter in `supabase/functions/_shared/gemini.ts`.
The README describes the folder layout and how to run it.

## How the weekly releases work

The repository holds one line of commits on `main`. Each week of the course gets a Git tag and
a GitHub release with the same name, so students can download that week's code as a zip and
compare any two weeks with `git diff`. The release is the thing students use; the tag is what
the release points at.

| Week | Tag and release | What it adds |
|---|---|---|
| Baseline | `baseline` | The front desk with no AI: sign-in, today's patients, the intake form. Runs in sample mode with six fictional patients when no `.env` exists. |
| Week 2 | `week-2` | A **Summarize intake** button. The browser sends the form text to a Supabase Edge Function; the function adds the instructions and the Gemini key, calls the model (`gemini-3.5-flash-lite`) and returns a three-line summary marked as AI generated. Five tests with a fake model, run with `npm run test:functions`. |
| Week 3 | not made yet | Planned: connecting the app to the student's own Supabase project (the README and the in-app messages already point to it). |

In Week 2 the lesson is the shape, not the feature: browser to Edge Function to model, with the
key and the instructions on the server. The browser sends only the form text, and the text
leaves out the patient's name, contact details and insurance numbers.

## State as of November 30, 2026

**Done.**

- The repo is public with `main`, both tags and both releases, verified through the GitHub API.
  Nothing was force-pushed and no commit was rewritten.
- The app was smoke-tested on devsam: `npm run build` passes, the five function tests pass, and
  sample mode works in the browser. The connected path (a real Supabase project and a real
  Gemini key) has not been exercised, because no project or key was set up here.
- Commit 06aea13 on `main` removes the non-working **Patients** link from the sidebar. Rule going
  forward: no link or button appears until its page exists.
- Commit 3715575 on `main` comments the whole codebase and marks every Week 2 change. Every new
  Week 2 file starts with `NEW IN WEEK 2`; in `src/App.tsx` each changed region sits between
  `── Week 2 ──` and `── end Week 2 ──` markers; the README has a section called
  *Finding the Week 2 changes*.
- The Week 2 demo guide (link above) is written: what the app does, install and run, a ten-step
  demo script, the new feature with a diagram, the code changes file by file, how to make them
  with Claude Code or Codex, and a pre-release checklist.

- On November 30, 2026 the `week-2` tag and release were moved from bd2b348 to the tip of `main`,
  so the release zip includes the sidebar fix, the comments and these notes. The tag was deleted
  and created again; no commit was changed. Anyone who fetched the old tag needs
  `git fetch --tags --force` once.

**Open.**

- Week 3 content has not been started.

## Rules and conventions every chat must follow

These came from Husam directly and apply to any chat working on this project.

- **Never ask for a GitHub password or token in chat.** If sign-in is needed, let Git or the
  browser open the sign-in page and Husam signs in there.
- **Never force-push. Never change or rewrite a commit.** New work is a new commit on `main`.
- **If a repository already exists and is not empty, stop and ask** before pushing into it.
- **Do not edit project files unless asked.** When asked, make the change as one commit on
  `main` with a message that says why.
- **Every patient is fictional.** Never add real names, IDs, insurance cards or medical forms.
- **Secrets stay on the server.** The Gemini key lives only in Supabase secrets or in
  `supabase/functions/.env`, which Git ignores. Anything named `VITE_` is public.
- **No button or link for a feature that does not exist yet.** Add it in the week that builds it.
- **Mark every week's changes in the code.** New files start with `NEW IN WEEK N`; changed
  regions in existing files sit between `── Week N ──` and `── end Week N ──` markers; the
  README gets a *Finding the Week N changes* section.
- **Comment for students.** Every exported function and type has a one-line doc comment, and
  security choices are explained where they happen.
- **Commit author** is Husam El-Issa with the ucsd.edu address already on the earlier commits.
  Commits made with Claude end with `Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>`.
- **Demo guides** go in a Claude Doc, one per week, in the same shape as the Week 2 guide: what
  the app does, install and run, demo script, new feature, code changes, how to make them with
  an AI tool, checks before tagging.

## Tooling on devsam and the setup already done

- Windows 11, Node.js 24, Git with Git Credential Manager. No `gh` command line tool and no
  Python, so GitHub releases were made through the browser and small file edits through shell
  tools.
- The clone has a local Git setting that pins the GitHub username to `husamelissaschool-alt`,
  because the credential manager also holds a different GitHub account on this machine. Husam
  signed in to GitHub in the Claude desktop app's built-in browser, and that sign-in is what
  pushes and the release pages use.
- A dev server launch configuration exists in the session folder's `.claude/launch.json` (name
  `clinic-dev`). It runs `npm run dev` on port 5173 so the app can be opened in the built-in
  browser. The app was last left running there in sample mode.
- No Supabase project and no Gemini key are set up on this computer. Those are Week 3 work and
  should be done by Husam himself in the browser; the key must never be pasted into a chat.

To start on another computer: clone the repo from GitHub (not the bundle), run `npm install`,
then `npm run dev` for the app and `npm run test:functions` for the tests. The README covers
the rest.

## A paragraph to paste into another chat

Copy this into any new chat, along with the link to these notes, so it starts with the right
picture:

```
I am creating course content for "Building LLM-Powered Applications" (CSE-X414.22, UC San Diego
Extended Studies, Winter 2027). The teaching app is the Clinic Intake Assistant, a React + Vite +
TypeScript front desk screen with a Supabase Edge Function that calls Gemini. Every patient is
fictional. The public repo is https://github.com/husamelissaschool-alt/clinic-intake-assistant
with one branch (main), a tag and a GitHub release per week (baseline, week-2 so far). Each week
adds one AI feature; students download the release and rebuild the change with Claude Code or
Codex. Read the project notes at https://claude.ai/artifact/7pHyY3uvqXzZNMG6w2X9je (also
docs/PROJECT-NOTES.md in the repo) before doing anything. Rules: never ask me for a GitHub token
or password; never force-push or rewrite commits; every patient stays fictional; secrets stay on
the server; no buttons for features that do not exist yet; mark each week's changes in the code
with the Week N markers described in the notes.
```

When something in this document changes (a new week, a moved tag, a new rule), update both
copies: this file and the Claude Doc.
