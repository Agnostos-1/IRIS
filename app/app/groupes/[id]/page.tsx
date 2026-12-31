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
import { Carte } from '../../_components/Ecran'
import Invitation from '../../_components/Invitation'
import { phaseDe } from '../../_lib/phases'
import {
  accepterInvitation, chargerGroupe, chargerRepreneurs, formaterCoefficient, quitterGroupe, supprimerGroupe,
  type DetailGroupe, type EvenementDuGroupe, type Repreneur,
} from '../../_lib/groupes'

type Etat =
  | { nom: 'chargement' }
  | { nom: 'erreur'; message: string }
  | { nom: 'pret'; detail: DetailGroupe }

export default function GroupeApp() {
  const params = useParams<{ id: string }>()
  const [etat, setEtat] = useState<Etat>({ nom: 'chargement' })

  const charger = useCallback(async () => {
    try {
      setEtat({ nom: 'pret', detail: await chargerGroupe(params.id) })
    } catch (e) {
      setEtat({ nom: 'erreur', message: e instanceof Error && e.message ? e.message : 'Connexion impossible.' })
    }
  }, [params.id])

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { charger() }, [charger])

  return (
    <div style={{
      maxWidth: 560, margin: '0 auto', minWidth: 0,
      padding: 'calc(env(safe-area-inset-top, 0px) + var(--app-space-5)) var(--app-space-5) 0',
    }}>
      <Link href="/app/groupes" style={lienRetour}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 18l-6-6 6-6" />
        </svg>
        Groupes
      </Link>

      {etat.nom === 'chargement' && (
        <Carte>
          <div style={{ height: 18, width: '60%', borderRadius: 6, background: 'var(--app-surface-2)' }} />
          <div style={{ height: 11, width: '35%', borderRadius: 6, marginTop: 12, background: 'var(--app-surface-2)' }} />
        </Carte>
      )}

      {etat.nom === 'erreur' && (
        <Carte>
          <p style={{ fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)', margin: '0 0 var(--app-space-4)', lineHeight: 1.6 }}>
            {etat.message}
          </p>
          <button onClick={() => { setEtat({ nom: 'chargement' }); charger() }} style={boutonPlein}>
            Réessayer
          </button>
        </Carte>
      )}

      {etat.nom === 'pret' && <Contenu detail={etat.detail} onRecharger={charger} />}
    </div>
  )
}

function Contenu({ detail, onRecharger }: { detail: DetailGroupe; onRecharger: () => Promise<void> }) {
  const { group: groupe, members: membres, events: evenements, riGroup } = detail
  const invite = groupe.myStatus === 'invited'
  const enCours = evenements.filter(e => e.etat === 'en_cours')
  const aVenir = evenements.filter(e => e.etat === 'a_venir')
  const passes = evenements.filter(e => e.etat === 'passe')
  const actifs = membres.filter(m => m.status === 'active').length

  return (
    <>
      <header style={{ marginBottom: 'var(--app-space-5)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--app-space-2)', flexWrap: 'wrap' }}>
          <h1 style={{
            fontSize: 'var(--app-text-2xl)', fontWeight: 800, letterSpacing: '-0.03em',
            color: 'var(--app-text)', margin: 0, overflowWrap: 'anywhere', minWidth: 0,
          }}>
            {groupe.name}
          </h1>
          {groupe.isOwner && <span style={pastille}>Propriétaire</span>}
        </div>
        {groupe.description && (
          <p style={{
            fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
            margin: 'var(--app-space-1) 0 0', lineHeight: 1.5, overflowWrap: 'anywhere',
          }}>
            {groupe.description}
          </p>
        )}
      </header>

      <div style={{ display: 'grid', gap: 'var(--app-space-4)', paddingBottom: 'var(--app-space-6)' }}>
        {invite
          ? <AccepterInvitation groupId={groupe.id} onAccepte={onRecharger} />
          : (
            <Link href={`/app/evenements/nouveau?groupe=${groupe.id}`} style={boutonPrincipal}>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
              Créer un événement avec ce groupe
            </Link>
          )}

        {riGroup !== null && <CarteCoefficient ri={riGroup} />}

        <Bloc titre="Événements">
          {evenements.length === 0 && (
            <p style={texteDiscret}>
              Aucun événement pour l&apos;instant.
            </p>
          )}
          {enCours.length > 0 && <ListeEvenements titre="En cours" evenements={enCours} />}
          {aVenir.length > 0 && <ListeEvenements titre="À venir" evenements={aVenir} />}
          {passes.length > 0 && <Passes evenements={passes} />}
        </Bloc>

        <Bloc titre={actifs === membres.length ? `Membres (${actifs})` : `Membres (${actifs} + ${membres.length - actifs} invité${membres.length - actifs > 1 ? 's' : ''})`}>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 'var(--app-space-2)' }}>
            {membres.map((m, i) => (
              <li key={i} style={{ display: 'flex', alignItems: 'center', gap: 'var(--app-space-3)', minWidth: 0 }}>
                <span aria-hidden="true" style={{
                  flexShrink: 0, width: 32, height: 32, borderRadius: 'var(--app-radius-full)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: 'var(--app-surface-2)', color: 'var(--app-primary)',
                  fontSize: 'var(--app-text-sm)', fontWeight: 700,
                }}>
                  {m.displayName.charAt(0).toUpperCase()}
                </span>
                <span style={{
                  flex: 1, minWidth: 0, overflowWrap: 'anywhere',
                  fontSize: 'var(--app-text-sm)', color: m.status === 'active' ? 'var(--app-text)' : 'var(--app-text-muted)',
                  fontWeight: m.isMe ? 700 : 500,
                }}>
                  {m.displayName}{m.isMe ? ' (toi)' : ''}
                </span>
                {m.isOwner && <span style={pastille}>Propriétaire</span>}
                {m.status === 'invited' && <span style={pastilleDiscrete}>Invité(e)</span>}
              </li>
            ))}
          </ul>
          {membres.some(m => m.status === 'invited') && (
            <p style={{ ...texteDiscret, marginTop: 'var(--app-space-3)' }}>
              Une personne invitée n&apos;est membre qu&apos;une fois l&apos;invitation acceptée.
            </p>
          )}
        </Bloc>

        {groupe.isOwner && groupe.inviteCode && (
          <Invitation code={groupe.inviteCode} nom={groupe.name} type="groupe" />
        )}

        {!invite && <SortieGroupe groupId={groupe.id} nom={groupe.name} proprietaire={groupe.isOwner} />}
      </div>
    </>
  )
}

function AccepterInvitation({ groupId, onAccepte }: { groupId: string; onAccepte: () => Promise<void> }) {
  const router = useRouter()
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  async function refuser() {
    setEnvoi(true)
    setErreur(null)
    try {
      await quitterGroupe(groupId)
      router.replace('/app/groupes')
    } catch (e) {
      setErreur(e instanceof Error && e.message ? e.message : 'Connexion impossible.')
      setEnvoi(false)
    }
  }

  async function accepter() {
    setEnvoi(true)
    setErreur(null)
    try {
      await accepterInvitation(groupId)
      await onAccepte()
    } catch (e) {
      setErreur(e instanceof Error && e.message ? e.message : 'Connexion impossible.')
      setEnvoi(false)
    }
  }

  return (
    <Carte style={{ padding: 'var(--app-space-4)', borderColor: 'var(--app-primary)' }}>
      <p style={{ fontSize: 'var(--app-text-sm)', color: 'var(--app-text)', margin: '0 0 var(--app-space-3)', lineHeight: 1.5 }}>
        On t&apos;a invité(e) dans ce groupe. Rejoins-le pour en faire partie : tu
        pourras alors créer des événements avec lui.
      </p>
      <button type="button" onClick={accepter} disabled={envoi} style={{
        ...boutonPlein, minHeight: 48, opacity: envoi ? 0.6 : 1, cursor: envoi ? 'default' : 'pointer',
      }}>
        {envoi ? 'Un instant\u2026' : 'Rejoindre le groupe'}
      </button>
      <button type="button" onClick={refuser} disabled={envoi} style={{
        ...boutonContour, marginTop: 'var(--app-space-2)', opacity: envoi ? 0.6 : 1, cursor: envoi ? 'default' : 'pointer',
      }}>
        Refuser l&apos;invitation
      </button>
      {erreur && (
        <p role="alert" style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-danger)', margin: 'var(--app-space-3) 0 0' }}>
          {erreur}
        </p>
      )}
    </Carte>
  )
}

/**
 * Quitter le groupe, ou le supprimer (propriétaire). Le propriétaire qui
 * quitte confie d'abord le groupe à un membre actif ; supprimer archive le
 * groupe sans toucher à ses événements (lib/groupes-sortie.ts).
 */
function SortieGroupe({ groupId, nom, proprietaire }: { groupId: string; nom: string; proprietaire: boolean }) {
  const router = useRouter()
  const [etape, setEtape] = useState<
    | { nom: 'repos' }
    | { nom: 'chargement' }
    | { nom: 'quitter'; repreneurs: Repreneur[] | null }
    | { nom: 'supprimer' }
  >({ nom: 'repos' })
  const [repreneur, setRepreneur] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  async function ouvrirQuitter() {
    setErreur(null)
    if (!proprietaire) { setEtape({ nom: 'quitter', repreneurs: null }); return }
    setEtape({ nom: 'chargement' })
    try {
      const repreneurs = await chargerRepreneurs(groupId)
      setRepreneur(repreneurs[0]?.id ?? '')
      setEtape({ nom: 'quitter', repreneurs })
    } catch (e) {
      setErreur(e instanceof Error && e.message ? e.message : 'Connexion impossible.')
      setEtape({ nom: 'repos' })
    }
  }

  async function confirmer(action: () => Promise<void>) {
    setEnvoi(true)
    setErreur(null)
    try {
      await action()
      router.replace('/app/groupes')
    } catch (e) {
      setErreur(e instanceof Error && e.message ? e.message : 'Connexion impossible.')
      setEnvoi(false)
    }
  }

  const annuler = () => { setEtape({ nom: 'repos' }); setErreur(null) }
  const messageErreur = erreur && (
    <p role="alert" style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-danger)', margin: 'var(--app-space-3) 0 0', lineHeight: 1.5 }}>
      {erreur}
    </p>
  )

  if (etape.nom === 'quitter') {
    const sansRepreneur = proprietaire && etape.repreneurs?.length === 0
    const pret = !proprietaire || !!repreneur
    return (
      <Bloc titre="Quitter le groupe">
        {sansRepreneur ? (
          <p style={{ ...texteDiscret, fontSize: 'var(--app-text-sm)' }}>
            Personne d&apos;autre n&apos;est membre actif : tu ne peux pas confier
            le groupe. Tu peux seulement le supprimer.
          </p>
        ) : (
          <>
            {proprietaire && (
              <label style={{ display: 'grid', gap: 'var(--app-space-2)', marginBottom: 'var(--app-space-3)' }}>
                <span style={{ fontSize: 'var(--app-text-sm)', color: 'var(--app-text)' }}>
                  À qui confier le groupe ?
                </span>
                <select id="groupe-repreneur" value={repreneur} onChange={e => setRepreneur(e.target.value)} style={champ}>
                  {etape.repreneurs?.map(r => <option key={r.id} value={r.id}>{r.displayName}</option>)}
                </select>
              </label>
            )}
            <p style={{ ...texteDiscret, fontSize: 'var(--app-text-sm)', marginBottom: 'var(--app-space-3)' }}>
              Tu ne verras plus les événements de {`« ${nom} »`}, sauf ceux où tu es
              convié(e) nommément ou auxquels tu as déjà répondu. Ton historique
              d&apos;équité est gardé. Pour revenir, il te faudra son lien
              d&apos;invitation.
            </p>
          </>
        )}
        <div style={{ display: 'flex', gap: 'var(--app-space-2)' }}>
          <button type="button" onClick={annuler} disabled={envoi} style={{ ...boutonContour, flex: 1, minHeight: 48 }}>
            Annuler
          </button>
          {!sansRepreneur && (
            <button
              type="button"
              disabled={envoi || !pret}
              onClick={() => confirmer(() => quitterGroupe(groupId, proprietaire ? repreneur : undefined))}
              style={boutonDanger(true, !envoi && pret)}
            >
              {envoi ? 'Un instant\u2026' : 'Quitter le groupe'}
            </button>
          )}
        </div>
        {messageErreur}
      </Bloc>
    )
  }

  if (etape.nom === 'supprimer') {
    return (
      <Bloc titre="Supprimer le groupe">
        <p style={{ ...texteDiscret, fontSize: 'var(--app-text-sm)', marginBottom: 'var(--app-space-3)' }}>
          {`« ${nom} » `}disparaîtra pour tous ses membres, son lien d&apos;invitation
          ne marchera plus et on ne pourra plus créer d&apos;événement avec lui.
          Ses événements, même en cours, continuent normalement pour ceux qui y
          participent, et l&apos;historique d&apos;équité est gardé.
        </p>
        <div style={{ display: 'flex', gap: 'var(--app-space-2)' }}>
          <button type="button" onClick={annuler} disabled={envoi} style={{ ...boutonContour, flex: 1, minHeight: 48 }}>
            Annuler
          </button>
          <button type="button" disabled={envoi} onClick={() => confirmer(() => supprimerGroupe(groupId))} style={boutonDanger(true, !envoi)}>
            {envoi ? 'Un instant\u2026' : 'Supprimer'}
          </button>
        </div>
        {messageErreur}
      </Bloc>
    )
  }

  return (
    <div style={{ display: 'grid', gap: 'var(--app-space-2)' }}>
      <button type="button" onClick={ouvrirQuitter} disabled={etape.nom === 'chargement'} style={boutonDanger(false)}>
        {etape.nom === 'chargement' ? 'Un instant\u2026' : 'Quitter le groupe'}
      </button>
      {proprietaire && (
        <button type="button" onClick={() => { setErreur(null); setEtape({ nom: 'supprimer' }) }} style={boutonDanger(false)}>
          Supprimer le groupe
        </button>
      )}
      {messageErreur}
    </div>
  )
}

function CarteCoefficient({ ri }: { ri: number }) {
  const arrondi = Math.round(ri * 100) / 100
  return (
    <Bloc titre={'Ton coefficient d\u2019équité ici'}>
      <p style={{ fontSize: 'var(--app-text-2xl)', fontWeight: 800, color: 'var(--app-text)', margin: 0 }}>
        {formaterCoefficient(ri)}
      </p>
      <p style={{ ...texteDiscret, marginTop: 'var(--app-space-2)' }}>
        {arrondi > 1
          ? 'Les derniers événements de ce groupe t\u2019ont moins satisfait que la médiane des participants : ton score y sera un peu relevé.'
          : arrondi < 1
            ? 'Les derniers événements de ce groupe t\u2019ont davantage satisfait que la médiane des participants : ton score y sera un peu modéré.'
            : 'Neutre : tes derniers événements dans ce groupe t\u2019ont satisfait autant que la médiane des participants.'}
      </p>
    </Bloc>
  )
}

function ListeEvenements({ titre, evenements }: { titre: string; evenements: EvenementDuGroupe[] }) {
  return (
    <div style={{ marginBottom: 'var(--app-space-3)' }}>
      <h3 style={sousTitre}>{titre}</h3>
      <div style={{ display: 'grid', gap: 'var(--app-space-2)' }}>
        {evenements.map(e => <LigneEvenement key={e.id} evenement={e} />)}
      </div>
    </div>
  )
}

function Passes({ evenements }: { evenements: EvenementDuGroupe[] }) {
  const [ouvert, setOuvert] = useState(false)
  return (
    <div>
      <button
        type="button"
        onClick={() => setOuvert(o => !o)}
        aria-expanded={ouvert}
        style={{
          width: '100%', minHeight: 40, display: 'flex', alignItems: 'center',
          justifyContent: 'space-between', gap: 'var(--app-space-3)', padding: 0,
          background: 'transparent', border: 'none', cursor: 'pointer',
          color: 'var(--app-text-dim)', textAlign: 'left', WebkitTapHighlightColor: 'transparent',
        }}
      >
        <span style={{ ...sousTitre, margin: 0 }}>{`Passés et hors participation (${evenements.length})`}</span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
          style={{ transform: ouvert ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }}>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {ouvert && (
        <div style={{ display: 'grid', gap: 'var(--app-space-2)', marginTop: 'var(--app-space-2)' }}>
          {evenements.map(e => <LigneEvenement key={e.id} evenement={e} attenue />)}
        </div>
      )}
    </div>
  )
}

const RAISONS: Record<NonNullable<EvenementDuGroupe['raison']>, string> = {
  annule: 'Annulé',
  non_participant: 'Sans toi',
  termine: 'Terminé',
}

function LigneEvenement({ evenement: e, attenue = false }: { evenement: EvenementDuGroupe; attenue?: boolean }) {
  const phase = phaseDe(e.phase)
  // Conclu mais pas encore passé : « Terminé » (libellé de la phase 7) se
  // lirait sous « À venir » comme une contradiction.
  const badge = e.raison
    ? { label: RAISONS[e.raison], couleur: 'var(--app-text-muted)', fond: 'var(--app-surface-2)' }
    : e.etat === 'a_venir' ? { ...phase, label: 'Décidé' } : phase
  return (
    <Link href={`/app/evenements/${e.id}`} style={{
      display: 'flex', alignItems: 'center', gap: 'var(--app-space-3)',
      minHeight: 48, padding: 'var(--app-space-2) var(--app-space-3)',
      borderRadius: 'var(--app-radius-sm)', border: '1px solid var(--app-border)',
      textDecoration: 'none', color: 'inherit', opacity: attenue ? 0.75 : 1,
      WebkitTapHighlightColor: 'transparent', minWidth: 0,
    }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 'var(--app-text-sm)', fontWeight: 600, color: 'var(--app-text)', overflowWrap: 'anywhere' }}>
          {e.name}
        </span>
        {e.dateLabel && (
          <span style={{ display: 'block', fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)', marginTop: 2, overflowWrap: 'anywhere' }}>
            {e.dateLabel}
          </span>
        )}
      </span>
      <span style={{
        flexShrink: 0, fontSize: 'var(--app-text-xs)', fontWeight: 700,
        color: badge.couleur, background: badge.fond,
        padding: '3px 9px', borderRadius: 'var(--app-radius-full)',
      }}>
        {badge.label}
      </span>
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

const lienRetour: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6,
  fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
  textDecoration: 'none', marginBottom: 'var(--app-space-4)',
  WebkitTapHighlightColor: 'transparent',
}

const boutonPlein: React.CSSProperties = {
  width: '100%', minHeight: 44, borderRadius: 'var(--app-radius-sm)', border: 'none',
  background: 'var(--app-grad)', color: 'var(--app-on-primary)',
  fontSize: 'var(--app-text-sm)', fontWeight: 700, cursor: 'pointer',
}

const boutonContour: React.CSSProperties = {
  width: '100%', minHeight: 44, borderRadius: 'var(--app-radius-sm)',
  border: '1.5px solid var(--app-border-strong)', background: 'transparent',
  color: 'var(--app-text)', fontSize: 'var(--app-text-sm)', fontWeight: 600,
  cursor: 'pointer', fontFamily: 'inherit',
}

/** Même rendu que dans Compte.tsx : contour rouge, ou plein pour la confirmation. */
function boutonDanger(plein: boolean, actif = true): React.CSSProperties {
  return {
    flex: 1, minWidth: 0, width: '100%', minHeight: 48, borderRadius: 'var(--app-radius-sm)',
    border: `1.5px solid ${actif ? 'var(--app-danger)' : 'var(--app-border)'}`,
    background: plein ? 'var(--app-danger)' : 'transparent',
    // Texte sombre : le rouge du thème, clair, ne contraste pas assez avec du blanc.
    color: plein ? '#2A0A0A' : actif ? 'var(--app-danger)' : 'var(--app-text-dim)',
    fontSize: 'var(--app-text-sm)', fontWeight: 700, cursor: actif ? 'pointer' : 'default', fontFamily: 'inherit',
  }
}

const champ: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', minHeight: 48, padding: '12px 14px',
  borderRadius: 'var(--app-radius-sm)', border: '1.5px solid var(--app-border-strong)',
  background: 'var(--app-bg-elev)', color: 'var(--app-text)', outline: 'none',
  fontSize: 16, fontFamily: 'inherit',
}

const boutonPrincipal: React.CSSProperties = {
  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
  minHeight: 52, borderRadius: 'var(--app-radius)',
  background: 'var(--app-grad)', color: 'var(--app-on-primary)',
  fontSize: 'var(--app-text-sm)', fontWeight: 700,
  textDecoration: 'none', WebkitTapHighlightColor: 'transparent',
}

const pastille: React.CSSProperties = {
  flexShrink: 0, fontSize: 'var(--app-text-xs)', fontWeight: 700,
  color: 'var(--app-primary)', background: 'var(--app-surface-2)',
  padding: '3px 9px', borderRadius: 'var(--app-radius-full)',
}

const pastilleDiscrete: React.CSSProperties = {
  flexShrink: 0, fontSize: 'var(--app-text-xs)', fontWeight: 600,
  color: 'var(--app-text-muted)', border: '1px solid var(--app-border-strong)',
  padding: '2px 8px', borderRadius: 'var(--app-radius-full)',
}

const sousTitre: React.CSSProperties = {
  fontSize: 'var(--app-text-xs)', fontWeight: 600, color: 'var(--app-text-muted)',
  margin: '0 0 var(--app-space-2)',
}

const texteDiscret: React.CSSProperties = {
  fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)', margin: 0, lineHeight: 1.6,
}
