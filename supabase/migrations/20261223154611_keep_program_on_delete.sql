-- Permet de suivre les progrès d'un programme même après sa suppression, ou après
-- celle d'une de ses séances. Migration additive, à appliquer avant le code.

-- Remplis au moment d'une suppression (vides tant que le lien existe).
-- program_id n'a volontairement pas de clé étrangère : il survit au programme et
-- distingue deux programmes supprimés qui portaient le même titre.
alter table public.scheduled_workouts
  add column program_id uuid,
  add column program_title text;

-- Suppression d'une séance : recopie aussi son programme.
create or replace function public.keep_history_on_workout_delete()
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
  set workout_title = coalesce(old.title, 'Séance'),
      program_id = coalesce(program_id, old.program_id)
  where workout_id = old.id;

  return old;
end;
$$;

-- Suppression d'un programme : ses séances réalisées gardent son titre, que les
-- modèles soient conservés ou non.
create function public.keep_history_on_program_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.scheduled_workouts s
  set program_id = old.id,
      program_title = old.title
  where s.program_id = old.id
    or (
      s.program_id is null
      and s.workout_id in (select w.id from public.workouts w where w.program_id = old.id)
      and (
        s.status = 'completed'
        or exists (select 1 from public.workout_set_logs l where l.scheduled_workout_id = s.id)
      )
    );

  return old;
end;
$$;

revoke execute on function public.keep_history_on_program_delete() from public, anon, authenticated;

create trigger keep_history_before_program_delete
  before delete on public.programs
  for each row execute function public.keep_history_on_program_delete();
