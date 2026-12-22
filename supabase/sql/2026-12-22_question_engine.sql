-- SPDX-License-Identifier: AGPL-3.0-only
--
-- Réponses au Question Engine, le jeu de cartes qui propose des valeurs pour
-- le profil (voir lib/question-engine/stockage.ts et docs/question-engine.md).
--
-- À exécuter une fois, AVANT de déployer le code qui s'en sert :
-- Supabase → SQL Editor → New query → coller ce fichier → Run.
-- Ré-exécutable sans effet de bord (if not exists).

-- Un parcours = une partie du jeu (premier lancement, ou bouton « Affiner mes
-- préférences »). Le profil de départ y est copié : l'estimation part de lui,
-- et il faut pouvoir refaire le calcul plus tard, même si le profil a changé.
create table if not exists public.question_engine_parcours (
  id              uuid        primary key default gen_random_uuid(),
  user_id         uuid        not null references public.users (id) on delete cascade,
  origine         text        not null check (origine in ('premier_lancement', 'affiner')),
  version_banque  integer     not null,
  depart          jsonb       not null,
  commence_le     timestamptz not null default now(),
  termine_le      timestamptz,
  -- Ce qui a été écrit dans le profil après accord, ligne par ligne (étape 5).
  applique_le     timestamptz,
  applique        jsonb
);

comment on table public.question_engine_parcours is
  'Parties du Question Engine : profil de départ, dates, et ce qui a été appliqué au profil après accord. Lecture réservée au serveur.';

-- Un seul parcours en cours par personne : une reprise retrouve toujours le
-- même, y compris si deux démarrages arrivent en même temps.
create unique index if not exists question_engine_parcours_en_cours
  on public.question_engine_parcours (user_id) where termine_le is null;

create index if not exists question_engine_parcours_par_personne
  on public.question_engine_parcours (user_id, commence_le desc);

-- Une ligne par réponse, dans l'ordre (rang 0, 1, 2…). La clé (parcours, rang)
-- empêche deux réponses simultanées d'occuper la même place ; une question
-- n'a qu'une réponse par parcours.
create table if not exists public.question_engine_reponses (
  parcours_id  uuid        not null references public.question_engine_parcours (id) on delete cascade,
  rang         smallint    not null check (rang >= 0),
  question     text        not null,
  reponse      text        not null check (reponse in ('non', 'bof', 'oui', 'adore', 'gauche', 'droite', 'les_deux', 'aucun', 'passe')),
  -- Types et ambiances réellement montrés (paires seulement), pour refaire le
  -- calcul à l'identique même si les règles de choix des activités changent.
  presente     jsonb,
  repondu_le   timestamptz not null default now(),
  primary key (parcours_id, rang),
  unique (parcours_id, question)
);

comment on table public.question_engine_reponses is
  'Réponses brutes au Question Engine, dans l''ordre, avec ce qui a été présenté. Lecture réservée au serveur.';

-- Les réponses révèlent les goûts de chacun : RLS activée SANS aucune
-- politique, et aucun droit pour les rôles des navigateurs. Seule la clé de
-- service, utilisée par les routes serveur, y accède.
alter table public.question_engine_parcours enable row level security;
alter table public.question_engine_reponses enable row level security;
revoke all on table public.question_engine_parcours from anon, authenticated;
revoke all on table public.question_engine_reponses from anon, authenticated;

-- Le projet n'accorde pas de droits automatiques sur les nouvelles tables :
-- sans ces lignes, même la clé de service est refusée (constaté le 22/12/2026).
grant select, insert, update, delete on table public.question_engine_parcours to service_role;
grant select, insert, update, delete on table public.question_engine_reponses to service_role;
