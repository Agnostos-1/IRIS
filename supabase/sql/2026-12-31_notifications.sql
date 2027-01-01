-- SPDX-License-Identifier: AGPL-3.0-only
--
-- Notifications de l'appli (lib/notifications/) :
--   1. les appareils abonnés : un par navigateur ou appli installée ;
--   2. les types de notification que chacun a désactivés.
--
-- À exécuter une fois, AVANT de déployer le code qui s'en sert :
-- Supabase → SQL Editor → New query → coller ce fichier → Run.
-- Ré-exécutable sans effet de bord.

begin;

-- endpoint : adresse secrète fournie par le navigateur (Google, Apple,
-- Mozilla, Microsoft). p256dh et auth : clés avec lesquelles le message est
-- chiffré, pour que ce service ne puisse pas le lire.
create table if not exists public.push_abonnements (
  endpoint  text        primary key,
  user_id   uuid        not null references public.users (id) on delete cascade,
  p256dh    text        not null,
  auth      text        not null,
  vu_le     timestamptz not null default now()
);
create index if not exists push_abonnements_user_id on public.push_abonnements (user_id);

create table if not exists public.notifications_reglages (
  user_id      uuid   primary key references public.users (id) on delete cascade,
  desactivees  text[] not null default '{}'
);

-- Lues et écrites seulement par les routes du serveur (clé de service).
alter table public.push_abonnements       enable row level security;
alter table public.notifications_reglages enable row level security;
revoke all on table public.push_abonnements, public.notifications_reglages from anon, authenticated;
grant select, insert, update, delete on table public.push_abonnements, public.notifications_reglages to service_role;

commit;
