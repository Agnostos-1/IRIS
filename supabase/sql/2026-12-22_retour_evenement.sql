-- SPDX-License-Identifier: AGPL-3.0-only
--
-- Retour après l'événement (étape 7 du Question Engine) : une partie de plus,
-- d'origine « retour », liée à un événement terminé (voir
-- lib/question-engine/retour.ts et docs/question-engine.md).
--
-- À exécuter une fois, APRÈS 2026-12-22_question_engine.sql et AVANT de
-- déployer le code qui s'en sert :
-- Supabase → SQL Editor → New query → coller ce fichier → Run.
-- Ré-exécutable sans effet de bord.

begin;

-- L'événement sur lequel porte un retour (vide pour une partie du jeu).
alter table public.question_engine_parcours
  add column if not exists event_id uuid references public.events (id) on delete cascade;

-- Troisième origine, et un événement si et seulement si c'est un retour.
alter table public.question_engine_parcours
  drop constraint if exists question_engine_parcours_origine_check;
alter table public.question_engine_parcours
  add constraint question_engine_parcours_origine_check
  check (origine in ('premier_lancement', 'affiner', 'retour'));

alter table public.question_engine_parcours
  drop constraint if exists question_engine_parcours_retour_evenement;
alter table public.question_engine_parcours
  add constraint question_engine_parcours_retour_evenement
  check ((origine = 'retour') = (event_id is not null));

-- Une seule partie du jeu en cours par personne ; un retour en cours ne compte
-- pas (il ne doit pas empêcher de jouer, ni l'inverse).
drop index if exists public.question_engine_parcours_en_cours;
create unique index question_engine_parcours_en_cours
  on public.question_engine_parcours (user_id)
  where termine_le is null and origine <> 'retour';

-- Un seul retour par personne et par événement, terminé ou non.
create unique index if not exists question_engine_parcours_retour_unique
  on public.question_engine_parcours (user_id, event_id)
  where origine = 'retour';

commit;
