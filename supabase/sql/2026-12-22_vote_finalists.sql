-- SPDX-License-Identifier: AGPL-3.0-only
--
-- Finalistes figés à l'ouverture du vote (voir lib/iris/vote-finalists.ts).
--
-- À exécuter une fois, AVANT de déployer le code qui s'en sert :
-- Supabase → SQL Editor → New query → coller ce fichier → Run.
-- Ré-exécutable sans effet de bord (if not exists).

create table if not exists public.vote_finalists (
  event_id   uuid        primary key references public.events (id) on delete cascade,
  voter_ids  uuid[]      not null default '{}',
  finalists  jsonb       not null,
  frozen_at  timestamptz not null default now()
);

comment on table public.vote_finalists is
  'Finalistes figés à l''ouverture du vote : scénarios, votants et satisfaction de chacun. Lecture réservée au serveur.';

-- La table contient la satisfaction de chaque participant, qu'aucun autre ne
-- doit voir : RLS activée SANS aucune politique, et aucun droit pour les rôles
-- des navigateurs. Seule la clé de service, utilisée par les routes serveur,
-- y accède.
alter table public.vote_finalists enable row level security;
revoke all on table public.vote_finalists from anon, authenticated;

-- Le projet n'accorde pas de droits automatiques sur les nouvelles tables :
-- sans cette ligne, même la clé de service est refusée (constaté le 22/12/2026).
grant select, insert, update, delete on table public.vote_finalists to service_role;
