# Clinic Intake Assistant

The course app for **Building LLM-Powered Applications** (CSE-X414.22, UC San Diego Extended Studies).
It is a front desk screen for a small clinic. Each week of the course adds one AI feature to it.

**A teaching example with fictional patients. Not a medical product.** Every patient, form, card,
clinic and insurer in this repository is invented. Never load a real ID, a real insurance card or a
real medical form into it.

## This version: baseline (no AI)

- Today's patients on the left, in order of arrival.
- The selected patient's intake form on the right, exactly as the patient filled it in.

## Run it

You need Node.js 20 or later.

```bash
npm install
npm run dev
```

Open the address that appears. With no settings, the app runs in **sample mode** on the six
fictional patients in `src/data/sample.ts`, so you can look around before you set anything up.

## Connect it to your own Supabase project (Week 3 walks through this)

1. Create a free Supabase project.
2. In the SQL editor, run `supabase/migrations/0001_baseline.sql`, then `supabase/seed.sql`.
3. Under Authentication, add one user for the front desk nurse, with an email and password you choose.
4. Copy `.env.example` to `.env` and fill in your project's URL and publishable key.
5. Run `npm run dev` again and sign in as the nurse.

## Where things are

| Path | What it holds |
|---|---|
| `src/App.tsx` | The page: sign-in, patient list, selected patient |
| `src/components/` | The screens |
| `src/lib/` | Supabase client, data loading, formatting |
| `src/data/sample.ts` | The six fictional patients for sample mode |
| `supabase/migrations/` | The database tables and access rules |
| `supabase/seed.sql` | The same six patients, for your database |

## Keys

The two values in `.env` are public by design and safe in a browser. No secret belongs in this
folder's `.env`, because every variable that starts with `VITE_` is copied into the code the browser
downloads.
