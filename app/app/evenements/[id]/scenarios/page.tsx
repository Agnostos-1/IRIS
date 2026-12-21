// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { Carte } from '../../../_components/Ecran'
import { formaterDuree } from '../../../_lib/activites'
import { formaterLibelleDate } from '../../../_lib/evenement'
import {
  PHASE_SCENARIOS, chargerScenarios, depasseBudget, minutesVersHeure,
  revenirAuxActivites, validerScenarios,
  type ActiviteEcartee, type BudgetOrganisateur, type DonneesScenarios, type Scenario,
} from '../../../_lib/scenarios'

type Etat =
  | { nom: 'chargement' }
  | { nom: 'erreur'; message: string }
  | { nom: 'pret'; donnees: DonneesScenarios }

// Une couleur par position dans la journée, reprise par la frise et par la
// liste des étapes pour qu'on relie l'une à l'autre d'un coup d'œil.
const COULEURS = ['var(--app-primary)', '#38BDF8', 'var(--app-success)', 'var(--app-warning)', 'var(--app-accent)']

export default function ScenariosApp() {
  const params = useParams<{ id: string }>()
  const [etat, setEtat] = useState<Etat>({ nom: 'chargement' })
  const [date, setDate] = useState<string>('toutes')

  const charger = useCallback(async () => {
    try {
      setEtat({ nom: 'pret', donnees: await chargerScenarios(params.id) })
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
        Scénarios
      </h1>

      {etat.nom === 'chargement' && (
        <Carte>
          <span style={{ fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)' }}>
            Calcul des scénarios en cours…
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
          <button
            type="button"
            onClick={() => { setEtat({ nom: 'chargement' }); charger() }}
            style={boutonPlein(true)}
          >
            Réessayer
          </button>
        </Carte>
      )}

      {donnees && (
        <Contenu
          donnees={donnees}
          date={date}
          onDate={setDate}
        />
      )}
    </div>
  )
}

function Contenu({
  donnees, date, onDate,
}: {
  donnees: DonneesScenarios
  date: string
  onDate: (date: string) => void
}) {
  const { evenement, scenarios, activitesEcartees, budget } = donnees
  const jeSuisOrganisateur = evenement.createdBy === donnees.utilisateurCourant
  const dates = [...new Set(scenarios.map(s => s.date))].sort()
  const affiches = date === 'toutes' ? scenarios : scenarios.filter(s => s.date === date)

  return (
    <>
      <p style={{
        fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
        margin: '0 0 var(--app-space-2)', lineHeight: 1.6,
      }}>
        {pluriel(scenarios.length, 'scénario possible', 'scénarios possibles')}
        {' · '}{pluriel(donnees.nbActivites, 'activité', 'activités')}
        {' · '}{pluriel(donnees.nbParticipants, 'participant', 'participants')}
      </p>
      <p style={{
        fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
        margin: '0 0 var(--app-space-5)', lineHeight: 1.6,
      }}>
        Aucun score à ce stade : la liste montre ce qui peut s&apos;enchaîner dans
        la journée. L&apos;ordre n&apos;est pas un classement.
      </p>

      <div style={{ display: 'grid', gap: 'var(--app-space-3)', paddingBottom: 'var(--app-space-8)' }}>
        {evenement.phase !== PHASE_SCENARIOS && (
          <Carte style={{ padding: 'var(--app-space-4)', background: 'var(--app-surface-2)' }}>
            <span style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)', lineHeight: 1.6 }}>
              {evenement.phase < PHASE_SCENARIOS
                ? 'Aperçu : la liste sera arrêtée à la clôture des activités.'
                : 'Cette étape est passée : la liste a été validée.'}
            </span>
          </Carte>
        )}

        {activitesEcartees.length > 0 && <Ecartees activites={activitesEcartees} />}

        {dates.length > 1 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--app-space-2)' }}>
            <Puce active={date === 'toutes'} onClick={() => onDate('toutes')}>
              Toutes ({scenarios.length})
            </Puce>
            {dates.map(d => (
              <Puce key={d} active={date === d} onClick={() => onDate(d)}>
                {formaterLibelleDate(d)} ({scenarios.filter(s => s.date === d).length})
              </Puce>
            ))}
          </div>
        )}

        {scenarios.length === 0 && (
          <Carte style={{ padding: 'var(--app-space-5)', textAlign: 'center' }}>
            <h2 style={{
              fontSize: 'var(--app-text-base)', fontWeight: 700,
              color: 'var(--app-text)', margin: '0 0 var(--app-space-2)',
            }}>
              Aucun scénario possible
            </h2>
            <p style={{
              fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
              margin: 0, lineHeight: 1.6,
            }}>
              Les activités proposées ne peuvent pas s&apos;enchaîner à la date
              retenue en respectant toutes les contraintes.
            </p>
          </Carte>
        )}

        {affiches.map(s => (
          <CarteScenario
            key={s.id}
            scenario={s}
            budget={budget}
            ouvertParDefaut={scenarios.length === 1}
          />
        ))}

        {jeSuisOrganisateur && evenement.phase === PHASE_SCENARIOS && (
          <Validation evenementId={evenement.id} nbScenarios={scenarios.length} />
        )}
      </div>
    </>
  )
}

// ── Activités écartées ─────────────────────────────────────────────────────

function Ecartees({ activites }: { activites: ActiviteEcartee[] }) {
  const [ouvert, setOuvert] = useState(false)
  return (
    <Carte style={{ padding: 0, borderColor: 'rgba(251, 191, 36, 0.4)', overflow: 'hidden' }}>
      <button
        type="button"
        onClick={() => setOuvert(o => !o)}
        aria-expanded={ouvert}
        style={{
          width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          gap: 'var(--app-space-3)', padding: 'var(--app-space-3) var(--app-space-4)',
          background: 'rgba(251, 191, 36, 0.1)', border: 'none', cursor: 'pointer',
          textAlign: 'left', color: 'var(--app-warning)',
          fontSize: 'var(--app-text-sm)', fontWeight: 700,
        }}
      >
        <span>{pluriel(activites.length, 'activité écartée', 'activités écartées')}</span>
        <span style={{ fontSize: 'var(--app-text-xs)', fontWeight: 600, flexShrink: 0 }}>
          {ouvert ? 'Masquer' : 'Voir pourquoi'}
        </span>
      </button>
      {ouvert && (
        <div style={{ padding: 'var(--app-space-2) var(--app-space-4) var(--app-space-3)' }}>
          {activites.map((a, i) => (
            <div key={`${a.id}-${a.date}`} style={{
              padding: 'var(--app-space-2) 0',
              borderTop: i > 0 ? '1px solid var(--app-border)' : 'none',
            }}>
              <div style={{
                fontSize: 'var(--app-text-sm)', fontWeight: 700,
                color: 'var(--app-text)', overflowWrap: 'anywhere',
              }}>
                {a.name}
              </div>
              <div style={{
                fontSize: 'var(--app-text-xs)', color: 'var(--app-text-muted)',
                marginTop: 2, lineHeight: 1.5, overflowWrap: 'anywhere',
              }}>
                {a.reason}
              </div>
            </div>
          ))}
        </div>
      )}
    </Carte>
  )
}

// ── Carte d'un scénario ────────────────────────────────────────────────────

function CarteScenario({
  scenario, budget, ouvertParDefaut,
}: {
  scenario: Scenario
  budget: BudgetOrganisateur | null
  ouvertParDefaut: boolean
}) {
  const [ouvert, setOuvert] = useState(ouvertParDefaut)
  const depasse = depasseBudget(scenario, budget)
  const totalGroupe = arrondir(scenario.totalCost * scenario.participantCount)

  return (
    <Carte style={{ padding: 0, overflow: 'hidden' }}>
      <button
        type="button"
        onClick={() => setOuvert(o => !o)}
        aria-expanded={ouvert}
        style={{
          width: '100%', display: 'block', padding: 'var(--app-space-4)',
          background: 'transparent', border: 'none', cursor: 'pointer',
          textAlign: 'left', color: 'inherit', WebkitTapHighlightColor: 'transparent',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--app-space-3)' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{
              fontSize: 'var(--app-text-base)', fontWeight: 700, color: 'var(--app-text)',
              lineHeight: 1.35, overflowWrap: 'anywhere',
            }}>
              {scenario.activityNames.join(' + ')}
            </div>
            <div style={{
              fontSize: 'var(--app-text-xs)', color: 'var(--app-text-muted)',
              marginTop: 4, overflowWrap: 'anywhere',
            }}>
              {formaterLibelleDate(scenario.date)}
              {' · '}{minutesVersHeure(scenario.windowStart)} – {minutesVersHeure(scenario.windowEnd)}
            </div>
          </div>
          <Chevron ouvert={ouvert} />
        </div>

        <div style={{
          display: 'flex', flexWrap: 'wrap', gap: 'var(--app-space-2)',
          marginTop: 'var(--app-space-3)',
        }}>
          <Etiquette>{euros(scenario.totalCost)} / pers.</Etiquette>
          <Etiquette>{formaterDuree(scenario.totalTimeMinutes)}</Etiquette>
          <Etiquette>{pluriel(scenario.participantCount, 'participant', 'participants')}</Etiquette>
          {scenario.totalWaitMinutes > 0 && (
            <Etiquette ton="attention">{formaterDuree(scenario.totalWaitMinutes)} d&apos;attente</Etiquette>
          )}
          {depasse && (
            <Etiquette ton="danger">
              {budget?.visible
                ? `Dépasse le budget : ${euros(totalGroupe)} au total`
                : 'Dépasse le plafond fixé'}
            </Etiquette>
          )}
        </div>
      </button>

      {ouvert && (
        <div style={{
          borderTop: '1px solid var(--app-border)',
          padding: 'var(--app-space-4)',
        }}>
          {depasse && budget?.visible && (
            <p style={{
              fontSize: 'var(--app-text-xs)', color: 'var(--app-danger)',
              margin: '0 0 var(--app-space-3)', lineHeight: 1.5,
            }}>
              {euros(totalGroupe)} pour le groupe, pour un plafond de {euros(arrondir(budget.limit))} dépassement
              compris.
            </p>
          )}
          <Frise scenario={scenario} />
          <Etapes scenario={scenario} />
        </div>
      )}
    </Carte>
  )
}

/**
 * Frise de la journée, proportionnelle au temps.
 *
 * Sans texte : sur un téléphone, les noms n'y tiendraient pas. Elle donne la
 * forme de la journée — trajets, attentes, activités — et la liste des étapes,
 * juste en dessous, en donne le détail. D'où aria-hidden.
 */
function Frise({ scenario }: { scenario: Scenario }) {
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

function Etapes({ scenario }: { scenario: Scenario }) {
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

// ── Validation par l'organisateur ──────────────────────────────────────────

function Validation({ evenementId, nbScenarios }: { evenementId: string; nbScenarios: number }) {
  const router = useRouter()
  const [confirmation, setConfirmation] = useState<'aucune' | 'valider' | 'revenir'>('aucune')
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  async function executer() {
    setEnCours(true)
    setErreur(null)
    try {
      if (confirmation === 'valider') {
        await validerScenarios(evenementId)
        // Le filtre d'équité n'existe pas encore dans l'application : retour
        // à l'événement, qui indique où le suivre.
        router.push(`/app/evenements/${evenementId}`)
      } else {
        await revenirAuxActivites(evenementId)
        router.push(`/app/evenements/${evenementId}/activites`)
      }
    } catch (e) {
      setErreur(e instanceof Error && e.message ? e.message : 'Connexion impossible.')
      setEnCours(false)
    }
  }

  return (
    <Carte style={{ padding: 'var(--app-space-4)', borderColor: 'var(--app-border-strong)' }}>
      <h2 style={{
        fontSize: 'var(--app-text-xs)', fontWeight: 700, textTransform: 'uppercase',
        letterSpacing: '0.06em', color: 'var(--app-text-dim)',
        margin: '0 0 var(--app-space-2)',
      }}>
        Organisateur
      </h2>

      {confirmation === 'aucune' && (
        <>
          <p style={{
            fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
            margin: '0 0 var(--app-space-3)', lineHeight: 1.5,
          }}>
            {nbScenarios > 0
              ? "La liste vous convient ? Validez-la pour passer au filtre d'équité, qui calcule la satisfaction de chacun et retient les finalistes. Sinon, rouvrez les activités pour l'ajuster."
              : 'Rouvrez les activités pour en proposer qui puissent s’enchaîner.'}
          </p>
          <div style={{ display: 'grid', gap: 'var(--app-space-2)' }}>
            {nbScenarios > 0 && (
              <button type="button" onClick={() => setConfirmation('valider')} style={boutonPlein(true)}>
                {nbScenarios > 1 ? `Valider ces ${nbScenarios} scénarios` : 'Valider ce scénario'}
              </button>
            )}
            <button type="button" onClick={() => setConfirmation('revenir')} style={boutonContour}>
              Modifier les activités
            </button>
          </div>
        </>
      )}

      {confirmation !== 'aucune' && (
        <>
          <p style={{
            fontSize: 'var(--app-text-sm)', color: 'var(--app-text)',
            margin: '0 0 var(--app-space-3)', lineHeight: 1.5,
          }}>
            {confirmation === 'valider'
              ? "L'événement passera au filtre d'équité. La liste ne pourra plus être modifiée."
              : "L'événement reviendra à la phase Activités. Les scénarios seront recalculés à la prochaine clôture."}
          </p>
          <div style={{ display: 'flex', gap: 'var(--app-space-2)' }}>
            <button
              type="button"
              onClick={() => { setConfirmation('aucune'); setErreur(null) }}
              disabled={enCours}
              style={{ ...boutonContour, flex: 1 }}
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={executer}
              disabled={enCours}
              style={{ ...boutonPlein(!enCours), flex: 1 }}
            >
              {enCours ? 'Un instant…' : 'Confirmer'}
            </button>
          </div>
        </>
      )}

      {erreur && (
        <p style={{
          fontSize: 'var(--app-text-xs)', color: 'var(--app-danger)',
          margin: 'var(--app-space-3) 0 0', lineHeight: 1.5,
        }}>
          {erreur}
        </p>
      )}
    </Carte>
  )
}

// ── Petits éléments ────────────────────────────────────────────────────────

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

function Etiquette({ children, ton }: { children: React.ReactNode; ton?: 'attention' | 'danger' }) {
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

function Puce({ children, active, onClick }: { children: React.ReactNode; active: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} style={{
      minHeight: 36, padding: '0 var(--app-space-3)',
      borderRadius: 'var(--app-radius-full)', cursor: 'pointer',
      border: active ? 'none' : '1.5px solid var(--app-border-strong)',
      background: active ? 'var(--app-grad)' : 'transparent',
      color: active ? 'var(--app-on-primary)' : 'var(--app-text)',
      fontSize: 'var(--app-text-xs)', fontWeight: 700,
    }}>
      {children}
    </button>
  )
}

function Chevron({ ouvert }: { ouvert: boolean }) {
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

function pluriel(n: number, singulier: string, plurielForme: string): string {
  return `${n} ${n > 1 ? plurielForme : singulier}`
}

function arrondir(n: number): number {
  return Math.round(n * 100) / 100
}

function euros(n: number): string {
  return `${arrondir(n).toLocaleString('fr-FR')} €`
}

function boutonPlein(actif: boolean): React.CSSProperties {
  return {
    width: '100%', minHeight: 48,
    borderRadius: 'var(--app-radius-sm)', border: 'none',
    background: actif ? 'var(--app-grad)' : 'var(--app-surface-2)',
    color: actif ? 'var(--app-on-primary)' : 'var(--app-text-dim)',
    fontSize: 'var(--app-text-sm)', fontWeight: 700,
    cursor: actif ? 'pointer' : 'default',
  }
}

const boutonContour: React.CSSProperties = {
  width: '100%', minHeight: 48,
  borderRadius: 'var(--app-radius-sm)',
  border: '1.5px solid var(--app-border-strong)',
  background: 'transparent', color: 'var(--app-text)',
  fontSize: 'var(--app-text-sm)', fontWeight: 600, cursor: 'pointer',
}
