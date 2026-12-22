-- SPDX-License-Identifier: AGPL-3.0-only
--
-- Le filtre d'équité est figé dès la validation des scénarios, et plus
-- seulement à l'ouverture du vote (voir lib/iris/vote-finalists.ts) : en plus
-- des finalistes, on garde l'évaluation de tous les scénarios, que l'écran du
-- filtre affiche.
--
-- À exécuter une fois, APRÈS 2026-12-22_vote_finalists.sql et AVANT de
-- déployer le code qui s'en sert. Ré-exécutable sans effet de bord.

alter table public.vote_finalists add column if not exists evaluation jsonb;

comment on table public.vote_finalists is
  'Filtre d''équité figé à la validation des scénarios : évaluation, finalistes, votants et satisfaction de chacun. Lecture réservée au serveur.';
