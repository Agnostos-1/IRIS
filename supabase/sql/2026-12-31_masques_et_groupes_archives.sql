-- SPDX-License-Identifier: AGPL-3.0-only
--
-- Deux ajouts du 31/12/2026, pour l'appli :
--   1. les événements qu'une personne a masqués de sa liste (privé : personne
--      d'autre ne le voit, et l'événement n'en est pas modifié) ;
--   2. l'archivage d'un groupe supprimé par son propriétaire : le groupe
--      disparaît des listes et son lien d'invitation ne marche plus, mais ses
--      événements, leurs réponses et l'historique d'équité restent intacts
--      (lib/groupes-sortie.ts).
--
-- À exécuter une fois, AVANT de déployer le code qui s'en sert :
-- Supabase → SQL Editor → New query → coller ce fichier → Run.
-- Ré-exécutable sans effet de bord.

begin;

-- 1. Événements masqués
create table if not exists public.evenements_masques (
  user_id    uuid        not null references public.users (id) on delete cascade,
  event_id   uuid        not null references public.events (id) on delete cascade,
  masque_le  timestamptz not null default now(),
  primary key (user_id, event_id)
);

-- Lue et écrite seulement par les routes du serveur (clé de service), comme
-- les tables du Question Engine.
alter table public.evenements_masques enable row level security;
revoke all on table public.evenements_masques from anon, authenticated;
grant select, insert, update, delete on table public.evenements_masques to service_role;

-- 2. Groupes archivés
alter table public.groups
  add column if not exists deleted_at timestamptz;

commit;
