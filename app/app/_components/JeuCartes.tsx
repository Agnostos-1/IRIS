// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { OptionPresentee, Presentation } from '@/lib/question-engine/parcours'
import type { EtatParcours, Origine } from '@/lib/question-engine/stockage'
import type { ReponseCarte, ReponsePaire } from '@/lib/question-engine/types'
import { ETAPES, progression, useParcours } from '../_lib/jeu'
import RecapitulatifJeu from './RecapitulatifJeu'
import Mascotte from './Mascotte'

/**
 * Écran du jeu de cartes (Question Engine).
 *
 * Plein écran, sans barre d'onglets. Carte seule : glisser à gauche (Pas pour
 * moi), en bas (Bof), à droite (Ça me tente), en haut (J'adore). Paire :
 * glisser vers l'option préférée, ou la toucher. Chaque geste a son bouton.
 * Les flèches du clavier font de même ; Retour arrière annule.
 */

type Carte = Extract<Presentation, { format: 'carte' }>
type Paire = Extract<Presentation, { format: 'paire' }>
export type ReponseCarteJouee = Exclude<ReponseCarte, 'passe'>
/** Libellés des quatre réponses d'une carte (le jeu, ou le retour après une sortie). */
export type LibellesCarte = Record<ReponseCarteJouee, string>

const DUREE_SORTIE = 230

/** Teinte de chaque type (guide des illustrations), pour le fond d'attente. */
const TEINTES: Record<string, string> = {
  'Restaurant': '#F59E0B', 'Escape Game': '#0F9F8F', 'Randonnée': '#22A355', 'Cinéma': '#3B82F6',
  'Soirée': '#EC4899', 'Musée': '#CA8A04', 'Sport': '#F97316', 'Karaoké': '#8B5CF6',
  'Détente': '#14B8A6', 'Jeux': '#06B6D4', 'Visite': '#B7791F', 'Spectacle': '#DC2626',
  'Atelier': '#C2410C', 'Gastronomie': '#9F1239', 'Pique-nique': '#84CC16', 'Shopping': '#FB7185',
}

const SENS_CARTE: Record<ReponseCarteJouee, { libelle: string; couleur: string; x: number; y: number }> = {
  non:   { libelle: 'Pas pour moi', couleur: '#F87171', x: -1, y: 0 },
  bof:   { libelle: 'Bof',          couleur: '#A99BC4', x: 0,  y: 1 },
  oui:   { libelle: 'Ça me tente',  couleur: '#34D399', x: 1,  y: 0 },
  adore: { libelle: 'J\u2019adore', couleur: '#E879F9', x: 0,  y: -1 },
}
const ORDRE_BOUTONS: ReponseCarteJouee[] = ['non', 'bof', 'oui', 'adore']
const LIBELLES_JEU: LibellesCarte = { non: SENS_CARTE.non.libelle, bof: SENS_CARTE.bof.libelle, oui: SENS_CARTE.oui.libelle, adore: SENS_CARTE.adore.libelle }

function mouvementReduit(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

function vibrer() {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(10)
}

// ─── Icônes (SVG : pas d'emoji dans l'interface) ─────────────────────────────

export function Icone({ d, taille = 22 }: { d: string; taille?: number }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}
const FLECHES: Record<ReponseCarteJouee, string> = {
  non: 'M19 12H5m6-6-6 6 6 6',
  bof: 'M12 5v14m-6-6 6 6 6-6',
  oui: 'M5 12h14m-6-6 6 6-6 6',
  adore: 'M12 19V5m-6 6 6-6 6 6',
}
export const FERMER = 'M6 6l12 12M18 6 6 18'
export const ANNULER = 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11'

// ─── Illustration ────────────────────────────────────────────────────────────

/** Image du type, ou fond teinté avec le nom tant que l'image n'existe pas. */
function Illustration({ option }: { option: OptionPresentee }) {
  // Sans illustration (type personnalisé), le nom du type sur fond teinté.
  const [echec, setEchec] = useState(!option.illustration)
  const teinte = TEINTES[option.type] ?? '#8B5CF6'
  return (
    <div style={{
      position: 'absolute', inset: 0, overflow: 'hidden',
      background: `radial-gradient(120% 70% at 50% 38%, ${teinte}55 0%, #231738 55%, #0B0714 100%)`,
    }}>
      {!echec && (
        // eslint-disable-next-line @next/next/no-img-element -- images déjà dimensionnées et compressées, servies telles quelles
        <img
          src={`/question-engine/${option.illustration}`}
          alt=""
          draggable={false}
          decoding="async"
          onError={() => setEchec(true)}
          style={{
            width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center',
            transform: option.miroir ? 'scaleX(-1)' : undefined, userSelect: 'none', pointerEvents: 'none',
          }}
        />
      )}
      {echec && (
        <div aria-hidden="true" style={{
          position: 'absolute', left: 0, right: 0, top: '30%', textAlign: 'center', padding: '0 8%',
          fontSize: 'clamp(20px, 7vw, 34px)', fontWeight: 800, letterSpacing: '-0.02em',
          color: '#F4F1FB', opacity: 0.22, overflowWrap: 'anywhere',
        }}>
          {option.type}
        </div>
      )}
    </div>
  )
}

/** Texte et badges posés en bas de l'image. */
function Legende({ option, compacte }: { option: OptionPresentee; compacte?: boolean }) {
  return (
    <div style={{
      position: 'absolute', left: 0, right: 0, bottom: 0,
      padding: compacte ? '48px 10px 12px' : '72px 18px 18px',
      background: 'linear-gradient(to top, rgba(11,7,20,0.94) 0%, rgba(11,7,20,0.75) 55%, rgba(11,7,20,0) 100%)',
      color: '#F4F1FB', pointerEvents: 'none',
    }}>
      <div style={{
        fontSize: compacte ? 'var(--app-text-sm)' : 'var(--app-text-lg)', fontWeight: 700,
        lineHeight: 1.3, overflowWrap: 'anywhere',
      }}>
        {option.texte}
      </div>
      {option.badges.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 8 }}>
          {option.badges.map(b => (
            <span key={b} style={{
              fontSize: 'var(--app-text-xs)', fontWeight: 600, lineHeight: 1.3,
              padding: '3px 8px', borderRadius: 'var(--app-radius-full)',
              background: 'rgba(11,7,20,0.65)', border: '1px solid rgba(244,241,251,0.22)',
            }}>
              {b}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Glisser ─────────────────────────────────────────────────────────────────

interface Trace { x: number; y: number; t: number; id: number }

/** Suivi d'un doigt (ou de la souris) sur un élément : déplacement et vitesse. */
function useGlisser(actif: boolean, surFin: (dx: number, dy: number, vx: number, vy: number, duree: number, x: number) => void) {
  const debut = useRef<Trace | null>(null)
  const dernier = useRef<Trace | null>(null)
  const [delta, setDelta] = useState({ dx: 0, dy: 0 })

  const gestes = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (!actif || debut.current) return
      // Garde le geste même si le doigt sort de la carte ; peut échouer si le doigt est déjà levé.
      try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* le geste continue sans capture */ }
      debut.current = dernier.current = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId }
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      if (!debut.current || e.pointerId !== debut.current.id) return
      dernier.current = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId }
      setDelta({ dx: e.clientX - debut.current.x, dy: e.clientY - debut.current.y })
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      const d = debut.current
      if (!d || e.pointerId !== d.id) return
      const duree = Math.max(1, e.timeStamp - d.t)
      const dx = e.clientX - d.x, dy = e.clientY - d.y
      // Vitesse sur l'ensemble du geste : simple et assez stable pour reconnaître un lancer.
      debut.current = dernier.current = null
      setDelta({ dx: 0, dy: 0 })
      const rect = e.currentTarget.getBoundingClientRect()
      surFin(dx, dy, dx / duree, dy / duree, duree, e.clientX - rect.left)
    },
    onPointerCancel: () => { debut.current = dernier.current = null; setDelta({ dx: 0, dy: 0 }) },
  }
  return { delta, gestes }
}

// ─── Carte seule ─────────────────────────────────────────────────────────────

function sensDe(dx: number, dy: number): ReponseCarteJouee {
  if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? 'non' : 'oui'
  return dy < 0 ? 'adore' : 'bof'
}

export function CarteSeule({ p, surReponse, actionRef, libelles = LIBELLES_JEU }: {
  p: Pick<Carte, 'option'>
  surReponse: (r: ReponseCarte) => void
  actionRef: React.MutableRefObject<((r: ReponseCarte) => void) | null>
  libelles?: LibellesCarte
}) {
  const [sortie, setSortie] = useState<ReponseCarteJouee | null>(null)
  const zone = useRef<HTMLDivElement>(null)

  const valider = useCallback((r: ReponseCarte) => {
    if (sortie) return
    vibrer()
    if (r === 'passe' || mouvementReduit()) { surReponse(r); return }
    setSortie(r)
    setTimeout(() => surReponse(r), DUREE_SORTIE)
  }, [sortie, surReponse])

  useEffect(() => { actionRef.current = valider; return () => { actionRef.current = null } }, [valider, actionRef])

  const { delta, gestes } = useGlisser(!sortie, (dx, dy, vx, vy) => {
    const largeur = zone.current?.offsetWidth ?? 320
    const seuil = Math.min(110, largeur * 0.28)
    const distance = Math.max(Math.abs(dx), Math.abs(dy))
    const lance = Math.max(Math.abs(vx), Math.abs(vy)) > 0.65 && distance > 30
    if (distance >= seuil || lance) valider(sensDe(dx, dy))
  })

  const distance = Math.max(Math.abs(delta.dx), Math.abs(delta.dy))
  const tentative = distance > 12 ? sensDe(delta.dx, delta.dy) : null
  const force = Math.min(1, distance / 100)
  const s = sortie ? SENS_CARTE[sortie] : null
  const transform = s
    ? `translate(${s.x * 140}%, ${s.y * 130}%) rotate(${s.x * 18}deg)`
    : `translate(${delta.dx}px, ${delta.dy}px) rotate(${delta.dx / 22}deg)`

  return (
    <div ref={zone} style={{ position: 'relative', height: '100%', width: '100%', display: 'flex', justifyContent: 'center' }}>
      <div
        {...gestes}
        role="group"
        aria-label={`${p.option.texte.replace(/[.!?…]$/, '')}. Glisse à gauche : ${libelles.non.toLowerCase()}, en bas : ${libelles.bof.toLowerCase()}, à droite : ${libelles.oui.toLowerCase()}, en haut : ${libelles.adore.toLowerCase()}.`}
        style={{
          position: 'relative', height: '100%', aspectRatio: '2 / 3', maxWidth: '100%',
          borderRadius: 'var(--app-radius-lg)', overflow: 'hidden',
          boxShadow: 'var(--app-shadow)', background: '#0B0714',
          touchAction: 'none', userSelect: 'none', cursor: sortie ? 'default' : 'grab',
          transform, opacity: s ? 0 : 1,
          transition: delta.dx || delta.dy ? 'none' : `transform ${DUREE_SORTIE}ms ease-in, opacity ${DUREE_SORTIE}ms ease-in`,
          animation: 'jeu-apparition 180ms ease-out',
        }}
      >
        <Illustration option={p.option} />
        <Legende option={p.option} />
        {(tentative || sortie) && (() => {
          const cle = (sortie ?? tentative)!
          const sens = SENS_CARTE[cle]
          return (
            <div aria-hidden="true" style={{
              position: 'absolute', top: '16%', left: '50%',
              transform: 'translateX(-50%) rotate(-8deg)',
              padding: '6px 16px', borderRadius: 'var(--app-radius-sm)',
              border: `3px solid ${sens.couleur}`, color: sens.couleur,
              background: 'rgba(11,7,20,0.55)',
              fontSize: 'var(--app-text-xl)', fontWeight: 800, whiteSpace: 'nowrap',
              opacity: sortie ? 1 : force,
            }}>
              {libelles[cle]}
            </div>
          )
        })()}
      </div>
    </div>
  )
}

/** Les quatre boutons d'une carte, et « Passer » s'il est proposé. */
export function BoutonsCarte({ surChoix, libelles = LIBELLES_JEU, passer = true }: {
  surChoix: (r: ReponseCarte) => void
  libelles?: LibellesCarte
  passer?: boolean
}) {
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
        {ORDRE_BOUTONS.map(r => {
          const sens = SENS_CARTE[r]
          return (
            <button key={r} type="button" onClick={() => surChoix(r)} style={{
              flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
              background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--app-text-muted)',
            }}>
              <span style={{
                width: 52, height: 52, borderRadius: '50%', display: 'grid', placeItems: 'center',
                border: `2px solid ${sens.couleur}`, color: sens.couleur, background: 'var(--app-surface)',
              }}>
                <Icone d={FLECHES[r]} />
              </span>
              <span style={{ fontSize: 'var(--app-text-xs)', fontWeight: 600, textAlign: 'center', lineHeight: 1.2 }}>{libelles[r]}</span>
            </button>
          )
        })}
      </div>
      {passer && (
        <div style={{ textAlign: 'center', marginTop: 4 }}>
          <button type="button" style={boutonTexte} onClick={() => surChoix('passe')}>Passer</button>
        </div>
      )}
    </div>
  )
}

// ─── Paire ───────────────────────────────────────────────────────────────────

function PaireGlissee({ p, surReponse, actionRef }: {
  p: Paire
  surReponse: (r: ReponsePaire) => void
  actionRef: React.MutableRefObject<((r: ReponsePaire) => void) | null>
}) {
  const [choix, setChoix] = useState<ReponsePaire | null>(null)
  const zone = useRef<HTMLDivElement>(null)

  const valider = useCallback((r: ReponsePaire) => {
    if (choix) return
    vibrer()
    if ((r !== 'gauche' && r !== 'droite') || mouvementReduit()) { surReponse(r); return }
    setChoix(r)
    setTimeout(() => surReponse(r), DUREE_SORTIE + 60)
  }, [choix, surReponse])

  useEffect(() => { actionRef.current = valider; return () => { actionRef.current = null } }, [valider, actionRef])

  const { delta, gestes } = useGlisser(!choix, (dx, dy, vx, _vy, duree, x) => {
    const largeur = zone.current?.offsetWidth ?? 340
    // Un toucher (presque sans mouvement) choisit la moitié touchée.
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8 && duree < 500) { valider(x < largeur / 2 ? 'gauche' : 'droite'); return }
    const seuil = Math.min(100, largeur * 0.25)
    if (Math.abs(dx) >= seuil || (Math.abs(vx) > 0.6 && Math.abs(dx) > 30)) valider(dx < 0 ? 'gauche' : 'droite')
  })

  // Inclinaison affichée : pleine à 90 px, un peu avant le seuil de validation.
  const penche = choix === 'gauche' ? -1 : choix === 'droite' ? 1 : Math.max(-1, Math.min(1, delta.dx / 90))

  const moitie = (cote: 'gauche' | 'droite') => {
    const option = cote === 'gauche' ? p.gauche : p.droite
    const signe = cote === 'gauche' ? -1 : 1
    const favorise = penche * signe > 0
    const assombri = favorise ? 0 : Math.abs(penche) * 0.6
    const grandit = choix ? (choix === cote ? 1 : 0.0001) : 1
    return (
      <div key={cote} style={{
        position: 'relative', flex: `${grandit} 1 0`, minWidth: 0, overflow: 'hidden',
        transition: choix ? `flex-grow ${DUREE_SORTIE}ms ease-out` : 'none',
      }}>
        <Illustration option={option} />
        <Legende option={option} compacte />
        <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: `rgba(11,7,20,${assombri})`, pointerEvents: 'none' }} />
        {favorise && Math.abs(penche) > 0.15 && (
          <div aria-hidden="true" style={{
            position: 'absolute', inset: 0, pointerEvents: 'none',
            boxShadow: `inset 0 0 0 ${Math.round(2 + 3 * Math.abs(penche))}px var(--app-accent)`,
          }} />
        )}
      </div>
    )
  }

  return (
    <div ref={zone} style={{ position: 'relative', height: '100%', width: '100%' }}>
      <div
        {...gestes}
        role="group"
        aria-label={`${p.gauche.texte}, ou ${p.droite.texte}. Glisse vers ton choix, ou touche-le.`}
        style={{
          position: 'relative', height: '100%', width: '100%', display: 'flex',
          borderRadius: 'var(--app-radius-lg)', overflow: 'hidden', boxShadow: 'var(--app-shadow)',
          background: '#0B0714', touchAction: 'none', userSelect: 'none', cursor: choix ? 'default' : 'grab',
          transform: `translateX(${choix ? 0 : delta.dx * 0.25}px)`,
          transition: delta.dx ? 'none' : 'transform 160ms ease-out',
          animation: 'jeu-apparition 180ms ease-out',
        }}
      >
        {moitie('gauche')}
        {!choix && (
          <>
            <div aria-hidden="true" style={{ width: 2, background: 'rgba(244,241,251,0.75)', flexShrink: 0 }} />
            <div aria-hidden="true" style={{
              position: 'absolute', top: '38%', left: '50%', transform: 'translate(-50%, -50%)', zIndex: 2,
              width: 40, height: 40, borderRadius: '50%', display: 'grid', placeItems: 'center',
              background: 'var(--app-bg)', border: '2px solid rgba(244,241,251,0.75)',
              color: '#F4F1FB', fontSize: 'var(--app-text-sm)', fontWeight: 800,
            }}>
              ou
            </div>
          </>
        )}
        {moitie('droite')}
      </div>
      {/* Boutons invisibles à l'œil mais atteignables au lecteur d'écran et au clavier. */}
      <div style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>
        <button type="button" onClick={() => valider('gauche')}>Je choisis : {p.gauche.texte}</button>
        <button type="button" onClick={() => valider('droite')}>Je choisis : {p.droite.texte}</button>
      </div>
    </div>
  )
}

// ─── Écran ───────────────────────────────────────────────────────────────────

export const boutonRond: React.CSSProperties = {
  width: 44, height: 44, borderRadius: '50%', display: 'grid', placeItems: 'center',
  background: 'var(--app-surface)', border: '1px solid var(--app-border)', color: 'var(--app-text)',
  cursor: 'pointer', padding: 0, flexShrink: 0,
}

export const boutonTexte: React.CSSProperties = {
  background: 'none', border: 'none', color: 'var(--app-text-muted)', cursor: 'pointer',
  fontSize: 'var(--app-text-sm)', fontWeight: 600, padding: '0 12px',
}

const boutonPilule: React.CSSProperties = {
  flex: 1, minWidth: 0, borderRadius: 'var(--app-radius-full)', padding: '0 14px',
  background: 'var(--app-surface)', border: '1px solid var(--app-border-strong)', color: 'var(--app-text)',
  fontSize: 'var(--app-text-sm)', fontWeight: 600, cursor: 'pointer',
}

export const boutonPrincipal: React.CSSProperties = {
  width: '100%', borderRadius: 'var(--app-radius)', padding: '0 16px', minHeight: 50,
  background: 'var(--app-grad)', border: 'none', color: 'var(--app-on-primary)',
  fontSize: 'var(--app-text-base)', fontWeight: 700, cursor: 'pointer',
}

export function Message({ titre, texte, children }: { titre: string; texte?: string; children?: React.ReactNode }) {
  return (
    <div style={{ margin: 'auto 0', textAlign: 'center', padding: '0 8px' }}>
      <h2 style={{ fontSize: 'var(--app-text-xl)', fontWeight: 800, margin: '0 0 10px', color: 'var(--app-text)' }}>{titre}</h2>
      {texte && <p style={{ fontSize: 'var(--app-text-base)', color: 'var(--app-text-muted)', lineHeight: 1.55, margin: '0 0 24px' }}>{texte}</p>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>{children}</div>
    </div>
  )
}

export default function JeuCartes({ origine, retour = '/app/profil', libelleRetour = 'Retour au profil' }: {
  origine: Origine
  /** Page où l'on va en quittant ou en terminant (le profil, ou la page d'où vient le premier lancement). */
  retour?: string
  libelleRetour?: string
}) {
  const RETOUR = retour
  const premier = origine === 'premier_lancement'
  const router = useRouter()
  const jeu = useParcours(origine)
  const actionCarte = useRef<((r: ReponseCarte) => void) | null>(null)
  const actionPaire = useRef<((r: ReponsePaire) => void) | null>(null)
  const [quitte, setQuitte] = useState(false)
  // 'arret' : la personne veut s'arrêter en cours de partie ; 'recap' : elle a demandé le récapitulatif.
  const [vue, setVue] = useState<'jeu' | 'arret' | 'recap'>('jeu')
  // Nombre de changements gardés au récapitulatif, une fois validé.
  const [gardes, setGardes] = useState<number | null>(null)
  const { question, reponses, repondre, annuler, adopter } = jeu
  const enJeu = jeu.statut === 'pret' && !jeu.perime && !jeu.termine
  // Fin de partie (plus de question) ou arrêt demandé : récapitulatif.
  const recapitulatif = enJeu && (vue === 'recap' || !question)
  const cartes = enJeu && vue === 'jeu' && !!question

  // Le geste « bas » (Bof) déclencherait le rafraîchissement de Chrome : bloqué tant que l'écran est ouvert.
  useEffect(() => {
    const html = document.documentElement, body = document.body
    const avant = [html.style.overscrollBehavior, body.style.overscrollBehavior]
    html.style.overscrollBehavior = body.style.overscrollBehavior = 'none'
    return () => { html.style.overscrollBehavior = avant[0]; body.style.overscrollBehavior = avant[1] }
  }, [])

  // Clavier : flèches = gestes, Retour arrière = annuler.
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (!cartes) return
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea')) return
      if (e.key === 'Backspace') { e.preventDefault(); annuler(); return }
      const carte = { ArrowLeft: 'non', ArrowDown: 'bof', ArrowRight: 'oui', ArrowUp: 'adore' } as const
      const paire = { ArrowLeft: 'gauche', ArrowRight: 'droite' } as const
      if (question?.format === 'carte' && e.key in carte) { e.preventDefault(); actionCarte.current?.(carte[e.key as keyof typeof carte]) }
      if (question?.format === 'paire' && e.key in paire) { e.preventDefault(); actionPaire.current?.(paire[e.key as keyof typeof paire]) }
    }
    window.addEventListener('keydown', touche)
    return () => window.removeEventListener('keydown', touche)
  }, [question, annuler, cartes])

  const quitter = async () => {
    setQuitte(true)
    await jeu.vider(1500)
    router.push(RETOUR)
  }

  // En cours de partie, la croix propose de s'arrêter là (récapitulatif) ou de reprendre plus tard.
  const surCroix = () => {
    if (cartes && reponses.length > 0) setVue('arret')
    else void quitter()
  }

  const vider = jeu.vider
  const avantLecture = useCallback(() => vider(), [vider])
  const surValide = useCallback((e: EtatParcours, n: number) => { setGardes(n); adopter(e) }, [adopter])

  const surReponse = useCallback((r: ReponseCarte | ReponsePaire) => {
    if (question) repondre(question, r)
  }, [question, repondre])

  // Pendant le chargement, aucune question n'est connue : barre vide plutôt que pleine.
  const remplissage = jeu.statut === 'pret' ? progression(reponses, question?.etape ?? null) : ETAPES.map(() => 0)
  const etapeCourante = ETAPES.find(e => e.cle === question?.etape)

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 60, background: 'var(--app-bg)',
      display: 'flex', flexDirection: 'column', overscrollBehavior: 'none',
      padding: 'calc(env(safe-area-inset-top, 0px) + 10px) 16px calc(env(safe-area-inset-bottom, 0px) + 14px)',
    }}>

      <div style={{ maxWidth: 560, width: '100%', margin: '0 auto', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        {/* En-tête : fermer, progression, annuler */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button type="button" aria-label="Quitter" onClick={surCroix} disabled={quitte} style={boutonRond}>
            <Icone d={FERMER} taille={20} />
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', gap: 4 }} aria-hidden="true">
              {ETAPES.map((e, i) => (
                <div key={e.cle} style={{ flex: e.cle === 'gouts' ? 2 : 1, height: 6, borderRadius: 3, background: 'var(--app-surface-2)', overflow: 'hidden' }}>
                  <div style={{ width: `${remplissage[i] * 100}%`, height: '100%', background: 'var(--app-grad-accent)', transition: 'width 0.3s' }} />
                </div>
              ))}
            </div>
            <div style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)', marginTop: 6, textAlign: 'center' }} aria-live="polite">
              {recapitulatif ? 'Récapitulatif'
                : etapeCourante ? `${etapeCourante.libelle} · ${reponses.length} réponse${reponses.length > 1 ? 's' : ''}` : '\u00A0'}
            </div>
          </div>
          {/* En fin de partie, annuler ramène à la dernière carte ; pas pendant un arrêt demandé. */}
          <button type="button" aria-label="Annuler la dernière réponse" onClick={annuler}
            disabled={reponses.length === 0 || !enJeu || vue !== 'jeu'}
            style={{ ...boutonRond, opacity: reponses.length === 0 || !enJeu || vue !== 'jeu' ? 0.35 : 1 }}>
            <Icone d={ANNULER} taille={20} />
          </button>
        </div>

        {jeu.alerte && (
          <div role="status" style={{
            marginTop: 10, padding: '8px 12px', borderRadius: 'var(--app-radius-sm)',
            background: 'var(--app-surface-2)', border: '1px solid var(--app-border-strong)',
            fontSize: 'var(--app-text-sm)', color: 'var(--app-text)', display: 'flex', alignItems: 'center', gap: 8,
          }}>
            <span style={{ flex: 1 }}>{jeu.alerte}</span>
            <button type="button" onClick={jeu.effacerAlerte} style={{ ...boutonTexte, minHeight: 32, padding: '0 4px' }}>OK</button>
          </div>
        )}

        {jeu.statut === 'chargement' && <Message titre="Préparation des cartes…" />}

        {jeu.statut === 'erreur' && (
          <Message titre="Le jeu n'a pas pu démarrer" texte={jeu.erreur ?? undefined}>
            <button type="button" style={boutonPrincipal} onClick={jeu.recommencer}>Réessayer</button>
            <button type="button" style={{ ...boutonTexte, minHeight: 44 }} onClick={() => router.push(RETOUR)}>{libelleRetour}</button>
          </Message>
        )}

        {jeu.statut === 'pret' && jeu.perime && (
          <Message titre="Les questions ont changé" texte="Elles ont été mises à jour depuis le début de cette partie. Tes réponses sont gardées ; la suite se joue dans une nouvelle partie.">
            <button type="button" style={boutonPrincipal} onClick={jeu.recommencer}>Nouvelle partie</button>
            <button type="button" style={{ ...boutonTexte, minHeight: 44 }} onClick={() => router.push(RETOUR)}>Plus tard</button>
          </Message>
        )}

        {jeu.statut === 'pret' && !jeu.perime && jeu.termine && (
          jeu.applique && gardes !== null ? (
            premier ? (
              // Fin du premier lancement : Iris conclut le dialogue commencé à l'accueil.
              <div style={{ margin: 'auto 0', display: 'flex', flexDirection: 'column', gap: 24, padding: '0 4px' }}>
                <Mascotte pose="accueil" grand titre="Ton profil est prêt !" apres={[
                  gardes > 0
                    ? `J\u2019ai noté ${gardes > 1 ? `${gardes} changements` : '1 changement'}. Tu pourras toujours les ajuster dans l\u2019onglet Profil, ou rejouer pour affiner.`
                    : 'Ton profil garde ses valeurs de départ. Tu pourras rejouer depuis l\u2019onglet Profil pour l\u2019affiner.',
                  'Je m\u2019en sers dès ta prochaine sortie en groupe.',
                ]} />
                <button type="button" style={boutonPrincipal} onClick={() => router.push(RETOUR)}>{libelleRetour}</button>
              </div>
            ) : (
              <Message titre={gardes > 0 ? 'Profil mis à jour' : 'C\u2019est noté'}
                texte={gardes > 0
                  ? `${gardes > 1 ? `${gardes} changements enregistrés` : '1 changement enregistré'}. Tu peux toujours les ajuster à la main dans l\u2019onglet Profil.`
                  : 'Ton profil reste tel quel. Tu pourras rejouer quand tu veux pour l\u2019affiner.'}>
                <button type="button" style={boutonPrincipal} onClick={() => router.push(RETOUR)}>{libelleRetour}</button>
              </Message>
            )
          ) : (
            <Message titre="Partie terminée" texte="Cette partie est close. Tu pourras en commencer une nouvelle depuis ton profil.">
              <button type="button" style={boutonPrincipal} onClick={() => router.push(RETOUR)}>{libelleRetour}</button>
            </Message>
          )
        )}

        {enJeu && vue === 'arret' && (
          <Message titre="Tu t'arrêtes là ?" texte={`Tes ${reponses.length} réponse${reponses.length > 1 ? 's sont enregistrées' : ' est enregistrée'}. Tu peux voir dès maintenant ce qu'elles changent, ou reprendre la partie plus tard.`}>
            <button type="button" style={boutonPrincipal} onClick={() => setVue('recap')}>Voir ce que ça change</button>
            <button type="button" style={{ ...boutonTexte, minHeight: 44 }} onClick={quitter} disabled={quitte}>Reprendre plus tard</button>
            <button type="button" style={{ ...boutonTexte, minHeight: 44 }} onClick={() => setVue('jeu')}>Continuer à jouer</button>
          </Message>
        )}

        {recapitulatif && (
          <RecapitulatifJeu
            parcoursId={jeu.parcoursId}
            origine={origine}
            avantLecture={avantLecture}
            surValide={surValide}
            surContinuer={question ? () => setVue('jeu') : undefined}
            surRetour={() => router.push(RETOUR)}
          />
        )}

        {cartes && question && (
          <>
            <h1 style={{
              fontSize: 'var(--app-text-xl)', fontWeight: 800, letterSpacing: '-0.02em', textAlign: 'center',
              color: 'var(--app-text)', margin: '14px 0 4px', overflowWrap: 'anywhere',
            }}>
              {question.intitule}
            </h1>
            <p style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)', textAlign: 'center', margin: '0 0 12px', minHeight: 16 }}>
              {jeu.repris !== null && reponses.length === jeu.repris
                ? 'On reprend là où tu en étais.'
                : question.format === 'carte'
                  ? reponses.length < 2 ? 'Glisse la carte, ou utilise les boutons.' : '\u00A0'
                  : 'Glisse vers ton choix, ou touche-le.'}
            </p>

            <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
              {question.format === 'carte'
                ? <CarteSeule key={`${question.id}-${reponses.length}`} p={question} surReponse={surReponse} actionRef={actionCarte} />
                : <PaireGlissee key={`${question.id}-${reponses.length}`} p={question} surReponse={surReponse} actionRef={actionPaire} />}
            </div>

            {question.format === 'carte' ? (
              <div style={{ marginTop: 14 }}>
                <BoutonsCarte surChoix={r => actionCarte.current?.(r)} />
              </div>
            ) : (
              <div style={{ marginTop: 14 }}>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" style={boutonPilule} onClick={() => actionPaire.current?.('les_deux')}>Les deux me vont</button>
                  <button type="button" style={boutonPilule} onClick={() => actionPaire.current?.('aucun')}>Aucun des deux</button>
                </div>
                <div style={{ textAlign: 'center', marginTop: 4 }}>
                  <button type="button" style={boutonTexte} onClick={() => actionPaire.current?.('passe')}>Passer</button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
