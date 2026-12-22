// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { estMobile } from '@/lib/appareil'
import Installation from './Installation'

/**
 * Installer l'appli (/app/installer), version téléphone.
 *
 * Dans la portée du manifeste, pour que Chrome puisse proposer l'installation
 * depuis la page même ; ouverte sans connexion (voir proxy.ts). Un ordinateur
 * est renvoyé vers /telecharger, la page du site, qui renvoie elle-même un
 * téléphone ici.
 */
export default async function InstallerPage() {
  if (!estMobile((await headers()).get('user-agent'))) redirect('/telecharger')
  return <Installation />
}
