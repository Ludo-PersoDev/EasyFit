-- Conserve les progrès quand une séance (modèle) est supprimée.
-- Avant : workouts -> scheduled_workouts -> workout_set_logs s'effaçaient en cascade.
-- Après : les séances déjà réalisées restent, avec leurs séries, sans lien vers le
-- modèle. Seul le planning non réalisé est supprimé.

-- Titre du modèle, recopié au moment de sa suppression (vide tant qu'il existe).
alter table public.scheduled_workouts
  add column workout_title text;

alter table public.scheduled_workouts
  alter column workout_id drop not null;

alter table public.scheduled_workouts
  drop constraint scheduled_workouts_workout_id_fkey,
  add constraint scheduled_workouts_workout_id_fkey
    foreign key (workout_id) references public.workouts (id) on delete set null;

-- S'applique à toute suppression : une séance, ou un programme avec ses séances.
create function public.keep_history_on_workout_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.scheduled_workouts s
  where s.workout_id = old.id
    and s.status is distinct from 'completed'
    and not exists (
      select 1 from public.workout_set_logs l where l.scheduled_workout_id = s.id
    );

  update public.scheduled_workouts
  set workout_title = coalesce(old.title, 'Séance')
  where workout_id = old.id;

  return old;
end;
$$;

revoke execute on function public.keep_history_on_workout_delete() from public, anon, authenticated;

create trigger keep_history_before_delete
  before delete on public.workouts
  for each row execute function public.keep_history_on_workout_delete();
