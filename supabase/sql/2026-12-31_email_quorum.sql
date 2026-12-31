-- SPDX-License-Identifier: AGPL-3.0-only
--
-- Email à l'organisateur à la date limite de réponse, quand un quorum est
-- demandé (lib/email/bilan-quorum.ts).
--
-- À exécuter une fois, AVANT de déployer le code qui s'en sert : la création
-- d'un événement écrit la colonne origine. Ré-exécutable sans effet de bord.

-- Interface de création. L'email ne concerne que le site ; l'appli aura des
-- notifications. Null pour les événements antérieurs, qui n'en reçoivent pas.
alter table public.events add column if not exists origine text;

-- Date limite pour laquelle l'email est déjà parti. Repousser la date limite
-- la rend différente : un nouvel email partira à la nouvelle échéance.
alter table public.events add column if not exists bilan_quorum_pour date;
