-- Active la Row Level Security sur les tables qui en étaient dépourvues
-- et réécrit les policies existantes avec (select auth.uid()) (advisor auth_rls_initplan).
-- Chaque utilisateur connecté ne voit et ne modifie que ses propres lignes.
-- Le catalogue d'exercices est en lecture seule pour les utilisateurs connectés ;
-- seul le service_role (script wger.py) l'alimente, il ignore la RLS.

-- profiles ------------------------------------------------------------------
alter table public.profiles enable row level security;

create policy "profiles_select_own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "profiles_delete_own" on public.profiles
  for delete to authenticated using ((select auth.uid()) = id);

-- body_measurements ---------------------------------------------------------
alter table public.body_measurements enable row level security;

create policy "body_measurements_own" on public.body_measurements
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- workout_set_logs ----------------------------------------------------------
alter table public.workout_set_logs enable row level security;

create policy "workout_set_logs_own" on public.workout_set_logs
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- exercises (catalogue partagé, lecture seule) -------------------------------
drop policy if exists "Anyone can view exercises" on public.exercises;
alter table public.exercises enable row level security;

create policy "exercises_read_authenticated" on public.exercises
  for select to authenticated using (true);

-- Policies existantes : même logique, réécrites pour la performance ------------
drop policy if exists "Users can manage their own workouts" on public.workouts;
create policy "workouts_own" on public.workouts
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "Users can manage their own scheduled workouts" on public.scheduled_workouts;
create policy "scheduled_workouts_own" on public.scheduled_workouts
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "Users can manage their own workout exercises" on public.workout_exercises;
create policy "workout_exercises_own" on public.workout_exercises
  for all to authenticated
  using (exists (
    select 1 from public.workouts w
    where w.id = workout_exercises.workout_id and w.user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.workouts w
    where w.id = workout_exercises.workout_id and w.user_id = (select auth.uid())
  ));
