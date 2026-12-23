-- Lieu d'entraînement choisi à l'onboarding : chez soi, en extérieur ou en salle.
-- Nullable : les profils existants restent valides tant que le choix n'est pas fait.
alter table public.profiles
  add column if not exists training_location text
  check (training_location in ('HOME', 'OUTDOOR', 'GYM'));
