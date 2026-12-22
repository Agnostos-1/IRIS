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
import { Chevron, Etapes, Etiquette, Frise, euros, pluriel } from '../../../_components/Journee'
import { formaterDuree } from '../../../_lib/activites'
import { formaterLibelleDate } from '../../../_lib/evenement'
import {
  PHASE_FILTRE, chargerFiltre, poursuivreApresFiltre, pourcent,
  type DonneesFiltre, type Finaliste, type MaSatisfaction, type ScenarioEvalue,
} from '../../../_lib/filtre'
import { minutesVersHeure, revenirAuxActivites } from '../../../_lib/scenarios'

type Etat =
  | { nom: 'chargement' }
  | { nom: 'erreur'; message: string }
  | { nom: 'pret'; donnees: DonneesFiltre }

export default function FiltreApp() {
  const params = useParams<{ id: string }>()
  const [etat, setEtat] = useState<Etat>({ nom: 'chargement' })

  const charger = useCallback(async () => {
    try {
      setEtat({ nom: 'pret', donnees: await chargerFiltre(params.id) })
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
        Filtre d&apos;équité
      </h1>

      {etat.nom === 'chargement' && (
        <Carte>
          <span style={{ fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)' }}>
            Calcul de la satisfaction de chacun…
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
              style={boutonPlein(true)}
            >
              Réessayer
            </button>
            <Link href={`/app/evenements/${params.id}/scenarios`} style={lienContour}>
              Voir les scénarios
            </Link>
          </div>
        </Carte>
      )}

      {donnees && <Contenu donnees={donnees} />}
    </div>
  )
}

function Contenu({ donnees }: { donnees: DonneesFiltre }) {
  const { evenement, scenarios, finalistes, meta, budget, monRi } = donnees
  const enCours = evenement.phase === PHASE_FILTRE

  return (
    <>
      <p style={{
        fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
        margin: '0 0 var(--app-space-2)', lineHeight: 1.6,
      }}>
        {pluriel(meta.totalScenarios, 'scénario évalué', 'scénarios évalués')}
        {' · '}{pluriel(finalistes.length, 'finaliste', 'finalistes')}
        {meta.eliminatedForBudgetCount > 0 && (
          <span style={{ color: 'var(--app-danger)' }}>
            {' · '}{pluriel(meta.eliminatedForBudgetCount, 'exclu', 'exclus')} pour le budget
          </span>
        )}
      </p>
      {budget && (
        <p style={{
          fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
          margin: '0 0 var(--app-space-2)', lineHeight: 1.6,
        }}>
          {budget.visible && budget.amount != null
            ? `Pris en charge par l\u2019organisateur : ${euros(budget.amount)}${budget.overrunPct ? `, ${Math.round(budget.overrunPct * 100)} % de dépassement toléré` : ''}.`
            : 'Pris en charge par l\u2019organisateur.'}
        </p>
      )}
      <p style={{
        fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
        margin: '0 0 var(--app-space-5)', lineHeight: 1.6,
      }}>
        Tu vois ta propre satisfaction et celle du groupe, jamais celle
        d&apos;un autre participant.
      </p>

      <div style={{ display: 'grid', gap: 'var(--app-space-3)', paddingBottom: 'var(--app-space-8)' }}>
        <Carte style={{ padding: 'var(--app-space-4)', background: 'var(--app-surface-2)' }}>
          <span style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)', lineHeight: 1.6 }}>
            {avisEtape(evenement.phase, donnees.figeLe, donnees.recalcule)}
          </span>
        </Carte>

        <Carte style={{
          padding: 'var(--app-space-4)',
          borderColor: finalistes.length === 0 ? 'rgba(248, 113, 113, 0.4)'
            : meta.isDirectWinner ? 'rgba(52, 211, 153, 0.4)'
            : 'var(--app-border)',
        }}>
          <p style={{
            fontSize: 'var(--app-text-sm)', color: 'var(--app-text)',
            margin: 0, lineHeight: 1.6,
          }}>
            {meta.message}
          </p>
        </Carte>

        {monRi.perGroup.length > 0 && <MonCoefficient monRi={monRi} />}

        {finalistes.length > 0 && (
          <h2 style={titreSection}>
            {meta.isDirectWinner ? 'Scénario retenu' : 'Finalistes'}
          </h2>
        )}

        {finalistes.map((f, i) => (
          <CarteFinaliste
            key={f.id}
            finaliste={f}
            rang={i + 1}
            budgetPrisEnCharge={budget !== null}
            ouvertParDefaut={finalistes.length === 1}
          />
        ))}

        {scenarios.length > 1 && <Positionnement scenarios={scenarios} meta={meta} />}

        {enCours && (donnees.peutPoursuivre || donnees.peutRevenir) && (
          <Poursuite
            evenementId={evenement.id}
            finalistes={finalistes}
            gagnantDirect={meta.isDirectWinner}
          />
        )}

        {enCours && !donnees.peutPoursuivre && !donnees.peutRevenir && (
          <p style={{
            fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
            margin: 0, lineHeight: 1.6, textAlign: 'center',
          }}>
            {finalistes.length === 0
              ? 'Aucun finaliste : l\u2019organisateur peut rouvrir les activités.'
              : 'Seuls les participants de l\u2019événement peuvent ouvrir le vote ou retenir le scénario.'}
          </p>
        )}
      </div>
    </>
  )
}

/**
 * Ce que valent les chiffres affichés. Depuis que le filtre est figé à la
 * validation des scénarios, ils ne bougent plus ; seuls les événements validés
 * avant sont recalculés.
 */
function avisEtape(phase: number, figeLe: string | null, recalcule: boolean): string {
  const etape = phase === PHASE_FILTRE ? ''
    : phase === PHASE_FILTRE + 1 ? 'Cette étape est passée : le vote est ouvert. '
    : 'Cette étape est passée : l\u2019événement est terminé. '
  if (recalcule) {
    return `${etape}Chiffres recalculés aujourd\u2019hui : ils peuvent différer de ceux du moment.`
  }
  const quand = figeLe ? new Date(figeLe) : null
  const date = quand && !Number.isNaN(quand.getTime())
    ? ` le ${quand.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`
    : ''
  return `${etape}Chiffres arrêtés à la validation des scénarios${date} : modifier ses préférences ne les change plus.`
}

// ── Coefficient d'équité ───────────────────────────────────────────────────

function MonCoefficient({ monRi }: { monRi: DonneesFiltre['monRi'] }) {
  return (
    <Carte style={{ padding: 'var(--app-space-4)' }}>
      <h2 style={{ ...titreSection, margin: '0 0 var(--app-space-3)' }}>
        Ton coefficient d&apos;équité (Rᵢ)
      </h2>
      <div style={{ display: 'grid', gap: 'var(--app-space-2)' }}>
        {monRi.perGroup.map(g => (
          <LigneValeur key={g.groupId} cle={g.groupName} valeur={coefficient(g.ri)} />
        ))}
        <LigneValeur cle="Tous tes événements" valeur={coefficient(monRi.global)} />
      </div>
      <p style={{
        fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
        margin: 'var(--app-space-3) 0 0', lineHeight: 1.6,
      }}>
        À 1,00, il est neutre. Au-dessus, tes derniers événements t&apos;ont moins
        satisfait que la médiane des participants : ton score est un peu relevé.
        En dessous, ils t&apos;ont davantage satisfait : il est un peu modéré.
      </p>
    </Carte>
  )
}

// ── Carte d'un finaliste ───────────────────────────────────────────────────

function CarteFinaliste({
  finaliste: f, rang, budgetPrisEnCharge, ouvertParDefaut,
}: {
  finaliste: Finaliste
  rang: number
  budgetPrisEnCharge: boolean
  ouvertParDefaut: boolean
}) {
  const [ouvert, setOuvert] = useState(ouvertParDefaut)

  return (
    <Carte style={{
      padding: 0, overflow: 'hidden',
      // Ajoutée seulement au premier : une valeur undefined effacerait la couleur de bordure de Carte.
      ...(rang === 1 ? { borderColor: 'var(--app-primary)' } : {}),
    }}>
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
          <span style={{
            width: 28, height: 28, flexShrink: 0, borderRadius: 'var(--app-radius-sm)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: rang === 1 ? 'var(--app-grad)' : 'var(--app-surface-2)',
            color: rang === 1 ? 'var(--app-on-primary)' : 'var(--app-text-muted)',
            fontSize: 'var(--app-text-sm)', fontWeight: 800,
          }}>
            {rang}
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{
              fontSize: 'var(--app-text-base)', fontWeight: 700, color: 'var(--app-text)',
              lineHeight: 1.35, overflowWrap: 'anywhere',
            }}>
              {f.activities.map(a => a.name).join(' + ')}
            </div>
            <div style={{
              fontSize: 'var(--app-text-xs)', color: 'var(--app-text-muted)',
              marginTop: 4, overflowWrap: 'anywhere',
            }}>
              {formaterLibelleDate(f.date)}
              {' · '}{minutesVersHeure(f.windowStart)} – {minutesVersHeure(f.windowEnd)}
              {' · '}{pluriel(f.participantCount, 'participant', 'participants')}
            </div>
          </div>
          <Chevron ouvert={ouvert} />
        </div>

        <div style={{
          display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--app-space-2)',
          marginTop: 'var(--app-space-3)',
        }}>
          <Score libelle="Toi" valeur={f.myUtility ? pourcent(f.myUtility.value) : '—'} />
          <Score libelle="Groupe" valeur={pourcent(f.groupScore)} />
        </div>

        <div style={{
          display: 'flex', flexWrap: 'wrap', gap: 'var(--app-space-2)',
          marginTop: 'var(--app-space-3)',
        }}>
          <Etiquette>{euros(f.totalCost)} / pers.</Etiquette>
          <Etiquette>{formaterDuree(f.totalTimeMinutes)}</Etiquette>
          {f.totalWaitMinutes > 0 && (
            <Etiquette ton="attention">{formaterDuree(f.totalWaitMinutes)} d&apos;attente</Etiquette>
          )}
        </div>
      </button>

      {ouvert && (
        <div style={{ borderTop: '1px solid var(--app-border)', padding: 'var(--app-space-4)' }}>
          <Frise scenario={f} />
          <Etapes scenario={f} />
          <DetailCalcul satisfaction={f.myUtility} budgetPrisEnCharge={budgetPrisEnCharge} />
        </div>
      )}
    </Carte>
  )
}

function Score({ libelle, valeur }: { libelle: string; valeur: string }) {
  return (
    <div style={{
      padding: 'var(--app-space-2) var(--app-space-3)',
      borderRadius: 'var(--app-radius-sm)', background: 'var(--app-surface-2)',
    }}>
      <div style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)' }}>{libelle}</div>
      <div style={{ fontSize: 'var(--app-text-lg)', fontWeight: 800, color: 'var(--app-text)' }}>{valeur}</div>
    </div>
  )
}

// ── Détail de MA satisfaction ──────────────────────────────────────────────

function DetailCalcul({
  satisfaction: u, budgetPrisEnCharge,
}: {
  satisfaction: MaSatisfaction | null
  budgetPrisEnCharge: boolean
}) {
  if (!u) {
    return (
      <p style={{
        fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
        margin: 'var(--app-space-4) 0 0', lineHeight: 1.6,
      }}>
        Tu ne participes pas à ce scénario : il n&apos;a pas de score pour toi.
      </p>
    )
  }

  const poidsActivites = u.weights.activity + u.weights.social
  // Le moteur multiplie ce sous-total par Rᵢ, puis plafonne à 100 %.
  const sousTotal = (
    poidsActivites * u.uActivities + u.weights.schedule * u.fS
    + u.weights.budget * u.fB + u.weights.distance * u.fD
  ) / 100
  const plafonne = u.ri * sousTotal > 1

  return (
    <div style={{ marginTop: 'var(--app-space-5)' }}>
      <h3 style={{ ...titreSection, margin: '0 0 var(--app-space-3)' }}>
        Ton détail de calcul
      </h3>

      {u.availStatus === 'cond' && (
        <p style={{
          fontSize: 'var(--app-text-xs)', color: 'var(--app-warning)',
          margin: '0 0 var(--app-space-3)', lineHeight: 1.6,
        }}>
          Ta disponibilité est conditionnelle
          {u.probability != null ? ` (${Math.round(u.probability * 100)} % de chances)` : ''}
          {' '}: ton avis pèse un peu moins dans le score du groupe. Ton propre
          score n&apos;en est pas affecté.
        </p>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 'var(--app-space-2)' }}>
        <Facteur libelle="Horaires" valeur={pourcent(u.fS)} poids={u.weights.schedule} />
        {budgetPrisEnCharge
          ? <Facteur libelle="Budget" valeur="Pris en charge" />
          : <Facteur libelle="Budget" valeur={pourcent(u.fB)} poids={u.weights.budget} />}
        <Facteur
          libelle="Distance"
          valeur={pourcent(u.fD)}
          poids={u.weights.distance}
          precision={u.totalKm != null ? `${u.totalKm.toLocaleString('fr-FR')} km A/R` : 'Adresse manquante'}
        />
      </div>

      <div style={{ marginTop: 'var(--app-space-4)', display: 'grid', gap: 'var(--app-space-2)' }}>
        {u.perActivity.map(a => (
          <div key={a.activityId} style={{
            padding: 'var(--app-space-2) var(--app-space-3)',
            borderRadius: 'var(--app-radius-sm)', border: '1px solid var(--app-border)',
          }}>
            <div style={{
              fontSize: 'var(--app-text-sm)', fontWeight: 700, color: 'var(--app-text)',
              overflowWrap: 'anywhere',
            }}>
              {a.name}
            </div>
            <div style={{
              display: 'flex', flexWrap: 'wrap', columnGap: 'var(--app-space-3)', rowGap: 2,
              marginTop: 2, fontSize: 'var(--app-text-xs)', color: 'var(--app-text-muted)',
            }}>
              <span>
                Appréciation {pourcent(a.fA)}
                {a.fAInherited && (
                  <span style={{ color: 'var(--app-warning)' }}> (héritée du type parent)</span>
                )}
              </span>
              <span>Ambiance {pourcent(a.fO)}</span>
              <span style={{ color: 'var(--app-text)', fontWeight: 700 }}>Combiné {pourcent(a.weighted)}</span>
            </div>
          </div>
        ))}
      </div>
      <p style={{
        fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
        margin: 'var(--app-space-2) 0 0', lineHeight: 1.6,
      }}>
        {/* Le moteur centre chaque « Combiné » sur [−1, +1], les additionne,
            puis passe la somme par une tangente hyperbolique : d'où l'écart. */}
        {u.perActivity.length > 1
          ? `Chaque activité est notée de \u22121 (détestée) à +1 (adorée). La somme, adoucie pour rester entre 0 et 100 %, donne ${pourcent(u.uActivities)}.`
          : `L\u2019activité est notée de \u22121 (détestée) à +1 (adorée), puis adoucie pour rester entre 0 et 100 % : ${pourcent(u.uActivities)}.`}
      </p>

      <div style={{
        marginTop: 'var(--app-space-4)', padding: 'var(--app-space-3)',
        borderRadius: 'var(--app-radius-sm)', background: 'var(--app-surface-2)',
        display: 'grid', gap: 4, fontSize: 'var(--app-text-xs)', color: 'var(--app-text-muted)',
      }}>
        <LigneFormule cle="Activités et ambiance" valeur={`${poidsActivites} % × ${pourcent(u.uActivities)}`} />
        <LigneFormule cle="Horaires" valeur={`${u.weights.schedule} % × ${pourcent(u.fS)}`} />
        {u.weights.budget > 0 && (
          <LigneFormule cle="Budget" valeur={`${u.weights.budget} % × ${pourcent(u.fB)}`} />
        )}
        <LigneFormule cle="Distance" valeur={`${u.weights.distance} % × ${pourcent(u.fD)}`} />
        {u.ri !== 1 && (
          <>
            <LigneFormule cle="Sous-total" valeur={pourcent(sousTotal)} separateur />
            <LigneFormule cle="Coefficient d'équité" valeur={`× ${coefficient(u.ri)}`} />
          </>
        )}
        <div style={{
          display: 'flex', justifyContent: 'space-between', gap: 'var(--app-space-3)',
          borderTop: '1px solid var(--app-border-strong)', paddingTop: 6, marginTop: 2,
          fontSize: 'var(--app-text-sm)', fontWeight: 800, color: 'var(--app-text)',
        }}>
          <span>Ton score</span>
          <span>{pourcent(u.value)}</span>
        </div>
        {plafonne && (
          <span style={{ color: 'var(--app-text-dim)' }}>Plafonné à 100 %.</span>
        )}
      </div>
    </div>
  )
}

function Facteur({
  libelle, valeur, poids, precision,
}: {
  libelle: string
  valeur: string
  poids?: number
  precision?: string
}) {
  return (
    <div style={{
      padding: 'var(--app-space-2)', minWidth: 0, textAlign: 'center',
      borderRadius: 'var(--app-radius-sm)', border: '1px solid var(--app-border)',
    }}>
      <div style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)' }}>
        {libelle}{poids != null ? ` · ${poids} %` : ''}
      </div>
      <div style={{
        fontSize: 'var(--app-text-sm)', fontWeight: 800, color: 'var(--app-text)',
        marginTop: 2, overflowWrap: 'anywhere',
      }}>
        {valeur}
      </div>
      {precision && (
        <div style={{
          fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
          marginTop: 2, overflowWrap: 'anywhere',
        }}>
          {precision}
        </div>
      )}
    </div>
  )
}

function LigneFormule({ cle, valeur, separateur }: { cle: string; valeur: string; separateur?: boolean }) {
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', gap: 'var(--app-space-3)',
      ...(separateur ? { borderTop: '1px solid var(--app-border)', paddingTop: 4, marginTop: 2 } : {}),
    }}>
      <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{cle}</span>
      <span style={{ flexShrink: 0, color: 'var(--app-text)', fontWeight: 600 }}>{valeur}</span>
    </div>
  )
}

// ── Positionnement de tous les scénarios ───────────────────────────────────

const LIBELLE_STATUT: Record<ScenarioEvalue['status'], string> = {
  finalist: 'Finaliste',
  dominated: 'Dominé',
  belowCutoff: 'Non retenu',
}

/**
 * Tous les scénarios évalués, du meilleur score de groupe au moins bon.
 *
 * Remplace le graphique du site, illisible au doigt : une barre par scénario
 * (score du groupe), un repère pour le vôtre et une ligne pour le seuil. Les
 * valeurs sont aussi écrites en clair, d'où les barres en aria-hidden.
 */
function Positionnement({ scenarios, meta }: { scenarios: ScenarioEvalue[]; meta: DonneesFiltre['meta'] }) {
  const [ouvert, setOuvert] = useState(false)
  const nbNonRetenus = scenarios.filter(s => s.status === 'belowCutoff').length

  return (
    <Carte style={{ padding: 0, overflow: 'hidden' }}>
      <button
        type="button"
        onClick={() => setOuvert(o => !o)}
        aria-expanded={ouvert}
        style={{
          width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          gap: 'var(--app-space-3)', padding: 'var(--app-space-4)',
          background: 'transparent', border: 'none', cursor: 'pointer',
          textAlign: 'left', color: 'var(--app-text)', WebkitTapHighlightColor: 'transparent',
        }}
      >
        <span style={{ minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 'var(--app-text-sm)', fontWeight: 700 }}>
            Comment les finalistes ont été choisis
          </span>
          <span style={{
            display: 'block', fontSize: 'var(--app-text-xs)', color: 'var(--app-text-muted)', marginTop: 2,
          }}>
            {pluriel(meta.dominatedCount, 'dominé', 'dominés')}
            {' · '}{pluriel(nbNonRetenus, 'non retenu', 'non retenus')}
            {' · seuil '}{pourcent(meta.cutoff)}
          </span>
        </span>
        <Chevron ouvert={ouvert} />
      </button>

      {ouvert && (
        <div style={{ borderTop: '1px solid var(--app-border)', padding: 'var(--app-space-4)' }}>
          <p style={{
            fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
            margin: '0 0 var(--app-space-2)', lineHeight: 1.6,
          }}>
            Un scénario est dominé quand un autre fait au moins aussi bien pour tout
            le monde, et mieux pour quelqu&apos;un : il est écarté quel que soit son
            score. Parmi les autres sont retenus ceux qui atteignent le seuil :
            {` ${100 - meta.marginUsed} % du meilleur score du groupe (${pourcent(meta.best)})`}
            {meta.marginWasExtended ? ', marge élargie pour qu\u2019un vote reste possible' : ''}.
          </p>
          <Legende />

          <div style={{ display: 'grid', gap: 'var(--app-space-3)', marginTop: 'var(--app-space-3)' }}>
            {scenarios.map(s => (
              <LigneScenario key={s.id} scenario={s} seuil={meta.cutoff} />
            ))}
          </div>
        </div>
      )}
    </Carte>
  )
}

function Legende() {
  const item: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6 }
  return (
    <div style={{
      display: 'flex', flexWrap: 'wrap', columnGap: 'var(--app-space-4)', rowGap: 4,
      fontSize: 'var(--app-text-xs)', color: 'var(--app-text-muted)',
    }} aria-hidden="true">
      <span style={item}>
        <span style={{ width: 14, height: 8, borderRadius: 4, background: 'var(--app-primary)' }} />
        Groupe
      </span>
      <span style={item}>
        <span style={{ width: 3, height: 14, borderRadius: 2, background: 'var(--app-accent)' }} />
        Toi
      </span>
      <span style={item}>
        <span style={{ width: 2, height: 14, borderRadius: 1, background: 'var(--app-text)' }} />
        Seuil
      </span>
    </div>
  )
}

function LigneScenario({ scenario: s, seuil }: { scenario: ScenarioEvalue; seuil: number }) {
  const finaliste = s.status === 'finalist'
  const domine = s.status === 'dominated'
  return (
    <div style={{ opacity: finaliste ? 1 : domine ? 0.55 : 0.75 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 'var(--app-space-2)' }}>
        <span style={{
          fontSize: 'var(--app-text-xs)', fontWeight: finaliste ? 700 : 600,
          color: 'var(--app-text)', minWidth: 0, overflowWrap: 'anywhere',
        }}>
          {s.label}
        </span>
        <span style={{
          flexShrink: 0, fontSize: 'var(--app-text-xs)', fontWeight: 700,
          color: finaliste ? 'var(--app-success)' : 'var(--app-text-dim)',
        }}>
          {LIBELLE_STATUT[s.status]}
        </span>
      </div>
      <div aria-hidden="true" style={{
        position: 'relative', height: 10, marginTop: 4,
        borderRadius: 'var(--app-radius-full)', background: 'var(--app-surface-2)',
      }}>
        <div style={{
          position: 'absolute', left: 0, top: 0, bottom: 0,
          width: `${Math.max(0, Math.min(1, s.groupScore)) * 100}%`,
          borderRadius: 'var(--app-radius-full)',
          background: finaliste ? 'var(--app-primary)' : 'var(--app-border-strong)',
        }} />
        <div style={{
          position: 'absolute', top: -4, bottom: -4, width: 2, borderRadius: 1,
          left: `calc(${seuil * 100}% - 1px)`, background: 'var(--app-text)',
        }} />
        {s.myScore != null && (
          <div style={{
            position: 'absolute', top: -3, bottom: -3, width: 3, borderRadius: 2,
            left: `calc(${Math.max(0, Math.min(1, s.myScore)) * 100}% - 1.5px)`,
            background: 'var(--app-accent)',
          }} />
        )}
      </div>
      <div style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-text-muted)', marginTop: 4 }}>
        Groupe {pourcent(s.groupScore)}
        {s.myScore != null ? ` · Toi ${pourcent(s.myScore)}` : ' · Tu n\u2019y participes pas'}
      </div>
    </div>
  )
}

// ── Suite, par l'organisateur ──────────────────────────────────────────────

function Poursuite({
  evenementId, finalistes, gagnantDirect,
}: {
  evenementId: string
  finalistes: Finaliste[]
  gagnantDirect: boolean
}) {
  const router = useRouter()
  const [confirmation, setConfirmation] = useState(false)
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const aucun = finalistes.length === 0

  async function executer() {
    setEnCours(true)
    setErreur(null)
    try {
      if (aucun) {
        await revenirAuxActivites(evenementId)
        router.push(`/app/evenements/${evenementId}/activites`)
      } else {
        await poursuivreApresFiltre(evenementId, gagnantDirect ? finalistes[0] : null)
        // Vote ouvert : celui qui l'ouvre vote aussi. Gagnant direct : les
        // résultats n'existent pas encore dans l'application, retour à
        // l'événement, qui indique où les suivre.
        router.push(gagnantDirect
          ? `/app/evenements/${evenementId}`
          : `/app/evenements/${evenementId}/vote`)
      }
    } catch (e) {
      setErreur(e instanceof Error && e.message ? e.message : 'Connexion impossible.')
      setEnCours(false)
    }
  }

  const explication = aucun
    ? 'Aucun scénario ne peut être retenu. Rouvre les activités pour en proposer d\u2019autres ; un budget relevé depuis le site comptera à la prochaine validation des scénarios.'
    : gagnantDirect
    ? 'Un seul finaliste : il peut être retenu sans vote. N\u2019importe quel participant peut le faire.'
    : `N\u2019importe quel participant peut ouvrir le vote : chacun classera les ${finalistes.length} finalistes.`
  const action = aucun ? 'Rouvrir les activités' : gagnantDirect ? 'Retenir ce scénario' : 'Ouvrir le vote'
  const consequence = aucun
    ? 'L\u2019événement reviendra à la phase Activités.'
    : gagnantDirect
    ? 'L\u2019événement sera terminé pour tout le monde, et la satisfaction de chacun entrera dans son historique d\u2019équité. Ce choix est définitif.'
    : 'Le vote s\u2019ouvrira pour tout le monde, sur ces finalistes.'

  return (
    <Carte style={{ padding: 'var(--app-space-4)', borderColor: 'var(--app-border-strong)' }}>
      <h2 style={{ ...titreSection, margin: '0 0 var(--app-space-2)' }}>Étape suivante</h2>

      <p style={{
        fontSize: confirmation ? 'var(--app-text-sm)' : 'var(--app-text-xs)',
        color: confirmation ? 'var(--app-text)' : 'var(--app-text-dim)',
        margin: '0 0 var(--app-space-3)', lineHeight: 1.5,
      }}>
        {confirmation ? consequence : explication}
      </p>

      {!confirmation ? (
        <button type="button" onClick={() => setConfirmation(true)} style={aucun ? boutonContour : boutonPlein(true)}>
          {action}
        </button>
      ) : (
        <div style={{ display: 'flex', gap: 'var(--app-space-2)' }}>
          <button
            type="button"
            onClick={() => { setConfirmation(false); setErreur(null) }}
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

const titreSection: React.CSSProperties = {
  fontSize: 'var(--app-text-xs)', fontWeight: 700, textTransform: 'uppercase',
  letterSpacing: '0.06em', color: 'var(--app-text-dim)', margin: 'var(--app-space-2) 0 0',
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

const lienContour: React.CSSProperties = {
  ...boutonContour,
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  textDecoration: 'none',
}
