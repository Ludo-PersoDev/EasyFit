-- Réponses au questionnaire de création de programme : activité récente, forme,
-- douleurs du moment, durée, jours (1 = lundi ... 7 = dimanche), heure, semaines.
alter table public.programs
  add column if not exists questionnaire jsonb not null default '{}'::jsonb
  check (jsonb_typeof(questionnaire) = 'object');

-- Heure locale prévue d'une séance planifiée, utilisée par les rappels. Null = pas d'heure.
alter table public.scheduled_workouts
  add column if not exists scheduled_time time;
