// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Carte } from './Ecran'
import { PHASE_FILTRE } from '../_lib/filtre'
import { PHASE_VOTE } from '../_lib/vote'
import { PHASE_SCENARIOS } from '../_lib/scenarios'
import type { Creneau } from '../_lib/evenement'
import {
  cloturerActivites, cloturerDisponibilites,
  type RattachementGroupe,
} from '../_lib/phases-cloture'

type Etape =
  | { nom: 'repos' }
  | { nom: 'encours' }
  | { nom: 'confirmation'; manquants: number; total: number }
  | { nom: 'rattachement'; extras: { id: string; displayName: string }[]; groupes: { id: string; name: string }[] }
  | { nom: 'profils'; incomplets: { id: string; displayName: string }[] }
  | { nom: 'echec'; message: string }

/**
 * Avancement de l'événement, réservé à l'organisateur.
 *
 * Sans cet écran, un événement créé depuis l'application y restait bloqué à
 * la phase Disponibilités : seul le site pouvait le faire avancer.
 */
export default function ClotureDePhase({
  evenementId, phase, creneaux, quorum, disponibles, onAvance,
}: {
  evenementId: string
  phase: number
  creneaux: Creneau[]
  /** Quorum à atteindre, ou null (lib/iris/quorum.ts). */
  quorum: number | null
  /** Personnes disponibles, par date. */
  disponibles: Record<string, number>
  onAvance: () => void
}) {
  const [etape, setEtape] = useState<Etape>({ nom: 'repos' })
  const [choisi, setChoisi] = useState<string>('')
  const [confirmeActivites, setConfirmeActivites] = useState(false)

  const atteint = (date: string) => quorum === null || (disponibles[date] ?? 0) >= quorum
  const creneau = creneaux.find(c => c.date === choisi && atteint(c.date)) ?? null

  // Après un succès, l'état revient au repos AVANT de recharger l'événement.
  // Sans cela, « encours » survivait au changement de phase, et la carte
  // suivante affichait d'emblée un bouton « Clôture… » grisé et inerte. La
  // page remonte aussi ce composant à chaque phase (key), par sécurité.
  async function cloturerDispos(forcer: boolean, rattachement: RattachementGroupe | null = null) {
    if (!creneau) return
    setEtape({ nom: 'encours' })
    try {
      const resultat = await cloturerDisponibilites(evenementId, creneau, { forcer, rattachement })
      if (resultat.nom === 'confirmation') {
        setEtape({ nom: 'confirmation', manquants: resultat.manquants, total: resultat.total })
      } else if (resultat.nom === 'rattachement') {
        setEtape({ nom: 'rattachement', extras: resultat.extras, groupes: resultat.groupes })
      } else {
        setEtape({ nom: 'repos' })
        onAvance()
      }
    } catch (e) {
      setEtape({ nom: 'echec', message: messageDe(e) })
    }
  }

  async function cloturerActivitesMaintenant(forcer = false) {
    setEtape({ nom: 'encours' })
    try {
      const resultat = await cloturerActivites(evenementId, { forcer })
      if (resultat.nom === 'profils') {
        setEtape({ nom: 'profils', incomplets: resultat.incomplets })
      } else {
        setEtape({ nom: 'repos' })
        setConfirmeActivites(false)
        onAvance()
      }
    } catch (e) {
      setEtape({ nom: 'echec', message: messageDe(e) })
      setConfirmeActivites(false)
    }
  }

  // ── Phase Disponibilités ───────────────────────────────────────────────────
  if (phase === 2) {
    return (
      <Carte style={{ padding: 'var(--app-space-4)', borderColor: 'var(--app-border-strong)' }}>
        <Titre>Clôturer les disponibilités</Titre>
        <p style={{
          fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
          margin: '0 0 var(--app-space-3)', lineHeight: 1.5,
        }}>
          Choisis la date retenue. Elle sera verrouillée, et l&apos;événement
          passera à la proposition d&apos;activités.
          {quorum !== null && ` Quorum\u00a0: ${quorum} personnes disponibles à cette date.`}
        </p>

        {quorum !== null && !creneaux.some(c => atteint(c.date)) && (
          <p style={{
            fontSize: 'var(--app-text-sm)', color: 'var(--app-warning)',
            margin: '0 0 var(--app-space-3)', lineHeight: 1.5,
          }}>
            Aucune date n&apos;atteint encore le quorum. Tu peux attendre d&apos;autres
            réponses, ou, dans les réglages plus bas, repousser l&apos;échéance,
            baisser le quorum ou annuler l&apos;événement.
          </p>
        )}

        {etape.nom === 'rattachement' ? (
          <Rattachement
            extras={etape.extras}
            groupes={etape.groupes}
            onChoix={r => cloturerDispos(true, r)}
          />
        ) : etape.nom === 'confirmation' ? (
          <>
            <p style={{
              fontSize: 'var(--app-text-sm)', color: 'var(--app-warning)',
              margin: '0 0 var(--app-space-3)', lineHeight: 1.5,
            }}>
              {/* Chaîne JavaScript et non texte JSX : SWC, le compilateur de
                  Next.js, supprime l'espace de tête d'un texte qui suit une
                  expression quand il contient une entité et passe à la
                  ligne — d'où « sur 10n'ont » à l'écran. */}
              {`${etape.manquants} participant${etape.manquants > 1 ? 's' : ''} sur ${etape.total} n'${etape.manquants > 1 ? 'ont' : 'a'} pas encore répondu. `}
              Clôturer maintenant les exclura du calcul.
            </p>
            <div style={{ display: 'flex', gap: 'var(--app-space-2)' }}>
              <button type="button" onClick={() => setEtape({ nom: 'repos' })} style={boutonSecondaire}>
                Attendre
              </button>
              <button type="button" onClick={() => cloturerDispos(true)} style={boutonPrincipal(true)}>
                Clôturer quand même
              </button>
            </div>
          </>
        ) : (
          <>
            <div style={{ display: 'grid', gap: 'var(--app-space-2)', marginBottom: 'var(--app-space-3)' }}>
              {creneaux.map(c => {
                const actif = choisi === c.date
                return (
                  <button
                    key={c.date}
                    type="button"
                    aria-pressed={actif}
                    disabled={!atteint(c.date)}
                    onClick={() => { setChoisi(c.date); setEtape({ nom: 'repos' }) }}
                    style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      gap: 'var(--app-space-2)', textAlign: 'left',
                      padding: 'var(--app-space-3)',
                      borderRadius: 'var(--app-radius-sm)',
                      border: `1.5px solid ${actif ? 'var(--app-primary)' : 'var(--app-border)'}`,
                      background: actif ? 'rgba(139, 92, 246, 0.14)' : 'transparent',
                      color: actif ? 'var(--app-text)' : 'var(--app-text-muted)',
                      fontSize: 'var(--app-text-sm)', fontWeight: actif ? 700 : 500,
                      cursor: atteint(c.date) ? 'pointer' : 'default', minWidth: 0,
                      opacity: atteint(c.date) ? 1 : 0.55,
                    }}
                  >
                    <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                      {c.label}
                      {quorum !== null && (
                        <span style={{ display: 'block', fontSize: 'var(--app-text-xs)', fontWeight: 500, color: 'var(--app-text-dim)' }}>
                          {`${disponibles[c.date] ?? 0} disponible${(disponibles[c.date] ?? 0) > 1 ? 's' : ''} sur ${quorum}`}
                        </span>
                      )}
                    </span>
                    <span style={{ flexShrink: 0, fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)' }}>
                      {c.startTime} – {c.endTime}
                    </span>
                  </button>
                )
              })}
            </div>

            <button
              type="button"
              onClick={() => cloturerDispos(false)}
              disabled={!creneau || etape.nom === 'encours'}
              style={boutonPrincipal(creneau !== null && etape.nom !== 'encours')}
            >
              {etape.nom === 'encours' ? 'Clôture…' : 'Clôturer et passer aux activités'}
            </button>
          </>
        )}

        {etape.nom === 'echec' && <Erreur message={etape.message} />}
      </Carte>
    )
  }

  // ── Phase Activités ────────────────────────────────────────────────────────
  if (phase === 3) {
    return (
      <Carte style={{ padding: 'var(--app-space-4)', borderColor: 'var(--app-border-strong)' }}>
        <Titre>Clôturer les activités</Titre>
        <p style={{
          fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
          margin: '0 0 var(--app-space-3)', lineHeight: 1.5,
        }}>
          Plus aucune activité ne pourra être proposée. Le moteur commencera à
          combiner celles qui tiennent ensemble.
        </p>

        {etape.nom === 'profils' ? (
          <>
            <p style={{
              fontSize: 'var(--app-text-sm)', color: 'var(--app-warning)',
              margin: '0 0 var(--app-space-3)', lineHeight: 1.5, overflowWrap: 'anywhere',
            }}>
              {etape.incomplets.length > 1
                ? `${etape.incomplets.length} participants n'ont pas terminé leur profil`
                : "Un participant n'a pas terminé son profil"}
              {etape.incomplets.length > 0 && ` : ${etape.incomplets.map(p => p.displayName).join(', ')}`}.
              {etape.incomplets.length > 1
                ? ' Leurs préférences seraient remplacées par des valeurs neutres, ce qui fausse le calcul.'
                : ' Ses préférences seraient remplacées par des valeurs neutres, ce qui fausse le calcul.'}
            </p>
            <div style={{ display: 'flex', gap: 'var(--app-space-2)' }}>
              <button
                type="button"
                onClick={() => { setEtape({ nom: 'repos' }); setConfirmeActivites(false) }}
                style={boutonSecondaire}
              >
                Attendre
              </button>
              <button type="button" onClick={() => cloturerActivitesMaintenant(true)} style={boutonPrincipal(true)}>
                Clôturer quand même
              </button>
            </div>
          </>
        ) : !confirmeActivites ? (
          <button
            type="button"
            onClick={() => setConfirmeActivites(true)}
            style={boutonPrincipal(true)}
          >
            Clôturer et générer les scénarios
          </button>
        ) : (
          <div style={{ display: 'flex', gap: 'var(--app-space-2)' }}>
            <button type="button" onClick={() => setConfirmeActivites(false)} style={boutonSecondaire}>
              Annuler
            </button>
            <button
              type="button"
              // Jamais la fonction seule : l'événement du clic arriverait en
              // guise de « forcer », toujours vrai, et sauterait la confirmation.
              onClick={() => cloturerActivitesMaintenant()}
              disabled={etape.nom === 'encours'}
              style={boutonPrincipal(etape.nom !== 'encours')}
            >
              {etape.nom === 'encours' ? 'Clôture…' : 'Confirmer'}
            </button>
          </div>
        )}

        {etape.nom === 'echec' && <Erreur message={etape.message} />}
      </Carte>
    )
  }

  // ── Phase Scénarios ────────────────────────────────────────────────────────
  // La validation se fait sur l'écran des scénarios : on ne valide pas une
  // liste sans l'avoir sous les yeux.
  if (phase === PHASE_SCENARIOS) {
    return (
      <Carte style={{ padding: 'var(--app-space-4)', borderColor: 'var(--app-border-strong)' }}>
        <Titre>Valider les scénarios</Titre>
        <p style={{
          fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
          margin: '0 0 var(--app-space-3)', lineHeight: 1.5,
        }}>
          Parcours les scénarios possibles, puis valide la liste depuis leur
          écran — ou rouvre les activités si elle ne convient pas.
        </p>
        <Link
          href={`/app/evenements/${evenementId}/scenarios`}
          style={{
            ...boutonPrincipal(true),
            // Un lien n'hérite pas de la hauteur tactile minimale des boutons.
            minHeight: 48,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            textDecoration: 'none',
          }}
        >
          Ouvrir les scénarios
        </Link>
      </Carte>
    )
  }

  // ── Phase Filtre d'équité ──────────────────────────────────────────────────
  // Même logique : on ouvre le vote, ou on retient le gagnant, finalistes sous
  // les yeux.
  if (phase === PHASE_FILTRE) {
    return (
      <Carte style={{ padding: 'var(--app-space-4)', borderColor: 'var(--app-border-strong)' }}>
        <Titre>Passer au vote</Titre>
        <p style={{
          fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
          margin: '0 0 var(--app-space-3)', lineHeight: 1.5,
        }}>
          Le filtre d&apos;équité a retenu les finalistes. Ouvre le vote depuis
          leur écran — ou retiens directement le scénario s&apos;il est seul.
        </p>
        <Link
          href={`/app/evenements/${evenementId}/filtre`}
          style={{
            ...boutonPrincipal(true),
            minHeight: 48,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            textDecoration: 'none',
          }}
        >
          Ouvrir les finalistes
        </Link>
      </Carte>
    )
  }

  // Le vote se clôt seul : rien à piloter, mais l'organisateur doit le savoir.
  if (phase === PHASE_VOTE) {
    return (
      <Carte style={{ padding: 'var(--app-space-4)', background: 'var(--app-surface-2)' }}>
        <span style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)', lineHeight: 1.6 }}>
          Le vote se clôt tout seul, dès que tout le monde a voté ou à
          l&apos;échéance. Tu n&apos;as rien à faire de plus.
        </span>
      </Carte>
    )
  }

  // Terminé : plus rien à piloter, les résultats ont leur lien sur la page.
  return null
}

/**
 * Rattachement des participants hors groupe.
 *
 * L'historique d'équité se calcule par groupe : laisser quelqu'un hors groupe
 * revient à ce que sa participation ne compte jamais dans son coefficient.
 */
function Rattachement({
  extras, groupes, onChoix,
}: {
  extras: { id: string; displayName: string }[]
  groupes: { id: string; name: string }[]
  onChoix: (r: RattachementGroupe | null) => void
}) {
  const [nouveauNom, setNouveauNom] = useState('')
  const [creation, setCreation] = useState(groupes.length === 0)

  return (
    <>
      <p style={{
        fontSize: 'var(--app-text-sm)', color: 'var(--app-text)',
        margin: '0 0 var(--app-space-2)', lineHeight: 1.5,
      }}>
        {extras.length} personne{extras.length > 1 ? 's' : ''} {extras.length > 1 ? 'ont' : 'a'} participé
        sans appartenir à un groupe : {extras.map(e => e.displayName).join(', ')}.
      </p>
      <p style={{
        fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
        margin: '0 0 var(--app-space-3)', lineHeight: 1.5,
      }}>
        L&apos;équité se calcule par groupe : hors groupe, leur participation ne
        comptera jamais dans leur coefficient.
      </p>

      {!creation && groupes.length > 0 && (
        <div style={{ display: 'grid', gap: 'var(--app-space-2)', marginBottom: 'var(--app-space-3)' }}>
          {groupes.map(g => (
            <button
              key={g.id}
              type="button"
              onClick={() => onChoix({ type: 'existing', groupId: g.id })}
              style={{
                textAlign: 'left', padding: 'var(--app-space-3)',
                borderRadius: 'var(--app-radius-sm)',
                border: '1.5px solid var(--app-border-strong)',
                background: 'transparent', color: 'var(--app-text)',
                fontSize: 'var(--app-text-sm)', fontWeight: 600,
                cursor: 'pointer', minWidth: 0, overflowWrap: 'anywhere',
              }}
            >
              Ajouter à « {g.name} »
            </button>
          ))}
        </div>
      )}

      {creation ? (
        <div style={{ marginBottom: 'var(--app-space-3)' }}>
          <input
            type="text"
            value={nouveauNom}
            onChange={e => setNouveauNom(e.target.value)}
            placeholder="Nom du nouveau groupe"
            autoFocus
            style={champStyle}
          />
          <button
            type="button"
            onClick={() => onChoix({ type: 'new', groupName: nouveauNom.trim() })}
            disabled={!nouveauNom.trim()}
            style={{ ...boutonPrincipal(Boolean(nouveauNom.trim())), marginTop: 'var(--app-space-2)' }}
          >
            Créer et rattacher
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setCreation(true)}
          style={{ ...boutonSecondaire, width: '100%', marginBottom: 'var(--app-space-3)' }}
        >
          Créer un groupe pour elles
        </button>
      )}

      <button
        type="button"
        onClick={() => onChoix({ type: 'none' })}
        style={{
          width: '100%', minHeight: 36,
          borderRadius: 'var(--app-radius-sm)', border: 'none',
          background: 'transparent', color: 'var(--app-text-dim)',
          fontSize: 'var(--app-text-xs)', cursor: 'pointer',
        }}
      >
        Clôturer sans les rattacher
      </button>
    </>
  )
}

function Titre({ children }: { children: React.ReactNode }) {
  return (
    <h2 style={{
      fontSize: 'var(--app-text-xs)', fontWeight: 700, textTransform: 'uppercase',
      letterSpacing: '0.06em', color: 'var(--app-text-dim)',
      margin: '0 0 var(--app-space-2)',
    }}>
      {children}
    </h2>
  )
}

function Erreur({ message }: { message: string }) {
  return (
    <p style={{
      fontSize: 'var(--app-text-xs)', color: 'var(--app-danger)',
      margin: 'var(--app-space-3) 0 0', overflowWrap: 'anywhere', lineHeight: 1.5,
    }}>
      {message}
    </p>
  )
}

function messageDe(e: unknown): string {
  return e instanceof Error && e.message ? e.message : 'Opération impossible.'
}

const champStyle: React.CSSProperties = {
  width: '100%',
  padding: '10px 12px',
  borderRadius: 'var(--app-radius-sm)',
  border: '1.5px solid var(--app-border-strong)',
  background: 'var(--app-bg-elev)',
  color: 'var(--app-text)',
  outline: 'none',
  boxSizing: 'border-box',
}

const boutonSecondaire: React.CSSProperties = {
  flex: '0 0 auto',
  padding: '0 var(--app-space-4)',
  borderRadius: 'var(--app-radius-sm)',
  border: '1.5px solid var(--app-border-strong)',
  background: 'transparent',
  color: 'var(--app-text-muted)',
  fontSize: 'var(--app-text-sm)',
  fontWeight: 600,
  cursor: 'pointer',
}

function boutonPrincipal(actif: boolean): React.CSSProperties {
  return {
    flex: 1, minWidth: 0, width: '100%',
    borderRadius: 'var(--app-radius-sm)', border: 'none',
    background: actif ? 'var(--app-grad)' : 'var(--app-surface-2)',
    color: actif ? 'var(--app-on-primary)' : 'var(--app-text-dim)',
    fontSize: 'var(--app-text-sm)', fontWeight: 700,
    cursor: actif ? 'pointer' : 'default',
  }
}
