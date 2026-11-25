-- Baseline tables for the Clinic Intake Assistant.
-- A teaching example with fictional patients. Not a medical product.

create table if not exists patients (
  id uuid primary key default gen_random_uuid(),
  record_no text not null unique,
  first_name text not null,
  middle_initial text not null default '',
  last_name text not null,
  date_of_birth date not null,
  sex text not null,
  phone text not null default '',
  email text not null default '',
  language text not null default 'English',
  emergency_contact jsonb not null,
  insurance jsonb,
  created_at timestamptz not null default now()
);

create table if not exists intake_forms (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references patients (id) on delete cascade,
  visit_date date not null,
  arrived_at time not null,
  signed_at time not null,
  reason text not null,
  started text not null default '',
  pain_score int not null default 0 check (pain_score between 0 and 10),
  symptoms text[] not null default '{}',
  conditions text[] not null default '{}',
  medications jsonb not null default '[]',
  allergies jsonb not null default '[]',
  no_known_allergies boolean not null default false,
  blood_thinner text not null default '',
  tobacco text not null default '',
  notes text not null default '',
  preferred_times text not null default '',
  created_at timestamptz not null default now()
);

-- Row Level Security: the publishable key in the browser can read nothing by itself.
-- Only a signed-in member of staff can read patients and forms, and nobody can change them from the browser.
alter table patients enable row level security;
alter table intake_forms enable row level security;

create policy "Signed-in staff can read patients" on patients
  for select to authenticated using (true);
create policy "Signed-in staff can read intake forms" on intake_forms
  for select to authenticated using (true);
