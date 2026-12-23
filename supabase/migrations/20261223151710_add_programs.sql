-- Regroupe les séances dans des programmes.
-- Migration additive : l'ancienne version de l'app continue de fonctionner.

-- programs --------------------------------------------------------------------
create table public.programs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  created_at timestamptz not null default now(),
  -- Cible de la clé étrangère composite ci-dessous.
  unique (id, user_id)
);

create index programs_user_id_idx on public.programs (user_id);

alter table public.programs enable row level security;

create policy "programs_own" on public.programs
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.programs to authenticated;

-- workouts --------------------------------------------------------------------
-- program_id reste vide pour les séances créées à la main.
alter table public.workouts
  add column program_id uuid,
  add column program_position integer;

-- La clé porte aussi sur user_id : une séance ne peut rejoindre qu'un programme
-- du même utilisateur. Supprimer un programme détache ses séances sans les effacer.
alter table public.workouts
  add constraint workouts_program_fkey
  foreign key (program_id, user_id) references public.programs (id, user_id)
  on delete set null (program_id);

create index workouts_program_id_idx on public.workouts (program_id);
