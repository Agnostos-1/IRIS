// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { estDepartRetour, QUESTION_PRESENCE } from '@/lib/question-engine/retour'
import type { EtatParcours } from '@/lib/question-engine/stockage'
import type { ReponseCarte } from '@/lib/question-engine/types'
import { useRetour } from '../_lib/jeu'
import { LIBELLE_RETOUR } from '../_lib/recapitulatif'
import Mascotte from './Mascotte'
import RecapitulatifJeu from './RecapitulatifJeu'
import {
  ANNULER, BoutonsCarte, CarteSeule, FERMER, Icone, Message,
  boutonPrincipal, boutonRond, boutonTexte, type LibellesCarte,
} from './JeuCartes'

/**
 * Retour après l'événement (étape 7 du Question Engine) : « Tu y étais ? »,
 * une carte par activité du scénario retenu (mêmes gestes que le jeu), la
 * sortie dans l'ensemble, puis le récapitulatif des goûts qui bougent. Rien
 * n'est écrit dans le profil sans accord ; la présence et la note d'ensemble
 * sont seulement enregistrées (aucun effet sur le Rᵢ en v1).
 */

const LIBELLES: LibellesCarte = LIBELLE_RETOUR

/** « samedi 12 septembre » (la date est un jour du calendrier, sans heure). */
function dateLisible(jour: string): string {
  const d = new Date(`${jour}T12:00:00Z`)
  if (Number.isNaN(d.getTime())) return jour
  return new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(d)
}

export default function RetourEvenement({ eventId }: { eventId: string }) {
  const router = useRouter()
  const retour = useRetour(eventId)
  const PAGE_EVENEMENT = `/app/evenements/${eventId}`
  const actionCarte = useRef<((r: ReponseCarte) => void) | null>(null)
  const [quitte, setQuitte] = useState(false)
  const [gardes, setGardes] = useState<number | null>(null)
  const [cloture, setCloture] = useState<'attente' | 'erreur' | null>(null)
  const { question, reponses, repondre, annuler, adopter, depart, parcoursId, vider } = retour

  const info = depart && estDepartRetour(depart) ? depart.retour : null
  const enCours = retour.statut === 'pret' && !retour.termine
  const absent = reponses.find(r => r.question === QUESTION_PRESENCE)?.reponse === 'non'
  const total = info ? info.activites.length + 2 : 0

  // Le geste « bas » (Bof) déclencherait le rafraîchissement de Chrome : bloqué tant que l'écran est ouvert.
  useEffect(() => {
    const html = document.documentElement, body = document.body
    const avant = [html.style.overscrollBehavior, body.style.overscrollBehavior]
    html.style.overscrollBehavior = body.style.overscrollBehavior = 'none'
    return () => { html.style.overscrollBehavior = avant[0]; body.style.overscrollBehavior = avant[1] }
  }, [])

  const surReponse = useCallback((r: ReponseCarte) => {
    if (question) repondre(question, r)
  }, [question, repondre])

  // Clavier : flèches = gestes (carte d'une activité, ou note d'ensemble), Retour arrière = annuler.
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (!enCours || !question) return
      if (e.key === 'Backspace') { e.preventDefault(); annuler(); return }
      const gestes = { ArrowLeft: 'non', ArrowDown: 'bof', ArrowRight: 'oui', ArrowUp: 'adore' } as const
      if (!(e.key in gestes)) return
      e.preventDefault()
      const r = gestes[e.key as keyof typeof gestes]
      if (question.format === 'activite') actionCarte.current?.(r)
      if (question.format === 'globale') surReponse(r)
    }
    window.addEventListener('keydown', touche)
    return () => window.removeEventListener('keydown', touche)
  }, [enCours, question, annuler, surReponse])

  // Absent : rien à récapituler, le retour est clos tout de suite (la réponse part d'abord).
  const clore = useCallback(async () => {
    if (!parcoursId) return
    setCloture('attente')
    try {
      await vider()
      const res = await fetch(`/api/question-engine/${parcoursId}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'terminer' }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.parcours) { setCloture('erreur'); return }
      adopter(json as EtatParcours)
      setCloture(null)
    } catch {
      setCloture('erreur')
    }
  }, [parcoursId, vider, adopter])

  const quitter = async () => {
    setQuitte(true)
    await vider(1500)
    router.push(PAGE_EVENEMENT)
  }

  const avantLecture = useCallback(() => vider(), [vider])
  const surValide = useCallback((e: EtatParcours, n: number) => { setGardes(n); adopter(e) }, [adopter])

  const nomSortie = info?.evenement.nom ?? 'la sortie'
  const recapitulatif = enCours && !question && !absent
  const rang = Math.min(reponses.length, total)

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 60, background: 'var(--app-bg)',
      display: 'flex', flexDirection: 'column', overscrollBehavior: 'none',
      padding: 'calc(env(safe-area-inset-top, 0px) + 10px) 16px calc(env(safe-area-inset-bottom, 0px) + 14px)',
    }}>
      <div style={{ maxWidth: 560, width: '100%', margin: '0 auto', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>

        {/* En-tête : fermer, progression, annuler */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button type="button" aria-label="Quitter" onClick={quitter} disabled={quitte} style={boutonRond}>
            <Icone d={FERMER} taille={20} />
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', gap: 4 }} aria-hidden="true">
              {Array.from({ length: total || 3 }, (_, i) => (
                <div key={i} style={{ flex: 1, height: 6, borderRadius: 3, background: 'var(--app-surface-2)', overflow: 'hidden' }}>
                  <div style={{
                    width: retour.termine || recapitulatif || i < rang ? '100%' : '0%',
                    height: '100%', background: 'var(--app-grad-accent)', transition: 'width 0.3s',
                  }} />
                </div>
              ))}
            </div>
            <div style={{
              fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)', marginTop: 6, textAlign: 'center',
              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
            }}>
              {recapitulatif ? 'Récapitulatif' : info ? `Retour sur ${nomSortie}` : '\u00A0'}
            </div>
          </div>
          <button type="button" aria-label="Annuler la dernière réponse" onClick={annuler}
            disabled={reponses.length === 0 || !enCours || cloture !== null}
            style={{ ...boutonRond, opacity: reponses.length === 0 || !enCours || cloture !== null ? 0.35 : 1 }}>
            <Icone d={ANNULER} taille={20} />
          </button>
        </div>

        {retour.alerte && (
          <div role="status" style={{
            marginTop: 10, padding: '8px 12px', borderRadius: 'var(--app-radius-sm)',
            background: 'var(--app-surface-2)', border: '1px solid var(--app-border-strong)',
            fontSize: 'var(--app-text-sm)', color: 'var(--app-text)', display: 'flex', alignItems: 'center', gap: 8,
          }}>
            <span style={{ flex: 1 }}>{retour.alerte}</span>
            <button type="button" onClick={retour.effacerAlerte} style={{ ...boutonTexte, minHeight: 32, padding: '0 4px' }}>OK</button>
          </div>
        )}

        {retour.statut === 'chargement' && (
          <div style={{ margin: 'auto 0' }}><Mascotte pose="reflexion" titre="Un instant…" anime={false} /></div>
        )}

        {retour.statut === 'erreur' && (
          <Message titre="Retour indisponible" texte={retour.erreur ?? undefined}>
            <button type="button" style={boutonPrincipal} onClick={() => router.push(PAGE_EVENEMENT)}>Retour à l&apos;événement</button>
            <button type="button" style={{ ...boutonTexte, minHeight: 44 }} onClick={retour.recommencer}>Réessayer</button>
          </Message>
        )}

        {/* Tu y étais ? */}
        {enCours && question?.format === 'presence' && info && (
          <div key="presence" style={{ margin: 'auto 0', display: 'flex', flexDirection: 'column', gap: 24, padding: '0 4px' }}>
            <Mascotte pose="accueil" grand
              avant={`Sortie du ${dateLisible(info.evenement.date)}`}
              titre={`Comment s\u2019est passée «\u00a0${nomSortie}\u00a0»\u00a0?`}
              apres={['Dis-moi d\u2019abord si tu y étais. Ça prend une minute.']} />
            <div style={{ display: 'grid', gap: 10 }}>
              <button type="button" style={boutonPrincipal} onClick={() => surReponse('oui')}>Oui, j&apos;y étais</button>
              <button type="button" style={{ ...boutonPrincipal, background: 'var(--app-surface-2)', color: 'var(--app-text)', border: '1.5px solid var(--app-border-strong)' }}
                onClick={() => surReponse('non')}>Non, je n&apos;ai pas pu venir</button>
            </div>
          </div>
        )}

        {/* Une carte par activité */}
        {enCours && question?.format === 'activite' && (
          <>
            <h1 style={{
              fontSize: 'var(--app-text-xl)', fontWeight: 800, letterSpacing: '-0.02em', textAlign: 'center',
              color: 'var(--app-text)', margin: '14px 0 4px',
            }}>
              Tu as aimé&nbsp;?
            </h1>
            <p style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)', textAlign: 'center', margin: '0 0 12px', minHeight: 16 }}>
              {reponses.length <= 1 ? 'Glisse la carte, ou utilise les boutons.' : '\u00A0'}
            </p>
            <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
              <CarteSeule key={`${question.id}-${reponses.length}`} p={{ option: question.option }}
                surReponse={surReponse} actionRef={actionCarte} libelles={LIBELLES} />
            </div>
            <div style={{ marginTop: 14 }}>
              <BoutonsCarte surChoix={r => actionCarte.current?.(r)} libelles={LIBELLES} />
            </div>
          </>
        )}

        {/* La sortie dans l'ensemble */}
        {enCours && question?.format === 'globale' && (
          <div key="globale" style={{ margin: 'auto 0', display: 'flex', flexDirection: 'column', gap: 28, padding: '0 4px' }}>
            <Mascotte pose="reflexion" grand
              titre={'Et la sortie dans l\u2019ensemble\u00a0?'}
              apres={['L\u2019ambiance, le groupe, le moment : tout compte.']} />
            <BoutonsCarte surChoix={surReponse} libelles={LIBELLES} />
          </div>
        )}

        {/* Absent : rien à noter. La flèche d'annulation reste là en cas d'erreur de bouton. */}
        {enCours && !question && absent && (
          <div key="absent" style={{ margin: 'auto 0', display: 'flex', flexDirection: 'column', gap: 24, padding: '0 4px' }}>
            <Mascotte pose="explique" grand
              titre={'Dommage que tu n\u2019aies pas pu venir.'}
              apres={cloture === 'erreur'
                ? ['Ta réponse n\u2019a pas pu être enregistrée. Vérifie ta connexion et réessaie.']
                : ['Ton profil ne change pas. Merci de me l\u2019avoir dit\u00a0!']} />
            <button type="button" style={{ ...boutonPrincipal, opacity: cloture === 'attente' ? 0.6 : 1 }}
              disabled={cloture === 'attente'} onClick={() => void clore()}>
              {cloture === 'attente' ? 'Enregistrement…' : cloture === 'erreur' ? 'Réessayer' : 'Terminer'}
            </button>
          </div>
        )}

        {recapitulatif && (
          <RecapitulatifJeu
            parcoursId={parcoursId}
            origine="retour"
            avantLecture={avantLecture}
            surValide={surValide}
            surRetour={() => router.push(PAGE_EVENEMENT)}
          />
        )}

        {retour.statut === 'pret' && retour.termine && (
          <div style={{ margin: 'auto 0', display: 'flex', flexDirection: 'column', gap: 24, padding: '0 4px' }}>
            {absent ? (
              <Mascotte pose="accueil" grand titre={'Merci, c\u2019est noté.'} apres={['On se retrouve à la prochaine sortie\u00a0!']} />
            ) : gardes !== null ? (
              <Mascotte pose="accueil" grand titre="Merci pour ton retour !" apres={[
                gardes > 0
                  ? `J\u2019ai mis à jour ${gardes > 1 ? `${gardes} de tes goûts` : 'un de tes goûts'}. Tu peux toujours les ajuster dans l\u2019onglet Profil.`
                  : 'Ton profil reste tel quel.',
                'Ton avis sert aussi à vérifier mes prévisions pour les prochaines sorties.',
              ]} />
            ) : (
              <Mascotte pose="explique" grand titre="Retour déjà donné" apres={['Ton avis sur cette sortie est enregistré. Merci\u00a0!']} />
            )}
            <button type="button" style={boutonPrincipal} onClick={() => router.push(PAGE_EVENEMENT)}>Retour à l&apos;événement</button>
          </div>
        )}
      </div>
    </div>
  )
}
