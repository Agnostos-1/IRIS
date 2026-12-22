// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

/**
 * Déroulé d'une journée — frise, étapes et petits éléments d'affichage —
 * partagé par l'écran des scénarios et celui du filtre d'équité, qui montrent
 * les mêmes journées.
 */

import { formaterDuree } from '../_lib/activites'
import { minutesVersHeure, type Scenario } from '../_lib/scenarios'

/** Ce qu'il faut d'un scénario pour en afficher le déroulé. */
export type Journee = Pick<Scenario,
  'activities' | 'timeline' | 'windowStart' | 'windowEnd' | 'totalCost' | 'totalTimeMinutes' | 'totalWaitMinutes'>

// Une couleur par position dans la journée, reprise par la frise et par la
// liste des étapes pour qu'on relie l'une à l'autre d'un coup d'œil.
const COULEURS = ['var(--app-primary)', '#38BDF8', 'var(--app-success)', 'var(--app-warning)', 'var(--app-accent)']


/**
 * Frise de la journée, proportionnelle au temps.
 *
 * Sans texte : sur un téléphone, les noms n'y tiendraient pas. Elle donne la
 * forme de la journée — trajets, attentes, activités — et la liste des étapes,
 * juste en dessous, en donne le détail. D'où aria-hidden.
 */
export function Frise({ scenario }: { scenario: Journee }) {
  const { timeline, windowStart, windowEnd } = scenario
  const fenetre = windowEnd - windowStart
  if (fenetre <= 0) return null
  const pct = (minutes: number) => `${(minutes / fenetre) * 100}%`

  return (
    <div aria-hidden="true" style={{ marginBottom: 'var(--app-space-4)' }}>
      <div style={{
        position: 'relative', height: 14, borderRadius: 'var(--app-radius-full)',
        background: 'var(--app-surface-2)', overflow: 'hidden',
      }}>
        {timeline.map((etape, i) => {
          const couleur = COULEURS[i % COULEURS.length]
          const debutTrajet = etape.start - etape.travelBefore - etape.waitBefore
          return (
            <div key={etape.actId}>
              {etape.travelBefore > 0 && (
                <div style={{
                  position: 'absolute', top: 0, bottom: 0,
                  left: pct(debutTrajet - windowStart), width: pct(etape.travelBefore),
                  background: couleur, opacity: 0.25,
                }} />
              )}
              {etape.waitBefore > 0 && (
                <div style={{
                  position: 'absolute', top: 0, bottom: 0,
                  left: pct(debutTrajet + etape.travelBefore - windowStart), width: pct(etape.waitBefore),
                  background: 'repeating-linear-gradient(135deg, var(--app-warning) 0 2px, transparent 2px 6px)',
                  opacity: 0.6,
                }} />
              )}
              <div style={{
                position: 'absolute', top: 0, bottom: 0,
                left: pct(etape.start - windowStart), width: pct(etape.end - etape.start),
                minWidth: 4, background: couleur,
              }} />
            </div>
          )
        })}
      </div>
      <div style={{
        display: 'flex', justifyContent: 'space-between', marginTop: 4,
        fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
      }}>
        <span>{minutesVersHeure(windowStart)}</span>
        <span>{minutesVersHeure(windowEnd)}</span>
      </div>
    </div>
  )
}

export function Etapes({ scenario }: { scenario: Journee }) {
  return (
    <div style={{ display: 'grid', gap: 'var(--app-space-2)' }}>
      {scenario.timeline.map((etape, i) => {
        const activite = scenario.activities.find(a => a.id === etape.actId)
        if (!activite) return null
        const couleur = COULEURS[i % COULEURS.length]
        return (
          <div key={etape.actId} style={{ display: 'grid', gap: 'var(--app-space-1)' }}>
            {etape.travelBefore > 0 && (
              <Intermediaire>Trajet et transition · {formaterDuree(etape.travelBefore)}</Intermediaire>
            )}
            {etape.waitBefore > 0 && (
              <Intermediaire attention>
                Attente avant l&apos;ouverture · {formaterDuree(etape.waitBefore)}
              </Intermediaire>
            )}
            <div style={{
              display: 'flex', alignItems: 'flex-start', gap: 'var(--app-space-3)',
              padding: 'var(--app-space-3)', borderRadius: 'var(--app-radius-sm)',
              background: 'var(--app-surface-2)', minWidth: 0,
            }}>
              <span style={{
                width: 10, height: 10, borderRadius: 3, marginTop: 4,
                background: couleur, flexShrink: 0,
              }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{
                  fontSize: 'var(--app-text-sm)', fontWeight: 700,
                  color: 'var(--app-text)', overflowWrap: 'anywhere',
                }}>
                  {activite.name}
                </div>
                <div style={{
                  fontSize: 'var(--app-text-xs)', color: 'var(--app-text-muted)',
                  marginTop: 2, overflowWrap: 'anywhere',
                }}>
                  {minutesVersHeure(etape.start)} → {minutesVersHeure(etape.end)}
                  {' · '}{formaterDuree(activite.duration)}
                </div>
                {activite.address && (
                  <div style={{
                    fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
                    marginTop: 2, overflowWrap: 'anywhere',
                  }}>
                    {activite.address}
                  </div>
                )}
              </div>
              <span style={{
                flexShrink: 0, fontSize: 'var(--app-text-xs)', fontWeight: 700,
                color: 'var(--app-text)',
              }}>
                {activite.cost === 0 ? 'Gratuit' : euros(activite.cost)}
              </span>
            </div>
          </div>
        )
      })}

      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
        gap: 'var(--app-space-3)', flexWrap: 'wrap',
        marginTop: 'var(--app-space-2)', paddingTop: 'var(--app-space-3)',
        borderTop: '1px solid var(--app-border)',
      }}>
        <span style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-text-muted)' }}>
          Durée totale {formaterDuree(scenario.totalTimeMinutes)}
          {scenario.totalWaitMinutes > 0 && (
            <span style={{ color: 'var(--app-warning)' }}>
              {/* Chaîne JavaScript : voir ClotureDePhase, SWC y perdrait l'espace. */}
              {` (dont ${formaterDuree(scenario.totalWaitMinutes)} d'attente)`}
            </span>
          )}
        </span>
        <span style={{ fontSize: 'var(--app-text-sm)', fontWeight: 800, color: 'var(--app-text)' }}>
          {euros(scenario.totalCost)} / pers.
        </span>
      </div>
    </div>
  )
}

function Intermediaire({ children, attention }: { children: React.ReactNode; attention?: boolean }) {
  return (
    <div style={{
      fontSize: 'var(--app-text-xs)', fontStyle: 'italic',
      color: attention ? 'var(--app-warning)' : 'var(--app-text-dim)',
      padding: '2px 0 2px var(--app-space-3)',
      borderLeft: `2px solid ${attention ? 'var(--app-warning)' : 'var(--app-border-strong)'}`,
      marginLeft: 4,
    }}>
      {children}
    </div>
  )
}

export function Etiquette({ children, ton }: { children: React.ReactNode; ton?: 'attention' | 'danger' }) {
  const couleur = ton === 'danger' ? 'var(--app-danger)'
    : ton === 'attention' ? 'var(--app-warning)'
    : 'var(--app-text-muted)'
  return (
    <span style={{
      fontSize: 'var(--app-text-xs)', fontWeight: ton ? 700 : 600, color: couleur,
      background: ton === 'danger' ? 'rgba(248, 113, 113, 0.12)'
        : ton === 'attention' ? 'rgba(251, 191, 36, 0.12)'
        : 'var(--app-surface-2)',
      padding: '4px 10px', borderRadius: 'var(--app-radius-full)',
      overflowWrap: 'anywhere',
    }}>
      {children}
    </span>
  )
}

export function Chevron({ ouvert }: { ouvert: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      style={{
        flexShrink: 0, marginTop: 2, color: 'var(--app-text-dim)',
        transform: ouvert ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s',
      }}>
      <path d="M6 9l6 6 6-6" />
    </svg>
  )
}

export function pluriel(n: number, singulier: string, plurielForme: string): string {
  return `${n} ${n > 1 ? plurielForme : singulier}`
}

export function arrondir(n: number): number {
  return Math.round(n * 100) / 100
}

export function euros(n: number): string {
  return `${arrondir(n).toLocaleString('fr-FR')} €`
}
