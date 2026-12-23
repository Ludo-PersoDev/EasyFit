-- Rappels de séance.
-- L'app Android programme elle-même ses rappels ; les navigateurs les reçoivent en
-- push web, envoyés par la fonction send-reminders. Un seul appareil les reçoit.
-- À appliquer après l'ajout de scheduled_workouts.scheduled_time.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- reminder_settings -----------------------------------------------------------
create table public.reminder_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- Appareil qui reçoit les rappels ; vide = rappels désactivés.
  device text check (device in ('ANDROID', 'WEB')),
  minutes_before integer not null default 30 check (minutes_before between 0 and 1440),
  -- Heure des séances planifiées sans heure.
  default_time time not null default '18:00',
  -- Un fuseau inconnu est refusé ici, sinon il ferait échouer l'envoi pour tout le monde.
  time_zone text not null default 'Europe/Paris'
    check ((timestamp '2000-01-01' at time zone time_zone) is not null)
);

alter table public.reminder_settings enable row level security;

create policy "reminder_settings_own" on public.reminder_settings
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.reminder_settings from anon;
grant select, insert, update, delete on public.reminder_settings to authenticated;

-- push_subscriptions ----------------------------------------------------------
-- Une ligne par personne : le dernier navigateur activé remplace le précédent.
create table public.push_subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  endpoint text not null check (endpoint like 'https://%'),
  p256dh text not null,
  auth text not null
);

alter table public.push_subscriptions enable row level security;

create policy "push_subscriptions_own" on public.push_subscriptions
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.push_subscriptions from anon;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
-- send-reminders supprime les abonnements expirés
grant select, delete on public.push_subscriptions to service_role;

-- scheduled_workouts ----------------------------------------------------------
alter table public.scheduled_workouts add column reminder_sent_at timestamptz;

create index scheduled_workouts_to_remind_idx on public.scheduled_workouts (scheduled_date)
  where status = 'pending' and reminder_sent_at is null;

-- Une séance déplacée garde son identifiant : elle doit pouvoir être rappelée de nouveau.
create function public.reset_reminder()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.reminder_sent_at := null;
  return new;
end;
$$;

create trigger scheduled_workouts_reset_reminder
  before update of scheduled_date, scheduled_time on public.scheduled_workouts
  for each row
  when ((old.scheduled_date, old.scheduled_time) is distinct from (new.scheduled_date, new.scheduled_time))
  execute function public.reset_reminder();

-- Envoi -----------------------------------------------------------------------
-- Schéma absent de l'API : rien ici n'est accessible depuis l'app.
create schema if not exists private;

-- Rappels à envoyer maintenant. Un rappel en retard part encore jusqu'au début de la
-- séance, ou un quart d'heure après l'heure prévue.
create view private.due_reminders as
select
  s.id,
  s.user_id,
  coalesce(w.title, s.workout_title, 'Séance d''entraînement') as title,
  to_char(t.starts_local, 'HH24:MI') as starts_at,
  s.scheduled_date > (now() at time zone r.time_zone)::date as is_tomorrow,
  p.endpoint,
  p.p256dh,
  p.auth
from public.scheduled_workouts s
join public.reminder_settings r on r.user_id = s.user_id and r.device = 'WEB'
join public.push_subscriptions p on p.user_id = s.user_id
left join public.workouts w on w.id = s.workout_id
cross join lateral (
  select s.scheduled_date + coalesce(s.scheduled_time, r.default_time) as starts_local
) t
cross join lateral (
  select
    t.starts_local at time zone r.time_zone as starts,
    (t.starts_local at time zone r.time_zone) - make_interval(mins => r.minutes_before) as remind
) u
where s.status = 'pending'
  and s.reminder_sent_at is null
  and s.scheduled_date between current_date - 1 and current_date + 2
  and u.remind <= now()
  and now() < greatest(u.starts, u.remind + interval '15 minutes');

-- Secret partagé entre la tâche planifiée et la fonction send-reminders.
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'reminders_cron_secret');

create function private.check_reminders_secret(p_secret text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_secret is distinct from (
    select decrypted_secret from vault.decrypted_secrets where name = 'reminders_cron_secret'
  ) then
    raise exception 'Secret invalide' using errcode = '42501';
  end if;
end;
$$;

-- Clés VAPID du push web, créées par send-reminders à son premier appel puis gardées
-- dans Vault. Sans clés enregistrées, p_new les enregistre ; sinon il est ignoré.
create function public.reminders_vapid_keys(p_secret text, p_new jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_keys jsonb;
begin
  perform private.check_reminders_secret(p_secret);
  select decrypted_secret::jsonb into v_keys
  from vault.decrypted_secrets where name = 'reminders_vapid_keys';
  if v_keys is null and p_new is not null then
    perform vault.create_secret(p_new::text, 'reminders_vapid_keys');
    v_keys := p_new;
  end if;
  return v_keys;
end;
$$;

revoke execute on function public.reminders_vapid_keys(text, jsonb) from public, anon, authenticated;
grant execute on function public.reminders_vapid_keys(text, jsonb) to service_role;

-- Renvoie les rappels à envoyer et les marque aussitôt, pour qu'aucun ne parte deux fois.
create function public.claim_due_reminders(p_secret text)
returns table (
  id uuid, user_id uuid, title text, starts_at text, is_tomorrow boolean,
  endpoint text, p256dh text, auth text
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform private.check_reminders_secret(p_secret);

  return query
  update public.scheduled_workouts s
  set reminder_sent_at = now()
  from private.due_reminders d
  where s.id = d.id and s.reminder_sent_at is null
  returning d.id, d.user_id, d.title, d.starts_at, d.is_tomorrow, d.endpoint, d.p256dh, d.auth;
end;
$$;

revoke execute on function public.claim_due_reminders(text) from public, anon, authenticated;
grant execute on function public.claim_due_reminders(text) to service_role;

-- Toutes les 5 minutes, la fonction n'est appelée que s'il y a un rappel à envoyer.
select cron.schedule(
  'send-reminders',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := 'https://rkflfzbuqlfcktsmzcxq.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'reminders_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  )
  where exists (select 1 from private.due_reminders)
  $$
);
