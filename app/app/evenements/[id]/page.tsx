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
import { Carte } from '../../_components/Ecran'
import Invitation from '../../_components/Invitation'
import InvitationProfil from '../../_components/InvitationProfil'
import InvitationRetour from '../../_components/InvitationRetour'
import InvitationInstallation from '../../_components/InvitationInstallation'
import { InvitationNotifications } from '../../_components/Notifications'
import ClotureDePhase from '../../_components/ClotureDePhase'
import ReglagesOrganisateur from '../../_components/ReglagesOrganisateur'
import { euros } from '../../_components/Journee'
import { DERNIERE_PHASE, phaseDe } from '../../_lib/phases'
import { PHASE_FILTRE } from '../../_lib/filtre'
import { disponiblesParDate, quorumActif } from '@/lib/iris/quorum'
import { PHASE_VOTE } from '../../_lib/vote'
import { PHASE_TERMINE } from '../../_lib/resultats'
import { PHASE_SCENARIOS } from '../../_lib/scenarios'
import { PHASE_DISPONIBILITES_CLOSES, type Participation } from '../../_lib/participation'

type DateProposee = string | { date?: string; label?: string; startTime?: string; endTime?: string }

type Evenement = {
  id: string
  name: string
  description: string | null
  phase: number
  proposedDates: DateProposee[]
  location: string | null
  deadline: string | null
  groupNames: string[]
  cancelledAt: string | null
  inviteCode: string | null
  createdBy: string
  openInvite: boolean
  quorum: number | null
  autoReminder: boolean
  revealAfterSubmit: boolean
  /** L'organisateur paie pour tout le groupe (mode choisi à la création). */
  budgetGlobalActif: boolean
  /** Montant : null s'il est masqué aux participants (l'organisateur le voit toujours). */
  budgetGlobal: number | null
  budgetVisible: boolean
  budgetOverrunPct: number | null
  /** Après la clôture des disponibilités : est-ce que je participe encore ? */
  myParticipation?: Participation
}

type Disponibilite = {
  email?: string
  userId: string
  displayName: string
  submitted: boolean
  statuses?: Record<string, string>
}

type Etat =
  | { nom: 'chargement' }
  | { nom: 'erreur'; message: string }
  | { nom: 'pret'; evenement: Evenement; disponibilites: Disponibilite[]; budgetMedian: number | null }

export default function DetailEvenementApp() {
  const params = useParams<{ id: string }>()
  const [etat, setEtat] = useState<Etat>({ nom: 'chargement' })

  const charger = useCallback(async () => {
    try {
      const reponse = await fetch(`/api/events/${params.id}`)
      if (!reponse.ok) {
        throw new Error(
          reponse.status === 401 ? 'Ta session a expiré. Reconnecte-toi.'
          : reponse.status === 404 ? 'Cet événement est introuvable.'
          : `Le serveur a répondu ${reponse.status}.`
        )
      }
      const d = await reponse.json()
      setEtat({
        nom: 'pret',
        evenement: d.event,
        disponibilites: d.availabilities ?? [],
        budgetMedian: d.medianBudget ?? null,
      })
    } catch (e) {
      setEtat({
        nom: 'erreur',
        message: e instanceof Error && e.message ? e.message : 'Connexion impossible.',
      })
    }
  }, [params.id])

  // Même raison qu'à la liste : les mises à jour d'état suivent toutes l'await.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { charger() }, [charger])

  return (
    <div style={{
      maxWidth: 560, margin: '0 auto', minWidth: 0,
      padding: 'calc(env(safe-area-inset-top, 0px) + var(--app-space-5)) var(--app-space-5) 0',
    }}>
      <Link href="/app/evenements" style={{
        display: 'inline-flex', alignItems: 'center', gap: 6,
        fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
        textDecoration: 'none', marginBottom: 'var(--app-space-4)',
        WebkitTapHighlightColor: 'transparent',
      }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 18l-6-6 6-6" />
        </svg>
        Événements
      </Link>

      {etat.nom === 'chargement' && (
        <Carte>
          <div style={{ height: 18, width: '65%', borderRadius: 6, background: 'var(--app-surface-2)' }} />
          <div style={{ height: 11, width: '40%', borderRadius: 6, marginTop: 12, background: 'var(--app-surface-2)' }} />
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
          <button onClick={() => { setEtat({ nom: 'chargement' }); charger() }} style={{
            width: '100%', borderRadius: 'var(--app-radius-sm)', border: 'none',
            background: 'var(--app-grad)', color: 'var(--app-on-primary)',
            fontSize: 'var(--app-text-sm)', fontWeight: 700, cursor: 'pointer',
          }}>
            Réessayer
          </button>
        </Carte>
      )}

      {etat.nom === 'pret' && (
        <Contenu
          evenement={etat.evenement}
          disponibilites={etat.disponibilites}
          budgetMedian={etat.budgetMedian}
          onEvenementChange={evenement => setEtat(e => e.nom === 'pret' ? { ...e, evenement } : e)}
          onRecharger={charger}
        />
      )}
    </div>
  )
}

function Contenu({
  evenement, disponibilites, budgetMedian, onEvenementChange, onRecharger,
}: {
  evenement: Evenement
  disponibilites: Disponibilite[]
  budgetMedian: number | null
  onEvenementChange: (evenement: Evenement) => void
  onRecharger: () => void
}) {
  const phase  = phaseDe(evenement.phase)
  const etape  = Math.min(Math.max(evenement.phase, 0), DERNIERE_PHASE)
  const repondu = disponibilites.filter(d => d.submitted).length

  // La route ne renvoie l'adresse électronique que pour la ligne de
  // l'utilisateur courant : c'est ce qui permet de reconnaître sa propre
  // ligne sans qu'aucun identifiant ne transite.
  const maLigne = disponibilites.find(d => d.email !== undefined)
  const jAiRepondu = maLigne?.submitted === true
  const jeSuisOrganisateur = maLigne?.userId === evenement.createdBy

  // Par défaut, seul l'organisateur invite. Il peut ouvrir ce droit à tous.
  const jePeuxInviter = jeSuisOrganisateur || evenement.openInvite

  // Après la clôture, seuls ceux disponibles à la date retenue participent.
  const jeParticipe = (evenement.myParticipation ?? 'participant') === 'participant'
  const dispoOuvertes = evenement.phase < PHASE_DISPONIBILITES_CLOSES
  const actif = !evenement.cancelledAt
  const quorum = quorumActif(evenement)

  // Le lien d'invitation se place selon le moment : en tête juste après la
  // création, sous les actions tant qu'on peut encore répondre, en fin de page
  // ensuite. Contenu n'est rendu que dans le navigateur, après le chargement.
  const vientDEtreCree = jeSuisOrganisateur && new URLSearchParams(window.location.search).has('cree')
  const invitation = evenement.inviteCode && actif && jePeuxInviter
    ? <Invitation code={evenement.inviteCode} nom={evenement.name} />
    : null

  return (
    <>
      <header style={{ marginBottom: 'var(--app-space-5)' }}>
        <div style={{
          display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
          gap: 'var(--app-space-3)', flexWrap: 'wrap',
        }}>
          <h1 style={{
            flex: 1, minWidth: 0, overflowWrap: 'anywhere',
            fontSize: 'var(--app-text-xl)', fontWeight: 800, letterSpacing: '-0.02em',
            color: 'var(--app-text)', margin: 0, lineHeight: 1.25,
          }}>
            {evenement.name}
          </h1>
          <span style={{
            flexShrink: 0, fontSize: 'var(--app-text-xs)', fontWeight: 700,
            color: phase.couleur, background: phase.fond,
            padding: '4px 10px', borderRadius: 'var(--app-radius-full)',
          }}>
            {phase.label}
          </span>
        </div>

        {evenement.groupNames.length > 0 && (
          <p style={{
            fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
            margin: 'var(--app-space-2) 0 0', overflowWrap: 'anywhere',
          }}>
            {evenement.groupNames.join(' · ')}
          </p>
        )}

        {evenement.budgetGlobalActif && (
          <p style={{
            fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
            margin: 'var(--app-space-1) 0 0', overflowWrap: 'anywhere',
          }}>
            {evenement.budgetGlobal != null
              ? `Pris en charge par ${jeSuisOrganisateur ? 'toi' : 'l\u2019organisateur'} : ${euros(evenement.budgetGlobal)} au total${evenement.budgetOverrunPct ? `, ${Math.round(evenement.budgetOverrunPct * 100)} % de dépassement toléré` : ''}${jeSuisOrganisateur && !evenement.budgetVisible ? ' (montant masqué aux participants)' : ''}`
              : 'Pris en charge par l\u2019organisateur'}
          </p>
        )}

        <div style={{
          height: 5, borderRadius: 'var(--app-radius-full)', marginTop: 'var(--app-space-4)',
          background: 'var(--app-surface-2)', overflow: 'hidden',
        }}>
          <div style={{
            width: `${(etape / DERNIERE_PHASE) * 100}%`, height: '100%',
            background: 'var(--app-grad)', borderRadius: 'inherit',
          }} />
        </div>
        <span style={{
          display: 'block', marginTop: 6,
          fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
        }}>
          Étape {etape} sur {DERNIERE_PHASE}
        </span>
      </header>

      {evenement.cancelledAt && (
        <Carte style={{
          marginBottom: 'var(--app-space-4)',
          borderColor: 'var(--app-danger)',
          background: 'rgba(248, 113, 113, 0.1)',
        }}>
          <span style={{ fontSize: 'var(--app-text-sm)', color: 'var(--app-danger)', fontWeight: 700 }}>
            Cet événement a été annulé.
          </span>
        </Carte>
      )}

      {actif && !jeParticipe && (
        <Carte style={{ marginBottom: 'var(--app-space-4)', background: 'var(--app-surface-2)' }}>
          <span style={{ fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)', lineHeight: 1.6 }}>
            {evenement.myParticipation === 'sansReponse'
              ? 'Tu ne participes pas à cet événement : tu n\u2019avais pas répondu avant la clôture des disponibilités. Tu peux suivre son déroulement.'
              : 'Tu ne participes pas à cet événement : tu n\u2019étais pas disponible à la date retenue. Tu peux suivre son déroulement.'}
          </span>
        </Carte>
      )}

      <div style={{ display: 'grid', gap: 'var(--app-space-3)' }}>

        {vientDEtreCree && dispoOuvertes && invitation && (
          <>
            <p role="status" style={{
              fontSize: 'var(--app-text-sm)', color: 'var(--app-text)',
              margin: 0, lineHeight: 1.6,
            }}>
              <strong>Ton événement est créé.</strong>{' '}
              Envoie ce lien à ceux que tu
              veux réunir : il suffit de l&apos;ouvrir pour participer.
            </p>
            {invitation}
          </>
        )}

        {/* Le profil compte jusqu'à la validation des scénarios, où le filtre est figé. */}
        {actif && jeParticipe && evenement.phase <= PHASE_SCENARIOS && <InvitationProfil />}

        {/* Une fois la sortie passée : ce que chacun en a pensé (la route décide si c'est le moment). */}
        {actif && jeParticipe && evenement.phase === PHASE_TERMINE && <InvitationRetour eventId={evenement.id} />}

        {evenement.description && (
          <Bloc titre="Description">
            <p style={{
              fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
              margin: 0, lineHeight: 1.6, overflowWrap: 'anywhere',
            }}>
              {evenement.description}
            </p>
          </Bloc>
        )}

        <Bloc titre={`Participants — ${repondu} sur ${disponibilites.length} ont répondu`}>
          <div style={{ display: 'grid', gap: 'var(--app-space-2)' }}>
            {disponibilites.map(d => (
              <div key={d.userId} style={{
                display: 'flex', alignItems: 'center', gap: 'var(--app-space-3)',
                minWidth: 0,
              }}>
                <Pastille repondu={d.submitted} />
                <span style={{
                  flex: 1, minWidth: 0, overflowWrap: 'anywhere',
                  fontSize: 'var(--app-text-sm)',
                  color: d.submitted ? 'var(--app-text)' : 'var(--app-text-dim)',
                }}>
                  {d.displayName}
                </span>
                <span style={{
                  flexShrink: 0, fontSize: 'var(--app-text-xs)',
                  color: d.submitted ? 'var(--app-success)' : 'var(--app-text-dim)',
                }}>
                  {d.submitted ? 'Répondu' : dispoOuvertes ? 'En attente' : 'Sans réponse'}
                </span>
              </div>
            ))}
            {disponibilites.length === 0 && (
              <span style={{ fontSize: 'var(--app-text-sm)', color: 'var(--app-text-dim)' }}>
                Aucun participant pour l&apos;instant.
              </span>
            )}
          </div>
        </Bloc>

        {/* Répondre n'a de sens qu'avant la clôture : le serveur refuse ensuite. */}
        {evenement.proposedDates.length > 0 && actif && dispoOuvertes && (
          <LienAction href={`/app/evenements/${evenement.id}/disponibilites`} principal={!jAiRepondu}>
            {jAiRepondu ? 'Modifier mes disponibilités' : 'Indiquer mes disponibilités'}
          </LienAction>
        )}

        {actif && (
          <LienAction href={`/app/evenements/${evenement.id}/activites`}>
            Voir les activités proposées
          </LienAction>
        )}

        {evenement.phase === PHASE_SCENARIOS && actif && (
          <LienAction href={`/app/evenements/${evenement.id}/scenarios`} principal>
            Voir les scénarios possibles
          </LienAction>
        )}

        {evenement.phase === PHASE_VOTE && actif && (
          <LienAction href={`/app/evenements/${evenement.id}/vote`} principal={jeParticipe}>
            {jeParticipe ? 'Voter' : 'Suivre le vote'}
          </LienAction>
        )}

        {evenement.phase === PHASE_TERMINE && actif && (
          <LienAction href={`/app/evenements/${evenement.id}/resultats`} principal>
            Voir les résultats
          </LienAction>
        )}

        {/* Le filtre reste consultable après l'ouverture du vote et la fin :
            ses chiffres sont figés depuis la validation des scénarios. */}
        {evenement.phase >= PHASE_FILTRE && actif && (
          <LienAction href={`/app/evenements/${evenement.id}/filtre`} principal={evenement.phase === PHASE_FILTRE}>
            {evenement.phase === PHASE_FILTRE ? 'Voir les finalistes' : 'Voir le filtre d\u2019équité'}
          </LienAction>
        )}

        {!vientDEtreCree && dispoOuvertes && invitation}

        {/* Arrivé par un lien d'invitation, dans le navigateur du téléphone : proposer l'appli, après les actions. */}
        <InvitationInstallation />
        {actif && evenement.phase < PHASE_TERMINE && (jAiRepondu || jeSuisOrganisateur) && <InvitationNotifications />}

        {evenement.proposedDates.length > 0 && (
          <Bloc titre="Dates proposées">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--app-space-2)' }}>
              {evenement.proposedDates.map((d, i) => {
                const texte = typeof d === 'string' ? d : (d.label ?? d.date ?? '')
                if (!texte) return null
                return (
                  <span key={i} style={{
                    fontSize: 'var(--app-text-xs)', color: 'var(--app-text)',
                    background: 'var(--app-surface-2)',
                    border: '1px solid var(--app-border)',
                    padding: '5px 10px', borderRadius: 'var(--app-radius-full)',
                    overflowWrap: 'anywhere',
                  }}>
                    {texte}
                  </span>
                )
              })}
            </div>
          </Bloc>
        )}

        {(evenement.location || evenement.deadline || budgetMedian !== null) && (
          <Bloc titre="Informations">
            <div style={{ display: 'grid', gap: 'var(--app-space-3)' }}>
              {evenement.location && <Ligne cle="Lieu" valeur={evenement.location} />}
              {evenement.deadline && (
                <Ligne cle="Échéance" valeur={formaterDate(evenement.deadline)} />
              )}
              {quorum !== null && (
                <Ligne cle="Quorum" valeur={`${quorum} personnes à une même date`} />
              )}
              {budgetMedian !== null && (
                <Ligne cle="Budget médian du groupe" valeur={`${budgetMedian} €`} />
              )}
            </div>
          </Bloc>
        )}

        {!dispoOuvertes && invitation}

        {jeSuisOrganisateur && !evenement.cancelledAt && (
          <ClotureDePhase
            // Remonté à chaque phase : l'état d'une clôture ne doit jamais
            // déborder sur la carte de la phase suivante.
            key={evenement.phase}
            evenementId={evenement.id}
            phase={evenement.phase}
            creneaux={evenement.proposedDates
              .map(d => typeof d === 'string'
                ? { date: d, label: d, startTime: '10:00', endTime: '18:00' }
                : {
                    date: d.date ?? '',
                    label: d.label ?? d.date ?? '',
                    // Un créneau absent retombe sur la journée par défaut :
                    // mieux vaut une fenêtre large qu'une date refusée faute
                    // d'horaires, le moteur filtrant de toute façon ensuite.
                    startTime: d.startTime ?? '10:00',
                    endTime: d.endTime ?? '18:00',
                  })
              .filter(c => c.date)}
            quorum={quorum}
            disponibles={disponiblesParDate(disponibilites)}
            onAvance={onRecharger}
          />
        )}

        {jeSuisOrganisateur && !evenement.cancelledAt && (
          <ReglagesOrganisateur
            evenementId={evenement.id}
            phase={evenement.phase}
            budgetGlobalActif={evenement.budgetGlobalActif}
            initiaux={{
              description:       evenement.description,
              deadline:          evenement.deadline,
              autoReminder:      evenement.autoReminder,
              revealAfterSubmit: evenement.revealAfterSubmit,
              openInvite:        evenement.openInvite,
              budgetGlobal:      evenement.budgetGlobal,
              budgetOverrunPct:  evenement.budgetOverrunPct ?? 0,
              quorum:            evenement.quorum,
            }}
            onEnregistre={reglages => onEvenementChange({ ...evenement, ...reglages })}
            onAnnule={() => onEvenementChange({ ...evenement, cancelledAt: new Date().toISOString() })}
          />
        )}
      </div>
    </>
  )
}

/** Bouton de navigation pleine largeur : plein pour l'action attendue, contour sinon. */
function LienAction({ href, principal = false, children }: { href: string; principal?: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
        minHeight: principal ? 52 : 48, borderRadius: 'var(--app-radius)',
        background: principal ? 'var(--app-grad)' : 'transparent',
        border: principal ? 'none' : '1.5px solid var(--app-border-strong)',
        color: principal ? 'var(--app-on-primary)' : 'var(--app-text)',
        fontSize: 'var(--app-text-sm)', fontWeight: 700,
        textDecoration: 'none', WebkitTapHighlightColor: 'transparent',
      }}
    >
      {children}
    </Link>
  )
}

function Bloc({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <Carte style={{ padding: 'var(--app-space-4)' }}>
      <h2 style={{
        fontSize: 'var(--app-text-xs)', fontWeight: 700, textTransform: 'uppercase',
        letterSpacing: '0.06em', color: 'var(--app-text-dim)',
        margin: '0 0 var(--app-space-3)', overflowWrap: 'anywhere',
      }}>
        {titre}
      </h2>
      {children}
    </Carte>
  )
}

function Ligne({ cle, valeur }: { cle: string; valeur: string }) {
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', gap: 'var(--app-space-3)',
      flexWrap: 'wrap', minWidth: 0,
    }}>
      <span style={{ fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)', minWidth: 0 }}>
        {cle}
      </span>
      <span style={{
        fontSize: 'var(--app-text-sm)', color: 'var(--app-text)', fontWeight: 600,
        textAlign: 'right', minWidth: 0, overflowWrap: 'anywhere',
      }}>
        {valeur}
      </span>
    </div>
  )
}

function Pastille({ repondu }: { repondu: boolean }) {
  return (
    <span
      aria-hidden="true"
      style={{
        flexShrink: 0, width: 20, height: 20, borderRadius: 'var(--app-radius-full)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: repondu ? 'rgba(52, 211, 153, 0.16)' : 'var(--app-surface-2)',
        border: `1px solid ${repondu ? 'var(--app-success)' : 'var(--app-border)'}`,
      }}
    >
      {repondu && (
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none"
          stroke="var(--app-success)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 6 9 17l-5-5" />
        </svg>
      )}
    </span>
  )
}

function formaterDate(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
}
