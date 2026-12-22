// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { Carte } from '../../../_components/Ecran'
import { Chevron, Etapes, Frise, pluriel } from '../../../_components/Journee'
import { pourcent } from '../../../_lib/filtre'
import {
  chargerResultats, duelsUniques, estAucun, estNeutre, libelleCandidat, phraseCoefficient, phraseMethode, tendance,
  type DetailVote, type DonneesResultats, type Duel, type Equite, type MethodeVote,
} from '../../../_lib/resultats'

/**
 * Résultats d'un événement terminé.
 *
 * Même contenu que la page du site, réorganisé pour un téléphone : la
 * matrice des duels, un tableau qui se lit en largeur, devient une liste
 * d'une ligne par paire. Rien ne s'y modifie : le scénario retenu est une
 * photographie prise à la conclusion.
 */

type Etat =
  | { nom: 'chargement' }
  | { nom: 'erreur'; message: string }
  | { nom: 'pret'; donnees: DonneesResultats }

export default function ResultatsApp() {
  const params = useParams<{ id: string }>()
  const [etat, setEtat] = useState<Etat>({ nom: 'chargement' })

  const charger = useCallback(async () => {
    try {
      setEtat({ nom: 'pret', donnees: await chargerResultats(params.id) })
    } catch (e) {
      setEtat({
        nom: 'erreur',
        message: e instanceof Error && e.message ? e.message : 'Connexion impossible.',
      })
    }
  }, [params.id])

  // Les mises à jour d'état suivent toutes l'await.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { charger() }, [charger])

  const donnees = etat.nom === 'pret' ? etat.donnees : null

  return (
    <div style={{
      maxWidth: 560, margin: '0 auto', minWidth: 0,
      padding: 'calc(env(safe-area-inset-top, 0px) + var(--app-space-5)) var(--app-space-5) 0',
    }}>
      <Link href={`/app/evenements/${params.id}`} style={{
        display: 'inline-flex', alignItems: 'center', gap: 6,
        fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
        textDecoration: 'none', marginBottom: 'var(--app-space-4)',
        WebkitTapHighlightColor: 'transparent',
      }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 18l-6-6 6-6" />
        </svg>
        {donnees?.evenement.name ?? 'Retour'}
      </Link>

      <h1 style={{
        fontSize: 'var(--app-text-xl)', fontWeight: 800, letterSpacing: '-0.02em',
        color: 'var(--app-text)', margin: '0 0 var(--app-space-2)',
      }}>
        Résultats
      </h1>

      {etat.nom === 'chargement' && (
        <Carte>
          <span style={{ fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)' }}>
            Chargement des résultats…
          </span>
        </Carte>
      )}

      {etat.nom === 'erreur' && (
        <Carte>
          <p style={{
            fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
            margin: '0 0 var(--app-space-4)', lineHeight: 1.6,
          }}>
            {etat.message}
          </p>
          <div style={{ display: 'grid', gap: 'var(--app-space-2)' }}>
            <button
              type="button"
              onClick={() => { setEtat({ nom: 'chargement' }); charger() }}
              style={boutonPlein}
            >
              Réessayer
            </button>
            <Link href={`/app/evenements/${params.id}`} style={lienContour}>
              Retour à l&apos;événement
            </Link>
          </div>
        </Carte>
      )}

      {donnees?.issue === 'scenario' && <AvecGagnant donnees={donnees} />}
      {donnees?.issue === 'aucun' && <SansGagnant donnees={donnees} />}
    </div>
  )
}

// ── Un scénario retenu ─────────────────────────────────────────────────────

function AvecGagnant({ donnees }: { donnees: Extract<DonneesResultats, { issue: 'scenario' }> }) {
  const { evenement, scenario, maSatisfaction, mediane, nbParticipants, equite, methode, vote } = donnees

  return (
    <>
      <p style={{
        fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
        margin: '0 0 var(--app-space-5)', lineHeight: 1.6,
      }}>
        {`C\u2019est décidé : ${scenario.dayLabel}, ${pluriel(nbParticipants, 'participant', 'participants')}.`}
      </p>

      <div style={{ display: 'grid', gap: 'var(--app-space-3)', paddingBottom: 'var(--app-space-8)' }}>
        <Carte style={{ padding: 'var(--app-space-4)', borderColor: 'var(--app-primary)' }}>
          <h2 style={{ ...titreSection, margin: '0 0 var(--app-space-3)' }}>Programme retenu</h2>
          <Frise scenario={scenario} />
          <Etapes scenario={scenario} />
        </Carte>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--app-space-3)' }}>
          <Tuile
            libelle="Ma satisfaction"
            valeur={maSatisfaction ? pourcent(maSatisfaction.value) : '—'}
            note={maSatisfaction
              ? (estNeutre(maSatisfaction.ri) ? null : `Coefficient appliqué : ${coefficient(maSatisfaction.ri)}`)
              : 'Vous ne participiez pas'}
          />
          <Tuile
            libelle="Satisfaction du groupe"
            valeur={pourcent(scenario.groupScore)}
            note="Moyenne géométrique pondérée"
          />
        </div>

        <CommentObtenu methode={methode} vote={vote} issue="scenario" />

        <BlocEquite participe={maSatisfaction !== null} ri={maSatisfaction?.ri ?? 1} mediane={mediane} equite={equite} />

        <Link href={`/app/evenements/${evenement.id}/filtre`} style={lienContour}>
          Voir le filtre d&apos;équité
        </Link>
        <Link href={`/app/evenements/${evenement.id}`} style={lienContour}>
          Retour à l&apos;événement
        </Link>
      </div>
    </>
  )
}

function Tuile({ libelle, valeur, note }: { libelle: string; valeur: string; note: string | null }) {
  return (
    <Carte style={{ padding: 'var(--app-space-4)', textAlign: 'center' }}>
      <div style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)' }}>{libelle}</div>
      <div style={{
        fontSize: 'var(--app-text-2xl)', fontWeight: 800, color: 'var(--app-text)',
        margin: 'var(--app-space-1) 0 0',
      }}>
        {valeur}
      </div>
      {note && (
        <div style={{
          fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
          marginTop: 'var(--app-space-1)', lineHeight: 1.4, overflowWrap: 'anywhere',
        }}>
          {note}
        </div>
      )}
    </Carte>
  )
}

// ── « Aucun de ces scénarios » l'a emporté ─────────────────────────────────

function SansGagnant({ donnees }: { donnees: Extract<DonneesResultats, { issue: 'aucun' }> }) {
  const { evenement, methode, vote } = donnees
  return (
    <div style={{ display: 'grid', gap: 'var(--app-space-3)', paddingBottom: 'var(--app-space-8)' }}>
      <Carte style={{ padding: 'var(--app-space-4)', borderColor: 'rgba(248, 113, 113, 0.4)' }}>
        <p style={{ fontSize: 'var(--app-text-sm)', color: 'var(--app-text)', margin: 0, lineHeight: 1.6 }}>
          Aucun scénario n&apos;a convaincu le groupe : « Aucun de ces scénarios » a
          remporté le vote. L&apos;événement est revenu aux activités pour proposer
          d&apos;autres idées.
        </p>
      </Carte>

      <CommentObtenu methode={methode} vote={vote} issue="aucun" />

      <Link href={`/app/evenements/${evenement.id}/activites`} style={lienPlein}>
        Proposer des activités
      </Link>
      <Link href={`/app/evenements/${evenement.id}`} style={lienContour}>
        Retour à l&apos;événement
      </Link>
    </div>
  )
}

// ── Comment le résultat a été obtenu ───────────────────────────────────────

function CommentObtenu({
  methode, vote, issue,
}: {
  methode: MethodeVote | null
  vote: DetailVote | null
  issue: 'scenario' | 'aucun'
}) {
  const [ouvert, setOuvert] = useState(false)
  const phrase = phraseMethode(methode, issue)
  if (!phrase) return null
  const classement = vote?.classement ?? []
  const duels = vote ? duelsUniques(vote) : []

  return (
    <Carte style={{ padding: 'var(--app-space-4)' }}>
      <h2 style={{ ...titreSection, margin: '0 0 var(--app-space-3)' }}>Comment ce résultat a été obtenu</h2>
      <p style={{ fontSize: 'var(--app-text-sm)', color: 'var(--app-text)', margin: 0, lineHeight: 1.6 }}>
        {phrase}
      </p>

      {classement.length > 1 && (
        <ol style={{ listStyle: 'none', padding: 0, margin: 'var(--app-space-4) 0 0', display: 'grid', gap: 'var(--app-space-2)' }}>
          {classement.map((c, i) => {
            const premier = i === 0
            const couleur = premier ? (estAucun(c.id) ? 'var(--app-danger)' : 'var(--app-success)') : 'var(--app-text-dim)'
            return (
              <li key={c.id} style={{
                display: 'flex', alignItems: 'flex-start', gap: 'var(--app-space-3)',
                padding: 'var(--app-space-3)', borderRadius: 'var(--app-radius-sm)',
                background: 'var(--app-surface-2)',
                border: `1px solid ${premier ? couleur : 'transparent'}`,
              }}>
                <span style={{ fontSize: 'var(--app-text-sm)', fontWeight: 800, color: couleur, minWidth: 16 }}>
                  {i + 1}
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{
                    fontSize: 'var(--app-text-sm)', fontWeight: premier ? 700 : 500,
                    color: 'var(--app-text)', overflowWrap: 'anywhere',
                  }}>
                    {libelleCandidat(c.id, c.label)}
                  </div>
                  <div style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-text-muted)', marginTop: 2 }}>
                    {bilan(c.wins, c.losses, c.ties)}
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
      )}

      {duels.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={ouvert}
            onClick={() => setOuvert(o => !o)}
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              gap: 'var(--app-space-2)', width: '100%', minHeight: 44,
              marginTop: 'var(--app-space-3)', padding: 0,
              background: 'none', border: 'none', cursor: 'pointer',
              fontSize: 'var(--app-text-sm)', fontWeight: 600, color: 'var(--app-primary)',
              WebkitTapHighlightColor: 'transparent',
            }}
          >
            {`Détail des duels (${duels.length})`}
            <Chevron ouvert={ouvert} />
          </button>
          {ouvert && (
            <div style={{ display: 'grid', gap: 'var(--app-space-2)' }}>
              {duels.map(d => <LigneDuel key={`${d.a.id}|${d.b.id}`} duel={d} />)}
              <p style={{
                fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
                margin: 'var(--app-space-1) 0 0', lineHeight: 1.6,
              }}>
                Pour chaque paire, le nombre de votants qui classent l&apos;un devant
                l&apos;autre. Qui n&apos;a pas voté compte avec le classement de sa
                satisfaction calculée.
              </p>
            </div>
          )}
        </>
      )}
    </Carte>
  )
}

function LigneDuel({ duel }: { duel: Duel }) {
  const ligne = (cote: 'a' | 'b') => {
    const camp = duel[cote]
    const gagne = duel.gagnant === cote
    return (
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
        gap: 'var(--app-space-3)', fontSize: 'var(--app-text-sm)',
      }}>
        <span style={{
          color: 'var(--app-text)', fontWeight: gagne ? 700 : 400,
          minWidth: 0, overflowWrap: 'anywhere',
        }}>
          {camp.label}
        </span>
        <span style={{
          flexShrink: 0, fontWeight: gagne ? 700 : 400,
          color: gagne ? 'var(--app-success)' : 'var(--app-text-muted)',
        }}>
          {pluriel(camp.voix, 'voix', 'voix')}
        </span>
      </div>
    )
  }
  return (
    <div style={{
      display: 'grid', gap: 'var(--app-space-1)',
      padding: 'var(--app-space-3)', borderRadius: 'var(--app-radius-sm)',
      background: 'var(--app-surface-2)',
    }}>
      {ligne('a')}
      {ligne('b')}
      {duel.gagnant === null && (
        <span style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)' }}>Égalité</span>
      )}
    </div>
  )
}

function bilan(victoires: number, defaites: number, egalites: number): string {
  const parties = [pluriel(victoires, 'victoire', 'victoires'), pluriel(defaites, 'défaite', 'défaites')]
  if (egalites > 0) parties.push(pluriel(egalites, 'égalité', 'égalités'))
  return parties.join(', ')
}

// ── Équité ─────────────────────────────────────────────────────────────────

function BlocEquite({
  participe, ri, mediane, equite,
}: {
  participe: boolean
  ri: number
  mediane: number | null
  equite: Equite
}) {
  return (
    <Carte style={{ padding: 'var(--app-space-4)' }}>
      <h2 style={{ ...titreSection, margin: '0 0 var(--app-space-3)' }}>Équité et historique</h2>
      <p style={{ fontSize: 'var(--app-text-sm)', color: 'var(--app-text)', margin: '0 0 var(--app-space-4)', lineHeight: 1.6 }}>
        {participe
          ? phraseCoefficient(ri)
          : 'Vous ne participiez pas à cet événement : il ne compte pas dans votre coefficient d\u2019équité.'}
      </p>

      <div style={{ display: 'grid', gap: 'var(--app-space-2)' }}>
        {mediane !== null && (
          <LigneValeur cle="Médiane des satisfactions individuelles" valeur={pourcent(mediane)} />
        )}
        {participe && (
          <>
            <h3 style={{
              fontSize: 'var(--app-text-xs)', fontWeight: 600, color: 'var(--app-text-dim)',
              margin: 'var(--app-space-3) 0 0',
            }}>
              Votre coefficient : appliqué, puis mis à jour
            </h3>
            <LigneEvolution cle="Global, tous groupes confondus" avant={equite.global.avant} apres={equite.global.apres} />
            {equite.parGroupe.map(g => (
              <LigneEvolution key={g.groupId} cle={g.groupName} avant={g.avant} apres={g.apres} />
            ))}
          </>
        )}
      </div>

      <div style={{
        display: 'grid', gap: 'var(--app-space-2)', marginTop: 'var(--app-space-4)',
        fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)', lineHeight: 1.6,
      }}>
        {participe && (
          <p style={{ margin: 0 }}>
            « Appliqué » a servi au calcul de ce résultat ; « mis à jour »
            s&apos;appliquera au prochain événement. Une hausse vous favorisera
            davantage la prochaine fois, une baisse tempérera légèrement en faveur
            des autres.
          </p>
        )}
        <p style={{ margin: 0 }}>
          Le coefficient compare chaque satisfaction à la médiane ci-dessus, pas à
          la satisfaction du groupe affichée plus haut : celle-ci est une moyenne
          géométrique pondérée, qui sert à choisir le scénario. Les deux ne bougent
          pas forcément ensemble.
        </p>
      </div>
    </Carte>
  )
}

function LigneEvolution({ cle, avant, apres }: { cle: string; avant: number; apres: number }) {
  const sens = tendance(avant, apres)
  const couleur = sens === 'hausse' ? 'var(--app-success)' : sens === 'baisse' ? 'var(--app-warning)' : 'var(--app-text)'
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
      gap: 'var(--app-space-3)', fontSize: 'var(--app-text-sm)',
    }}>
      <span style={{ color: 'var(--app-text-muted)', minWidth: 0, overflowWrap: 'anywhere' }}>{cle}</span>
      <span
        aria-label={`de ${coefficient(avant)} à ${coefficient(apres)}`}
        style={{ flexShrink: 0, whiteSpace: 'nowrap' }}
      >
        <span style={{ color: 'var(--app-text-dim)' }}>{coefficient(avant)}</span>
        <span aria-hidden="true" style={{ color: 'var(--app-text-dim)' }}>{' \u2192 '}</span>
        <span style={{ color: couleur, fontWeight: 700 }}>{coefficient(apres)}</span>
      </span>
    </div>
  )
}

function LigneValeur({ cle, valeur }: { cle: string; valeur: string }) {
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', gap: 'var(--app-space-3)',
      fontSize: 'var(--app-text-sm)',
    }}>
      <span style={{ color: 'var(--app-text-muted)', minWidth: 0, overflowWrap: 'anywhere' }}>{cle}</span>
      <span style={{ color: 'var(--app-text)', fontWeight: 700, flexShrink: 0 }}>{valeur}</span>
    </div>
  )
}

/** 1.05 → « 1,05 ». */
function coefficient(v: number): string {
  return v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

// ── Styles ─────────────────────────────────────────────────────────────────

const titreSection: React.CSSProperties = {
  fontSize: 'var(--app-text-xs)', fontWeight: 700, textTransform: 'uppercase',
  letterSpacing: '0.06em', color: 'var(--app-text-dim)', margin: 'var(--app-space-2) 0 0',
}

const boutonPlein: React.CSSProperties = {
  width: '100%', minHeight: 48,
  borderRadius: 'var(--app-radius-sm)', border: 'none',
  background: 'var(--app-grad)', color: 'var(--app-on-primary)',
  fontSize: 'var(--app-text-sm)', fontWeight: 700, cursor: 'pointer',
}

const lienPlein: React.CSSProperties = {
  ...boutonPlein,
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  textDecoration: 'none',
}

const lienContour: React.CSSProperties = {
  width: '100%', minHeight: 48,
  borderRadius: 'var(--app-radius-sm)',
  border: '1.5px solid var(--app-border-strong)',
  background: 'transparent', color: 'var(--app-text)',
  fontSize: 'var(--app-text-sm)', fontWeight: 600,
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  textDecoration: 'none',
}
