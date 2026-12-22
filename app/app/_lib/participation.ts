// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

/**
 * Participer à un événement, côté application. Le serveur décide
 * (lib/iris/participation.ts) ; l'application range et explique.
 *
 * Après la clôture des disponibilités, ne participent que ceux qui se sont
 * déclarés disponibles à la date retenue, et l'organisateur. Les autres
 * gardent l'événement sous les yeux, rangé à part (« Indisponible »), et
 * peuvent en suivre le déroulement sans y prendre part.
 */

export { PHASE_DISPONIBILITES_CLOSES, type Participation } from '@/lib/iris/participation'
