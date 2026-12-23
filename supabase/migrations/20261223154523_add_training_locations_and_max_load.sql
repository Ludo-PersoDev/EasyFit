-- Plusieurs lieux d'entraînement par profil, en reprenant le choix déjà enregistré.
-- L'ancienne colonne training_location est conservée : la version en ligne l'utilise
-- encore jusqu'au déploiement. Elle pourra être supprimée ensuite.
alter table public.profiles
  add column if not exists training_locations text[] not null default '{}'
  check (training_locations <@ array['HOME', 'OUTDOOR', 'GYM']);

update public.profiles
  set training_locations = array[training_location]
  where training_location is not null and training_locations = '{}';

-- Charge max disponible par matériel, en kg, ex. {"DUMBBELLS": 20, "BARBELL": 60}.
-- Utilisée pour les séances à la maison. Vide = pas de limite connue.
alter table public.profiles
  add column if not exists equipment_max_load jsonb not null default '{}'::jsonb
  check (jsonb_typeof(equipment_max_load) = 'object');

-- Lieu prévu pour une séance générée. Null pour les séances existantes ou manuelles.
alter table public.workouts
  add column if not exists training_location text
  check (training_location in ('HOME', 'OUTDOOR', 'GYM'));
