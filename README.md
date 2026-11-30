# Clinic Intake Assistant

The course app for **Building LLM-Powered Applications** (CSE-X414.22, UC San Diego Extended Studies).
It is a front desk screen for a small clinic. Each week of the course adds one AI feature to it.

**A teaching example with fictional patients. Not a medical product.** Every patient, form, card,
clinic and insurer in this repository is invented. Never load a real ID, a real insurance card or a
real medical form into it.

## This version: Week 2 (Summarize an intake form)

- Today's patients on the left, in order of arrival.
- The selected patient's intake form on the right, exactly as the patient filled it in.
- **New this week:** a **Summarize intake** button. The page sends the form text to an Edge
  Function, the function adds the instructions and the Gemini key, and a three-line summary comes
  back marked as AI generated.

The pattern is the lesson: **React app to Edge Function to Gemini**. The Gemini key is a secret in
your Supabase project. It is never in this repository and never in the browser.

## Run it

You need Node.js 22 or later.

```bash
npm install
npm run dev
```

Open the address that appears. With no settings, the app runs in **sample mode** on the six
fictional patients in `src/data/sample.ts`, so you can look around before you set anything up.
In sample mode the Summarize button is disabled, and a note under the patient's name says why: there is
no Supabase project to send the form to yet.

## Connect it to your own Supabase project (Week 3 walks through this)

1. Create a free Supabase project.
2. In the SQL editor, run `supabase/migrations/0001_baseline.sql`, then `supabase/seed.sql`.
3. Under Authentication, add one user for the front desk nurse, with an email and password you choose.
4. Copy `.env.example` to `.env` and fill in your project's URL and publishable key.
5. Run `npm run dev` again and sign in as the nurse.

For the Summarize feature, two more steps with the Supabase command line tool:

6. Store your Gemini key as a secret: `supabase secrets set GEMINI_API_KEY=your_key`
7. Deploy the function: `supabase functions deploy summarize`

## Test the backend without a key

```bash
npm run test:functions
```

The tests replace the model with a fake, so they need no key and no network and cost nothing.

## Finding the Week 2 changes

Every file that is new this week starts with the comment `NEW IN WEEK 2`. In the files that
already existed, each changed region sits between a `── Week 2 ──` and an `── end Week 2 ──`
comment, so you can see exactly what the week added without reading a diff. Two files cannot
carry such comments: `package.json` gained the `test:functions` script, and this README gained
the paragraphs that mention Week 2.

To see the same changes side by side with the previous version, open the comparison on GitHub:
<https://github.com/husamelissaschool-alt/clinic-intake-assistant/compare/baseline...week-2>.
On your own computer, `git diff baseline week-2` shows the same thing.

## Where things are

| Path | What it holds |
|---|---|
| `src/App.tsx` | The page: sign-in, patient list, selected patient |
| `src/components/` | The screens |
| `src/lib/` | Supabase client, data loading, formatting |
| `src/features/summarize/` | Week 2: the button's logic, the text that is sent, the summary card |
| `supabase/functions/summarize/` | Week 2: the Edge Function that calls the model |
| `supabase/functions/_shared/gemini.ts` | The adapter: the one file with the model name and the provider call |
| `src/data/sample.ts` | The six fictional patients for sample mode |
| `supabase/migrations/` | The database tables and access rules |
| `supabase/seed.sql` | The same six patients, for your database |

## Keys

The two values in `.env` are public by design and safe in a browser. No secret belongs in this
folder's `.env`, because every variable that starts with `VITE_` is copied into the code the browser
downloads. The Gemini key is different: it is a password that spends money. It lives only in your
Supabase project's secrets, or in `supabase/functions/.env` on your own computer, which Git ignores.
