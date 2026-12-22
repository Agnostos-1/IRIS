// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import { useEffect, useRef } from 'react'
import './demarrage-logo.css'

/**
 * Écran de démarrage de l'appli installée : logo sur fond blanc, spirale qui
 * tourne (styles dans app-theme.css). Présent dans le HTML envoyé par le
 * serveur, il s'affiche dès le premier rendu, avant que le JavaScript ne soit
 * prêt ; il s'efface quand la page devient interactive. Les navigations
 * suivantes gardent le layout, donc ne le remontrent pas.
 */
export default function Demarrage() {
  const ecran = useRef<HTMLDivElement>(null)
  // Classe posée directement : le composant n'a pas d'état et ne se
  // réaffiche jamais, React ne la retire donc pas.
  useEffect(() => { ecran.current?.classList.add('iris-demarrage-fini') }, [])
  return (
    <div ref={ecran} className="iris-demarrage" aria-hidden="true">
      <div className="iris-demarrage-logo">
        <span className="iris-demarrage-spirale" />
        <span className="iris-demarrage-pupille" />
      </div>
    </div>
  )
}
