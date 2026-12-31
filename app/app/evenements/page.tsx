// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import Ecran, { Carte } from '../_components/Ecran'
import { DERNIERE_PHASE, phaseDe } from '../_lib/phases'
import type { Participation } from '../_lib/participation'

type Evenement = {
  id: string
  name: string
  groupName: string | null
  dateLabel: string | null
  phase: number
  /** Absent d'une ancienne réponse du serveur : on suppose « participant ». */
  participation?: Participation
  /** Retour après la sortie (étape 7) : à donner, en cours, donné ; null si sans objet. */
  retour?: 'pas_encore' | 'a_donner' | 'en_cours' | 'donne' | null
  /** La sortie est finie, ou sa date est dépassée. */
  passe?: boolean
  annule?: boolean
  /** Rangé par moi dans « Masqués » (privé). */
  masque?: boolean
}

type Etat =
  | { nom: 'chargement' }
  | { nom: 'erreur'; message: string }
  | { nom: 'pret'; evenements: Evenement[] }

export default function EvenementsApp() {
  const [etat, setEtat] = useState<Etat>({ nom: 'chargement' })

  // Volontairement sans setEtat synchrone : l'état initial vaut déjà
  // « chargement », et le poser ici déclencherait une mise à jour d'état
  // pendant l'effet. La nouvelle tentative le repose explicitement.
  const charger = useCallback(async () => {
    try {
      const reponse = await fetch('/api/events/mine')
      if (!reponse.ok) {
        // 401 inclus : la session a pu expirer pendant que l'application
        // dormait en arrière-plan, cas courant sur téléphone.
        throw new Error(
          reponse.status === 401
            ? 'Ta session a expiré. Reconnecte-toi.'
            : `Le serveur a répondu ${reponse.status}.`
        )
      }
      const donnees = await reponse.json()
      setEtat({ nom: 'pret', evenements: donnees.events ?? [] })
    } catch (e) {
      // Le client Supabase et fetch échouent silencieusement de façons très
      // différentes ; on retombe toujours sur un message actionnable.
      setEtat({
        nom: 'erreur',
        message: e instanceof Error && e.message
          ? e.message
          : 'Connexion impossible. Vérifie ton réseau.',
      })
    }
  }, [])

  // La règle vise les mises à jour d'état synchrones, qui enchaînent les rendus.
  // Ici, tout setEtat survient après l'await du fetch : c'est le motif de
  // chargement standard. Passer en composant serveur éviterait l'effet, mais
  // obligerait à dupliquer la résolution d'appartenance aux groupes que fait
  // déjà la route — précisément la duplication qu'on cherche à éviter.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { charger() }, [charger])

  return (
    <Ecran titre="Événements" sousTitre="Ceux auxquels tu participes">
      <Link
        href="/app/evenements/nouveau"
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
          minHeight: 48, marginBottom: 'var(--app-space-4)',
          borderRadius: 'var(--app-radius)',
          background: 'var(--app-grad)', color: 'var(--app-on-primary)',
          fontSize: 'var(--app-text-sm)', fontWeight: 700,
          textDecoration: 'none', WebkitTapHighlightColor: 'transparent',
        }}
      >
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
        Nouvel événement
      </Link>

      {etat.nom === 'chargement' && <Squelette />}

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

      {etat.nom === 'pret' && etat.evenements.length === 0 && (
        <Carte>
          <p style={{
            fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
            margin: 0, lineHeight: 1.6,
          }}>
            Aucun événement pour l&apos;instant. Dès qu&apos;on t&apos;invite à un
            événement, ou que tu en crées un, il apparaît ici.
          </p>
        </Carte>
      )}

      {etat.nom === 'pret' && etat.evenements.length > 0 && (
        <Liste
          evenements={etat.evenements}
          onChange={evenements => setEtat({ nom: 'pret', evenements })}
        />
      )}
    </Ecran>
  )
}

/** Un événement reste en tête tant que le retour sur la sortie est à donner. */
function retourAttendu(e: Evenement) {
  return e.retour === 'a_donner' || e.retour === 'en_cours'
}

/**
 * Ceux auxquels je participe et qui ne sont pas passés d'abord ; puis, repliés :
 * l'historique (passés ou annulés), les événements auxquels je ne participe
 * plus, et ceux que j'ai masqués.
 */
function Liste({ evenements, onChange }: { evenements: Evenement[]; onChange: (evenements: Evenement[]) => void }) {
  const [annulation, setAnnulation] = useState<{ id: string; nom: string } | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  // Stable : le bandeau relance sa minuterie quand cette fonction change.
  const fermerAnnulation = useCallback(() => setAnnulation(null), [])

  const visibles = evenements.filter(e => !e.masque)
  const participe = (e: Evenement) => (e.participation ?? 'participant') === 'participant'
  const fini = (e: Evenement) => !!(e.passe || e.annule)
  const miens = visibles.filter(e => participe(e) && (!fini(e) || retourAttendu(e)))
  const historique = visibles.filter(e => fini(e) && !(participe(e) && retourAttendu(e)))
  const indisponibles = visibles.filter(e => !participe(e) && !fini(e))
  const masques = evenements.filter(e => e.masque)

  // Mise à jour immédiate, puis enregistrement ; en cas d'échec, on revient
  // à l'état précédent et on le dit.
  async function ranger(id: string, masque: boolean) {
    const avant = evenements
    onChange(evenements.map(e => e.id === id ? { ...e, masque } : e))
    setErreur(null)
    const nom = evenements.find(e => e.id === id)?.name ?? ''
    setAnnulation(masque ? { id, nom } : null)
    try {
      const reponse = await fetch(`/api/events/${encodeURIComponent(id)}/masquer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ masque }),
      })
      if (!reponse.ok) {
        const donnees = await reponse.json().catch(() => ({}))
        throw new Error(donnees.error ?? `Le serveur a répondu ${reponse.status}.`)
      }
    } catch (e) {
      onChange(avant)
      setAnnulation(null)
      setErreur(e instanceof Error && e.message ? e.message : 'Connexion impossible.')
    }
  }

  return (
    <div style={{ display: 'grid', gap: 'var(--app-space-3)' }}>
      {erreur && (
        <p role="alert" style={{ fontSize: 'var(--app-text-sm)', color: 'var(--app-danger)', margin: 0, lineHeight: 1.5 }}>
          {erreur}
        </p>
      )}

      {miens.map(evenement => (
        <CarteEvenement key={evenement.id} evenement={evenement} onRanger={ranger} />
      ))}
      {miens.length === 0 && (
        <Carte>
          <p style={{ fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)', margin: 0, lineHeight: 1.6 }}>
            Aucun événement en cours auquel tu participes.
          </p>
        </Carte>
      )}

      <Section titre="Historique" evenements={historique} onRanger={ranger}
        explication="Les sorties passées et les événements annulés." />
      <Section titre="Indisponible" evenements={indisponibles} onRanger={ranger}
        explication="Les disponibilités sont closes et tu ne participes pas : pas de réponse à temps, ou indisponible à la date retenue. Tu peux en suivre le déroulement." />
      <Section titre="Masqués" evenements={masques} onRanger={ranger}
        explication="Rangés ici par toi. Personne d'autre ne le sait, et l'événement n'en est pas modifié." />

      {annulation && (
        <Annulation
          nom={annulation.nom}
          onAnnuler={() => ranger(annulation.id, false)}
          onFermer={fermerAnnulation}
        />
      )}
    </div>
  )
}

/** Section repliée : historique, indisponibles ou masqués. Absente si vide. */
function Section({ titre, explication, evenements, onRanger }: {
  titre: string
  explication: string
  evenements: Evenement[]
  onRanger: (id: string, masque: boolean) => void
}) {
  const [ouvert, setOuvert] = useState(false)
  if (evenements.length === 0) return null

  return (
    <section style={{ marginTop: 'var(--app-space-2)' }}>
      <button
        type="button"
        onClick={() => setOuvert(o => !o)}
        aria-expanded={ouvert}
        style={{
          width: '100%', minHeight: 44, display: 'flex', alignItems: 'center',
          justifyContent: 'space-between', gap: 'var(--app-space-3)',
          padding: '0 var(--app-space-1)', background: 'transparent', border: 'none',
          cursor: 'pointer', color: 'var(--app-text-dim)', textAlign: 'left',
          WebkitTapHighlightColor: 'transparent',
        }}
      >
        <span style={{
          fontSize: 'var(--app-text-xs)', fontWeight: 700, textTransform: 'uppercase',
          letterSpacing: '0.06em',
        }}>
          {`${titre} (${evenements.length})`}
        </span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
          style={{ transform: ouvert ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }}>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {ouvert && (
        <div style={{ display: 'grid', gap: 'var(--app-space-3)', marginTop: 'var(--app-space-2)' }}>
          <p style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)', margin: 0, lineHeight: 1.6 }}>
            {explication}
          </p>
          {evenements.map(evenement => (
            <CarteEvenement key={evenement.id} evenement={evenement} attenue onRanger={onRanger} />
          ))}
        </div>
      )}
    </section>
  )
}

/** Bandeau « Événement masqué · Annuler », en bas de l'écran, quelques secondes. */
function Annulation({ nom, onAnnuler, onFermer }: { nom: string; onAnnuler: () => void; onFermer: () => void }) {
  useEffect(() => {
    const minuterie = setTimeout(onFermer, 6000)
    return () => clearTimeout(minuterie)
  }, [nom, onFermer])

  return (
    <div role="status" style={{
      position: 'fixed', left: 'var(--app-space-4)', right: 'var(--app-space-4)',
      bottom: 'calc(var(--app-nav-height) + env(safe-area-inset-bottom, 0px) + var(--app-space-3))',
      zIndex: 60, maxWidth: 528, margin: '0 auto',
      display: 'flex', alignItems: 'center', gap: 'var(--app-space-3)',
      padding: 'var(--app-space-3) var(--app-space-4)',
      borderRadius: 'var(--app-radius)', background: 'var(--app-bg-elev)',
      border: '1px solid var(--app-border-strong)', boxShadow: 'var(--app-shadow)',
    }}>
      <span style={{ flex: 1, minWidth: 0, fontSize: 'var(--app-text-sm)', color: 'var(--app-text)', overflowWrap: 'anywhere' }}>
        {`« ${nom} » rangé dans Masqués.`}
      </span>
      <button type="button" onClick={onAnnuler} style={{
        flexShrink: 0, minHeight: 36, padding: '0 var(--app-space-3)',
        border: 'none', background: 'transparent', cursor: 'pointer',
        color: 'var(--app-primary)', fontSize: 'var(--app-text-sm)', fontWeight: 700,
      }}>
        Annuler
      </button>
    </div>
  )
}

/** Badge d'un événement : sa phase, ou ce qui le range dans l'historique. */
function badgeDe(evenement: Evenement) {
  const phase = phaseDe(evenement.phase)
  const neutre = { couleur: 'var(--app-text-muted)', fond: 'var(--app-surface-2)' }
  if (evenement.annule) return { ...neutre, label: 'Annulé' }
  if (evenement.passe) return evenement.phase >= DERNIERE_PHASE ? { ...phase, label: 'Terminé' } : { ...neutre, label: 'Non conclu' }
  // Conclu, sortie à venir : « Terminé » se lirait comme une sortie passée.
  if (evenement.phase >= DERNIERE_PHASE) return { ...phase, label: 'Décidé' }
  return phase
}

function CarteEvenement({ evenement, attenue = false, onRanger }: {
  evenement: Evenement
  attenue?: boolean
  onRanger: (id: string, masque: boolean) => void
}) {
  const badge = badgeDe(evenement)
  const etape = Math.min(Math.max(evenement.phase, 0), DERNIERE_PHASE)
  const avancement = (etape / DERNIERE_PHASE) * 100

  // Le groupe et la date se complètent sans toujours exister tous les deux.
  const contexte = [evenement.groupName, evenement.dateLabel].filter(Boolean).join(' · ')

  return (
    // Le bouton de rangement est à côté du lien, pas dedans : un bouton dans
    // un lien n'est pas valide, et un appui manqué ouvrirait l'événement.
    <div style={{ position: 'relative' }}>
    <Link
      href={`/app/evenements/${evenement.id}`}
      style={{
        display: 'block', textDecoration: 'none', color: 'inherit',
        borderRadius: 'var(--app-radius)',
        // Supprime le surlignage bleu au toucher sur Android.
        WebkitTapHighlightColor: 'transparent',
      }}
    >
    <Carte style={{ padding: 'var(--app-space-4)', opacity: attenue ? 0.7 : 1 }}>
      <div style={{
        display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
        gap: 'var(--app-space-3)', flexWrap: 'wrap',
      }}>
        <h2 style={{
          flex: 1, minWidth: 0, overflowWrap: 'anywhere',
          fontSize: 'var(--app-text-base)', fontWeight: 700,
          color: 'var(--app-text)', margin: 0, lineHeight: 1.3,
        }}>
          {evenement.name}
        </h2>

        <span style={{
          flexShrink: 0,
          fontSize: 'var(--app-text-xs)', fontWeight: 700,
          color: badge.couleur, background: badge.fond,
          padding: '4px 10px', borderRadius: 'var(--app-radius-full)',
        }}>
          {badge.label}
        </span>
      </div>

      {contexte && (
        <p style={{
          fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
          margin: 'var(--app-space-2) 0 0', overflowWrap: 'anywhere', lineHeight: 1.5,
        }}>
          {contexte}
        </p>
      )}

      <div style={{ marginTop: 'var(--app-space-4)', paddingRight: 96 }}>
        <div
          role="progressbar"
          aria-valuenow={etape}
          aria-valuemin={0}
          aria-valuemax={DERNIERE_PHASE}
          aria-label={`Étape ${etape} sur ${DERNIERE_PHASE}`}
          style={{
            height: 5, borderRadius: 'var(--app-radius-full)',
            background: 'var(--app-surface-2)', overflow: 'hidden',
          }}
        >
          <div style={{
            width: `${avancement}%`, height: '100%',
            background: 'var(--app-grad)', borderRadius: 'inherit',
            transition: 'width .3s',
          }} />
        </div>
        <span style={{
          display: 'block', marginTop: 6,
          fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
        }}>
          Étape {etape} sur {DERNIERE_PHASE}
        </span>
      </div>

      {retourAttendu(evenement) && (
        <p style={{
          display: 'flex', alignItems: 'center', gap: 8, margin: 'var(--app-space-3) 0 0',
          fontSize: 'var(--app-text-sm)', fontWeight: 700, color: 'var(--app-primary)',
        }}>
          <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--app-grad-accent)', flexShrink: 0 }} />
          {evenement.retour === 'en_cours' ? 'Ton retour est à finir' : 'Donne ton avis sur la sortie'}
        </p>
      )}
    </Carte>
    </Link>

    <button
      type="button"
      onClick={() => onRanger(evenement.id, !evenement.masque)}
      aria-label={evenement.masque ? `Remettre « ${evenement.name} » dans la liste` : `Masquer « ${evenement.name} »`}
      style={{
        position: 'absolute',
        right: 'var(--app-space-2)',
        // Aligné sur la barre d'avancement ; plus bas quand la ligne du retour
        // s'ajoute sous la carte.
        bottom: retourAttendu(evenement) ? 'calc(var(--app-space-4) + 30px)' : 'var(--app-space-2)',
        minHeight: 40, padding: '0 var(--app-space-3)',
        display: 'flex', alignItems: 'center', gap: 6,
        border: 'none', borderRadius: 'var(--app-radius-sm)', background: 'transparent',
        color: 'var(--app-text-dim)', fontSize: 'var(--app-text-xs)', fontWeight: 600,
        cursor: 'pointer', opacity: attenue ? 0.85 : 1,
        WebkitTapHighlightColor: 'transparent',
      }}
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {evenement.masque
          ? <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>
          : <><path d="M3 3l18 18" /><path d="M10.6 5.1A10.8 10.8 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6C3.9 8.3 2 12 2 12s3.5 7 10 7a10 10 0 0 0 5.4-1.6" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></>}
      </svg>
      {evenement.masque ? 'Remettre' : 'Masquer'}
    </button>
    </div>
  )
}

/** Placeholders pendant le chargement, pour éviter un écran vide puis un saut. */
function Squelette() {
  return (
    <div style={{ display: 'grid', gap: 'var(--app-space-3)' }} aria-hidden="true">
      {[0, 1, 2].map(i => (
        <Carte key={i} style={{ padding: 'var(--app-space-4)' }}>
          <div style={{
            height: 15, width: `${70 - i * 12}%`, borderRadius: 6,
            background: 'var(--app-surface-2)',
          }} />
          <div style={{
            height: 11, width: '45%', borderRadius: 6, marginTop: 10,
            background: 'var(--app-surface-2)',
          }} />
          <div style={{
            height: 5, width: '100%', borderRadius: 999, marginTop: 18,
            background: 'var(--app-surface-2)',
          }} />
        </Carte>
      ))}
    </div>
  )
}
