// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import ChampAdresse from './ChampAdresse'
import { Choix, ChoixContraintes } from './Choix'
import JeuCartes from './JeuCartes'
import Mascotte, { prechargerMascotte, type Pose } from './Mascotte'
import { TRANSPORTS, enregistrerProfil, type ProfilComplet } from '../_lib/profil'

/**
 * Premier lancement, en dialogue avec Iris, la mascotte : une page par
 * question, où sa bulle réagit d'abord à la réponse précédente. Les faits
 * d'abord (ils ne se devinent pas), puis le jeu de cartes, puis son
 * récapitulatif, qui vaut validation du profil.
 *
 * Les faits sont enregistrés avant le jeu : le jeu copie le budget, le moyen
 * de transport et la distance au démarrage, pour afficher les prix en euros
 * et les trajets en minutes. Une partie déjà commencée reprend directement.
 */

type Faits = Pick<ProfilComplet, 'display_name' | 'zone' | 'home_lat' | 'home_lng' | 'transport' | 'distance_max' | 'budget' | 'hard_constraints'>

type Etat =
  | { nom: 'chargement' }
  | { nom: 'erreur'; message: string }
  | { nom: 'faits'; profil: ProfilComplet; faits: Faits; etape: number; envoi: boolean; echec: string | null }
  | { nom: 'jeu' }

/** Écrans : accueil, cinq faits, présentation du jeu. */
const NB_ETAPES = 7
const BUDGETS = [10, 20, 30, 50, 80]

const REACTION_TRANSPORT: Record<string, string> = {
  foot: 'À pied, c\u2019est noté.',
  transit: 'En transports en commun, c\u2019est noté.',
  car: 'En voiture, c\u2019est noté.',
}

const boutonPrincipal: React.CSSProperties = {
  width: '100%', minHeight: 52, borderRadius: 'var(--app-radius)', background: 'var(--app-grad)', border: 'none',
  color: 'var(--app-on-primary)', fontSize: 'var(--app-text-base)', fontWeight: 700, cursor: 'pointer',
}
const boutonTexte: React.CSSProperties = {
  background: 'none', border: 'none', color: 'var(--app-primary)', fontSize: 'var(--app-text-sm)',
  fontWeight: 600, cursor: 'pointer', minHeight: 44, padding: '0 8px',
}
const champ: React.CSSProperties = {
  width: '100%', padding: '12px 14px', borderRadius: 'var(--app-radius-sm)',
  border: '1.5px solid var(--app-border-strong)', background: 'var(--app-bg-elev)',
  color: 'var(--app-text)', outline: 'none', boxSizing: 'border-box', fontSize: 'var(--app-text-base)',
}
const reponse: React.CSSProperties = { marginTop: 'var(--app-space-6)' }

/** Ce que dit Iris sur une page. */
type Replique = { pose: Pose; grand?: boolean; avant?: string; titre: string; apres?: string[] }

export default function PremiersPas({ retour }: { retour: string }) {
  const router = useRouter()
  const [etat, setEtat] = useState<Etat>({ nom: 'chargement' })

  // Aucun changement d'état avant la première attente : appelée depuis un effet.
  const charger = useCallback(async () => {
    try {
      const enCours = await fetch('/api/question-engine', { cache: 'no-store' })
      if (enCours.status === 401) throw new Error('Ta session a expiré. Reconnecte-toi.')
      const situation = enCours.ok ? await enCours.json() : null
      if (situation?.etat) { setEtat({ nom: 'jeu' }); return }

      const reponse = await fetch('/api/profile', { cache: 'no-store' })
      if (!reponse.ok) throw new Error(reponse.status === 401 ? 'Ta session a expiré. Reconnecte-toi.' : 'Je n\u2019arrive pas à charger ton profil.')
      const profil: ProfilComplet = await reponse.json()
      setEtat({
        nom: 'faits', profil, etape: 0, envoi: false, echec: null,
        faits: {
          display_name: profil.display_name, zone: profil.zone, home_lat: profil.home_lat, home_lng: profil.home_lng,
          // Valeurs du moteur quand le profil n'en a pas.
          transport: profil.transport || 'transit', distance_max: profil.distance_max ?? 15,
          budget: profil.budget ?? 30, hard_constraints: profil.hard_constraints ?? {},
        },
      })
    } catch (e) {
      setEtat({ nom: 'erreur', message: e instanceof Error && e.message ? e.message : 'Pas de connexion. Vérifie ton réseau et réessaie.' })
    }
  }, [])

  // Les mises à jour d'état suivent toutes l'attente du réseau (même règle que l'écran Profil).
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void charger() }, [charger])
  useEffect(() => { prechargerMascotte() }, [])

  if (etat.nom === 'jeu') return <JeuCartes origine="premier_lancement" retour={retour} libelleRetour="Continuer" />

  if (etat.nom === 'chargement' || etat.nom === 'erreur') {
    return (
      <div style={{ maxWidth: 480, margin: '0 auto', padding: 'calc(env(safe-area-inset-top, 0px) + 60px) 20px 24px' }}>
        {etat.nom === 'chargement'
          ? <Mascotte pose="reflexion" grand titre="Un instant…" anime={false} />
          : (
            <>
              <Mascotte pose="reflexion" grand avant="Oups." titre={etat.message} />
              <button type="button" style={{ ...boutonPrincipal, marginTop: 24 }} onClick={() => { setEtat({ nom: 'chargement' }); void charger() }}>
                Réessayer
              </button>
            </>
          )}
      </div>
    )
  }

  const { faits, etape, envoi } = etat
  const modifier = (champs: Partial<Faits>) => setEtat({ ...etat, faits: { ...faits, ...champs } })
  const aller = (n: number) => setEtat({ ...etat, etape: n, echec: null })
  const prenom = faits.display_name?.trim()

  // Fin des faits : enregistrement, puis présentation du jeu.
  async function enregistrerFaits() {
    if (etat.nom !== 'faits') return
    setEtat({ ...etat, envoi: true, echec: null })
    try {
      await enregistrerProfil({ ...etat.profil, ...faits, display_name: prenom ? prenom : null })
      setEtat({ ...etat, envoi: false, echec: null, etape: etape + 1 })
    } catch (e) {
      setEtat({ ...etat, envoi: false, echec: e instanceof Error && e.message ? e.message : 'Enregistrement impossible. Réessaie.' })
    }
  }

  let replique: Replique
  let champs: React.ReactNode = null
  let suivant: { libelle: string; action: () => void } = { libelle: 'Suivant', action: () => aller(etape + 1) }

  switch (etape) {
    case 0:
      replique = {
        pose: 'accueil', grand: true, titre: 'Salut ! Moi, c\u2019est Iris.',
        apres: [
          'Je t\u2019aide à choisir des sorties qui plaisent à tout le groupe : je tiens compte des goûts, du budget et des trajets de chacun, et je veille à ce que ce ne soient pas toujours les mêmes qui cèdent.',
          'Pour ça, j\u2019ai besoin de te connaître un peu : quelques questions pratiques, puis un jeu de cartes. Environ 4 minutes, et tu valides tout à la fin.',
        ],
      }
      suivant = { libelle: 'C\u2019est parti', action: () => aller(1) }
      break
    case 1:
      replique = {
        pose: 'explique', avant: 'Commençons par faire connaissance.', titre: 'Comment tu t\u2019appelles\u00a0?',
        apres: ['Ton prénom ou un pseudo : c\u2019est ce que verront les autres participants.'],
      }
      champs = (
        <input type="text" autoComplete="given-name" aria-label="Prénom ou pseudo" value={faits.display_name ?? ''} placeholder="Prénom ou pseudo"
          onChange={e => modifier({ display_name: e.target.value })} style={champ} maxLength={40} />
      )
      break
    case 2:
      replique = {
        pose: 'tablette',
        avant: prenom ? `Bienvenue, ${prenom} !` : 'Pas de souci, tu pourras le donner plus tard.',
        titre: 'D\u2019où pars-tu en général\u00a0?',
        apres: ['Je calcule les trajets à partir de là. Pour un événement précis, tu pourras donner une autre adresse de départ.'],
      }
      champs = (
        <ChampAdresse libelle={faits.zone} lat={faits.home_lat} lng={faits.home_lng}
          onChange={(zone, home_lat, home_lng) => modifier({ zone, home_lat, home_lng })} />
      )
      if (faits.home_lat === null) suivant = { libelle: 'Passer pour l\u2019instant', action: () => aller(3) }
      break
    case 3:
      replique = {
        pose: 'tablette',
        avant: faits.home_lat !== null ? 'C\u2019est noté.' : 'D\u2019accord, tu pourras l\u2019ajouter plus tard dans ton profil.',
        titre: 'Comment te déplaces-tu\u00a0?',
        apres: ['Pour estimer la durée des trajets.'],
      }
      champs = (
        <>
          <Choix options={TRANSPORTS.map(t => ({ valeur: t.valeur, libelle: t.libelle, detail: t.detail }))}
            valeur={faits.transport ?? 'transit'} onChange={v => modifier({ transport: String(v) })} />
          <label htmlFor="pp-distance" style={{ display: 'flex', justifyContent: 'space-between', gap: 8, margin: 'var(--app-space-6) 0 4px' }}>
            <span style={{ fontSize: 'var(--app-text-base)', color: 'var(--app-text)', fontWeight: 600 }}>Jusqu&apos;où acceptes-tu d&apos;aller&nbsp;?</span>
            <span style={{ flexShrink: 0, fontSize: 'var(--app-text-base)', fontWeight: 700, color: 'var(--app-primary)' }}>{faits.distance_max} km</span>
          </label>
          <input id="pp-distance" type="range" min={1} max={100} step={1} value={faits.distance_max ?? 15}
            onChange={e => modifier({ distance_max: Number(e.target.value) })} />
          <p style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-text-muted)', lineHeight: 1.5, margin: '4px 0 0' }}>
            Au-delà, une activité te plaît nettement moins.
          </p>
        </>
      )
      break
    case 4:
      replique = {
        pose: 'reflexion',
        avant: REACTION_TRANSPORT[faits.transport ?? ''] ?? 'C\u2019est noté.',
        titre: 'Combien dépenses-tu en général pour une sortie\u00a0?',
        apres: ['Par personne. Une activité plus chère comptera moins pour toi, sans être exclue.'],
      }
      champs = (
        <>
          <div style={{ display: 'flex', gap: 'var(--app-space-2)', flexWrap: 'wrap', marginBottom: 'var(--app-space-4)' }}>
            {BUDGETS.map(b => {
              const actif = faits.budget === b
              return (
                <button key={b} type="button" aria-pressed={actif} onClick={() => modifier({ budget: b })} style={{
                  flex: '1 1 0', minWidth: 56, minHeight: 46, borderRadius: 'var(--app-radius-sm)', cursor: 'pointer',
                  border: `1.5px solid ${actif ? 'var(--app-primary)' : 'var(--app-border)'}`,
                  background: actif ? 'rgba(139, 92, 246, 0.16)' : 'transparent',
                  color: actif ? 'var(--app-text)' : 'var(--app-text-muted)', fontSize: 'var(--app-text-sm)', fontWeight: 700,
                }}>{b} €</button>
              )
            })}
          </div>
          <label htmlFor="pp-budget" style={{ display: 'block', fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)', marginBottom: 6 }}>
            Ou un autre montant, en euros
          </label>
          <input id="pp-budget" type="number" inputMode="numeric" min={0} step={5} value={faits.budget ?? ''}
            onChange={e => modifier({ budget: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) })} style={champ} />
        </>
      )
      break
    case 5:
      replique = {
        pose: 'tablette',
        avant: faits.budget !== null ? `${faits.budget} € par sortie, c\u2019est noté.` : 'D\u2019accord, sans budget précis.',
        titre: 'Des contraintes que je dois respecter\u00a0?',
        apres: ['J\u2019écarterai les activités qui ne les respectent pas. Rien à signaler ? Continue simplement.'],
      }
      champs = <ChoixContraintes valeur={faits.hard_constraints} onChange={hard_constraints => modifier({ hard_constraints })} />
      suivant = { libelle: envoi ? 'Enregistrement…' : 'Continuer', action: () => { void enregistrerFaits() } }
      break
    default:
      replique = {
        pose: 'explique', grand: true, avant: 'Merci, c\u2019est tout pour les questions pratiques !', titre: 'Maintenant, le jeu.',
        apres: [
          'Je vais te montrer une trentaine de cartes. Glisse à droite si ça te tente, à gauche si ce n\u2019est pas pour toi, vers le haut si tu adores, vers le bas pour « bof ». Quand je te propose deux sorties, choisis celle que tu préfères. Les boutons font la même chose.',
          'À la fin, je te montre ce que j\u2019ai compris de tes goûts, et tu choisis ce que tu gardes.',
        ],
      }
      suivant = { libelle: 'Commencer le jeu', action: () => setEtat({ nom: 'jeu' }) }
  }

  return (
    <div style={{
      minHeight: '100dvh', display: 'flex', flexDirection: 'column', boxSizing: 'border-box',
      padding: 'calc(env(safe-area-inset-top, 0px) + 12px) 20px calc(env(safe-area-inset-bottom, 0px) + 16px)',
    }}>
      <div style={{ maxWidth: 480, width: '100%', margin: '0 auto', flex: 1, display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44 }}>
          <button type="button" onClick={() => aller(etape - 1)} disabled={etape === 0 || envoi}
            style={{ ...boutonTexte, visibility: etape === 0 ? 'hidden' : 'visible', padding: '0 4px' }}>Retour</button>
          <div aria-hidden="true" style={{ flex: 1, display: 'flex', justifyContent: 'center', gap: 6 }}>
            {Array.from({ length: NB_ETAPES }, (_, i) => (
              <span key={i} style={{
                width: i === etape ? 18 : 6, height: 6, borderRadius: 3, transition: 'width 0.2s',
                background: i <= etape ? 'var(--app-primary)' : 'var(--app-surface-2)',
              }} />
            ))}
          </div>
          <button type="button" onClick={() => router.push(retour)} disabled={envoi} style={{ ...boutonTexte, padding: '0 4px' }}>Plus tard</button>
        </div>

        {/* La clé remonte la page : Iris réapparaît et sa bulle s'écrit à chaque question. */}
        <div key={etape} style={{ flex: 1, paddingTop: replique.grand ? 'var(--app-space-6)' : 'var(--app-space-5)', paddingBottom: 'var(--app-space-5)' }}>
          <Mascotte {...replique} />
          {champs && <div style={reponse}>{champs}</div>}
        </div>

        {etat.echec && (
          <p role="alert" style={{ fontSize: 'var(--app-text-sm)', color: 'var(--app-danger)', margin: '0 0 var(--app-space-3)' }}>{etat.echec}</p>
        )}
        <button type="button" style={{ ...boutonPrincipal, opacity: envoi ? 0.6 : 1 }} disabled={envoi} onClick={suivant.action}>
          {suivant.libelle}
        </button>
      </div>
    </div>
  )
}
