// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, closestCenter,
  useSensor, useSensors,
  type Announcements, type DragEndEvent, type DragStartEvent, type Modifier, type UniqueIdentifier,
} from '@dnd-kit/core'
import {
  SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Carte } from '../../../_components/Ecran'
import { Chevron, Etapes, Etiquette, Frise, euros, pluriel } from '../../../_components/Journee'
import { formaterDuree } from '../../../_lib/activites'
import { formaterLibelleDate } from '../../../_lib/evenement'
import { pourcent } from '../../../_lib/filtre'
import { minutesVersHeure } from '../../../_lib/scenarios'
import {
  AUCUN, chargerVote, classementDeDepart, classementParDefaut,
  formaterEcheance, memesClassements, voter,
  type Avancement, type Candidat, type DonneesVote, type SuiteDuVote,
} from '../../../_lib/vote'

type Ouvert = Extract<DonneesVote, { nom: 'ouvert' }>

type Etat =
  | { nom: 'chargement' }
  | { nom: 'erreur'; message: string }
  | { nom: 'ouvert'; donnees: Ouvert }
  | { nom: 'termine'; suite: SuiteDuVote }

/** Le nombre de votants et la clôture se rafraîchissent pendant que l'écran est ouvert. */
const RAFRAICHISSEMENT_MS = 20000

/**
 * Classement au glisser-déposer, comme sur le site, adapté au doigt : la
 * poignée saisit la carte tout de suite ; ailleurs sur la carte, un appui
 * prolongé la saisit, et un glissement rapide fait défiler la page.
 */
const APPUI_PROLONGE_MS = 220
const surPoignee = ({ event }: { event: Event }) =>
  event.target instanceof Element && event.target.closest('[data-poignee]') !== null
const verticalSeulement: Modifier = ({ transform }) => ({ ...transform, x: 0 })
const CONSIGNES = {
  draggable: 'Pour déplacer un scénario : appuyez sur Espace ou Entrée pour le saisir, déplacez-le avec les flèches haut et bas, puis appuyez de nouveau sur Espace ou Entrée pour le déposer, ou sur Échap pour annuler.',
}

/** Ce que la poignée reçoit de la liste triable : ses attributs, et de quoi se déclarer comme poignée. */
type Poignee = {
  attributes: ReturnType<typeof useSortable>['attributes']
  declarer: (element: HTMLElement | null) => void
}

export default function VoteApp() {
  const params = useParams<{ id: string }>()
  const [etat, setEtat] = useState<Etat>({ nom: 'chargement' })
  const [nom, setNom] = useState<string | null>(null)

  const charger = useCallback(async () => {
    try {
      const d = await chargerVote(params.id)
      if (d.nom === 'termine') {
        setEtat({ nom: 'termine', suite: d.suite })
      } else {
        setNom(d.evenement.name)
        setEtat({ nom: 'ouvert', donnees: d })
      }
    } catch (e) {
      setEtat({ nom: 'erreur', message: e instanceof Error && e.message ? e.message : 'Connexion impossible.' })
    }
  }, [params.id])

  // Les mises à jour d'état suivent toutes l'await.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { charger() }, [charger])

  const termine = useCallback((suite: SuiteDuVote) => setEtat({ nom: 'termine', suite }), [])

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
        {nom ?? 'Retour'}
      </Link>

      <h1 style={{
        fontSize: 'var(--app-text-xl)', fontWeight: 800, letterSpacing: '-0.02em',
        color: 'var(--app-text)', margin: '0 0 var(--app-space-2)',
      }}>
        Vote
      </h1>

      {etat.nom === 'chargement' && (
        <Carte>
          <span style={{ fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)' }}>
            Chargement des finalistes…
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
            <Link href={`/app/evenements/${params.id}`} style={lienContour}>
              Retour à l&apos;événement
            </Link>
          </div>
        </Carte>
      )}

      {etat.nom === 'termine' && <VoteTermine evenementId={params.id} suite={etat.suite} />}

      {etat.nom === 'ouvert' && (
        <Classement
          // Un nouvel ensemble de finalistes (nouveau tour) repart de zéro.
          key={etat.donnees.candidats.map(c => c.id).join()}
          donnees={etat.donnees}
          onTermine={termine}
        />
      )}
    </div>
  )
}

// ── Le vote ouvert ─────────────────────────────────────────────────────────

function Classement({ donnees, onTermine }: { donnees: Ouvert; onTermine: (s: SuiteDuVote) => void }) {
  const evenementId = donnees.evenement.id
  const { candidats, peutVoter } = donnees
  const parId = new Map(candidats.map(c => [c.id, c]))

  const [ordre, setOrdre] = useState(() => classementDeDepart(candidats, donnees.monClassement))
  const [enregistre, setEnregistre] = useState<string[] | null>(donnees.monClassement)
  const [avancement, setAvancement] = useState<Avancement>(donnees.avancement)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [deplace, setDeplace] = useState<string | null>(null)
  const [actif, setActif] = useState<string | null>(null)
  const [ouverts, setOuverts] = useState<Set<string>>(() => new Set())
  const minuterie = useRef<ReturnType<typeof setTimeout> | null>(null)
  const capteurs = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: APPUI_PROLONGE_MS, tolerance: 8 },
      bypassActivationConstraint: surPoignee,
    }),
    // Défilement immédiat : l'animation douce dépend du rafraîchissement de
    // l'écran, ralenti quand la page n'est pas au premier plan.
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates, scrollBehavior: 'auto' }),
  )

  // Rafraîchit le nombre de votants ; repère la clôture faite par un autre.
  useEffect(() => {
    let actif = true
    const tic = setInterval(async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const d = await chargerVote(evenementId)
        if (!actif) return
        if (d.nom === 'termine') onTermine(d.suite)
        else setAvancement(d.avancement)
      } catch {
        // Réseau momentanément absent : on réessaiera au prochain tour.
      }
    }, RAFRAICHISSEMENT_MS)
    return () => { actif = false; clearInterval(tic) }
  }, [evenementId, onTermine])

  useEffect(() => () => { if (minuterie.current) clearTimeout(minuterie.current) }, [])

  function saisir({ active }: DragStartEvent) {
    setActif(String(active.id))
    // Un léger retour au toucher, là où le téléphone le permet (pas sur iPhone).
    if (typeof navigator.vibrate === 'function') navigator.vibrate(12)
  }

  function deposer({ active, over }: DragEndEvent) {
    setActif(null)
    if (!over || active.id === over.id) return
    const id = String(active.id)
    setOrdre(o => arrayMove(o, o.indexOf(id), o.indexOf(String(over.id))))
    setErreur(null)
    setDeplace(id)
    if (minuterie.current) clearTimeout(minuterie.current)
    minuterie.current = setTimeout(() => setDeplace(null), 900)
  }

  function basculer(id: string) {
    setOuverts(s => {
      const suivant = new Set(s)
      if (suivant.has(id)) suivant.delete(id)
      else suivant.add(id)
      return suivant
    })
  }

  const position = (id: UniqueIdentifier) => ordre.indexOf(String(id)) + 1
  const nom = (id: UniqueIdentifier) => libelle(String(id))
  const annonces: Announcements = {
    onDragStart: ({ active }) => `${nom(active.id)} saisi, position ${position(active.id)} sur ${ordre.length}.`,
    onDragOver: ({ active, over }) => over ? `${nom(active.id)} : position ${position(over.id)} sur ${ordre.length}.` : undefined,
    onDragEnd: ({ active, over }) => over
      ? `${nom(active.id)} déposé en position ${position(over.id)} sur ${ordre.length}.`
      : `${nom(active.id)} reposé à sa place.`,
    onDragCancel: ({ active }) => `Déplacement annulé : ${nom(active.id)} reste en position ${position(active.id)}.`,
  }

  function libelle(id: string): string {
    if (id === AUCUN) return 'Aucun de ces scénarios'
    return parId.get(id)?.activities.map(a => a.name).join(' + ') ?? id
  }

  async function envoyer() {
    setEnvoi(true)
    setErreur(null)
    try {
      const suite = await voter(evenementId, ordre)
      if (suite) { onTermine(suite); return }
      setEnregistre([...ordre])
      setAvancement(a => enregistre === null ? { ...a, ontVote: Math.min(a.total, a.ontVote + 1) } : a)
    } catch (e) {
      setErreur(e instanceof Error && e.message ? e.message : 'Connexion impossible.')
    } finally {
      setEnvoi(false)
    }
  }

  const aVote = enregistre !== null
  const aJour = memesClassements(enregistre, ordre)
  const parDefaut = memesClassements(classementParDefaut(candidats), ordre)
  const positionAucun = ordre.indexOf(AUCUN)
  const restants = Math.max(0, avancement.total - avancement.ontVote)

  function carte(id: string, i: number, poignee: Poignee | null, flottant = false) {
    if (id === AUCUN) {
      return <CarteAucun rang={i + 1} poignee={poignee} flottant={flottant} enEvidence={deplace === id} />
    }
    const c = parId.get(id)
    if (!c) return null
    return (
      <CarteCandidat
        candidat={c}
        rang={i + 1}
        rejete={i > positionAucun}
        poignee={poignee}
        flottant={flottant}
        enEvidence={deplace === id}
        ouvert={ouverts.has(id)}
        onBasculer={() => basculer(id)}
      />
    )
  }

  return (
    <>
      <p style={{
        fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
        margin: '0 0 var(--app-space-5)', lineHeight: 1.6,
      }}>
        {peutVoter
          ? 'Classez les finalistes, du préféré au moins aimé, en faisant glisser les cartes : saisissez la poignée, ou maintenez le doigt sur une carte. Le scénario qui bat tous les autres en duel l\u2019emporte.'
          : 'Les participants classent ces finalistes, du préféré au moins aimé.'}
      </p>

      <div style={{ display: 'grid', gap: 'var(--app-space-3)', paddingBottom: 'var(--app-space-8)' }}>
        <CarteAvancement avancement={avancement} />

        {peutVoter ? (
          <Carte style={{
            padding: 'var(--app-space-4)',
            borderColor: aVote && aJour ? 'rgba(52, 211, 153, 0.4)' : 'var(--app-border)',
          }}>
            <p style={{ fontSize: 'var(--app-text-sm)', color: 'var(--app-text)', margin: 0, lineHeight: 1.6 }}>
              {aVote && aJour
                ? 'Votre vote est enregistré. Vous pouvez le modifier jusqu\u2019à la clôture.'
                : aVote
                ? 'Vous avez modifié votre classement : enregistrez-le pour qu\u2019il compte.'
                : parDefaut
                ? 'Classement proposé d\u2019après votre satisfaction calculée. Si vous ne votez pas, c\u2019est lui qui comptera pour vous.'
                : 'Vous n\u2019avez pas encore voté : enregistrez votre classement pour qu\u2019il compte.'}
            </p>
          </Carte>
        ) : (
          <Carte style={{ padding: 'var(--app-space-4)', background: 'var(--app-surface-2)' }}>
            <span style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)', lineHeight: 1.6 }}>
              Vous ne faites pas partie des participants de ce vote : vous pouvez
              consulter les finalistes, sans voter.
            </span>
          </Carte>
        )}

        <h2 style={titreSection}>{peutVoter ? 'Votre classement' : 'Finalistes'}</h2>

        {peutVoter ? (
          <DndContext
            sensors={capteurs}
            collisionDetection={closestCenter}
            modifiers={[verticalSeulement]}
            accessibility={{ announcements: annonces, screenReaderInstructions: CONSIGNES }}
            onDragStart={saisir}
            onDragEnd={deposer}
            onDragCancel={() => setActif(null)}
          >
            <SortableContext items={ordre} strategy={verticalListSortingStrategy}>
              <ol style={listeStyle}>
                {ordre.map((id, i) => (
                  <ElementTriable key={id} id={id}>
                    {poignee => carte(id, i, poignee)}
                  </ElementTriable>
                ))}
              </ol>
            </SortableContext>
            <DragOverlay dropAnimation={{ duration: 180, easing: 'ease-out' }}>
              {actif ? carte(actif, ordre.indexOf(actif), null, true) : null}
            </DragOverlay>
          </DndContext>
        ) : (
          // Sans vote, l'option « aucun » n'a pas de sens pour qui consulte.
          <ol style={listeStyle}>
            {ordre.filter(id => id !== AUCUN && parId.has(id)).map(id => (
              <li key={id}>
                <CarteCandidat
                  candidat={parId.get(id)!}
                  rang={null}
                  rejete={false}
                  poignee={null}
                  enEvidence={false}
                  ouvert={ouverts.has(id)}
                  onBasculer={() => basculer(id)}
                />
              </li>
            ))}
          </ol>
        )}

        {peutVoter && (
          <>
            <button
              type="button"
              onClick={envoyer}
              disabled={envoi || (aVote && aJour)}
              style={boutonPlein(!envoi && !(aVote && aJour))}
            >
              {envoi ? 'Enregistrement…'
                : aVote && aJour ? 'Vote enregistré'
                : aVote ? 'Mettre à jour mon vote'
                : 'Valider mon vote'}
            </button>
            {aVote && !aJour && !envoi && (
              <button
                type="button"
                onClick={() => { setOrdre([...enregistre]); setErreur(null) }}
                style={boutonContour}
              >
                Revenir à mon vote enregistré
              </button>
            )}
          </>
        )}

        {erreur && (
          <p style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-danger)', margin: 0, lineHeight: 1.5 }}>
            {erreur}
          </p>
        )}

        {peutVoter && aVote && aJour && restants > 0 && (
          <p style={{
            fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
            margin: 0, lineHeight: 1.6, textAlign: 'center',
          }}>
            {`Le résultat tombera dès que ${restants === 1 ? 'le dernier participant aura voté' : `les ${restants} participants restants auront voté`}, ou à la clôture.`}
          </p>
        )}

        <Explication />
      </div>
    </>
  )
}

function CarteAvancement({ avancement }: { avancement: Avancement }) {
  const { ontVote, total, echeance } = avancement
  const part = total > 0 ? Math.min(1, ontVote / total) : 0
  return (
    <Carte style={{ padding: 'var(--app-space-4)' }}>
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
        gap: 'var(--app-space-3)', marginBottom: 'var(--app-space-2)',
      }}>
        <span style={{ fontSize: 'var(--app-text-sm)', fontWeight: 700, color: 'var(--app-text)' }}>
          {ontVote === 0 ? 'Personne n\u2019a encore voté'
            : ontVote >= total ? 'Tout le monde a voté'
            : `${ontVote} ${ontVote > 1 ? 'participants ont voté' : 'participant a voté'}`}
        </span>
        <span style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)', flexShrink: 0 }}>
          {`${ontVote} / ${total}`}
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={ontVote}
        aria-label="Participants ayant voté"
        style={{ height: 6, borderRadius: 3, background: 'var(--app-surface-2)', overflow: 'hidden' }}
      >
        <div style={{
          height: '100%', width: `${part * 100}%`, borderRadius: 3,
          background: 'var(--app-grad)', transition: 'width 0.3s',
        }} />
      </div>
      {echeance && formaterEcheance(echeance) && (
        <p style={{
          fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
          margin: 'var(--app-space-3) 0 0', lineHeight: 1.6,
        }}>
          {`Clôture dès que tout le monde a voté, au plus tard ${formaterEcheance(echeance)}.`}
        </p>
      )}
    </Carte>
  )
}

/** Élément de la liste triable : toute la carte se saisit, la poignée sert aussi au clavier. */
function ElementTriable({ id, children }: { id: string; children: (poignee: Poignee) => React.ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id, attributes: { roleDescription: 'scénario déplaçable' } })
  return (
    <li
      ref={setNodeRef}
      {...listeners}
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
        // L'emplacement d'origine s'estompe : la carte saisie flotte au-dessus.
        opacity: isDragging ? 0.35 : 1,
        // Glissement rapide : la page défile. Appui prolongé : la carte est saisie.
        touchAction: 'manipulation',
        userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none',
      }}
    >
      {children({ attributes, declarer: setActivatorNodeRef })}
    </li>
  )
}

function CarteCandidat({
  candidat: c, rang, rejete, poignee, flottant = false, enEvidence, ouvert, onBasculer,
}: {
  candidat: Candidat
  rang: number | null
  rejete: boolean
  poignee: Poignee | null
  /** Copie qui suit le doigt pendant le déplacement. */
  flottant?: boolean
  enEvidence: boolean
  ouvert: boolean
  onBasculer: () => void
}) {
  const noms = c.activities.map(a => a.name).join(' + ')

  return (
    <Carte style={{
      padding: 0, overflow: 'hidden',
      // Toujours une valeur : retirer borderColor à côté de border fait râler React.
      borderColor: enEvidence || flottant ? 'var(--app-primary)' : rang === 1 ? 'var(--app-border-strong)' : 'var(--app-border)',
      transition: 'border-color 0.3s',
      ...(flottant ? styleFlottant : {}),
    }}>
      <div style={{ display: 'flex', alignItems: 'stretch' }}>
        <div style={{ flex: 1, minWidth: 0, padding: 'var(--app-space-4)', opacity: rejete ? 0.6 : 1 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--app-space-3)' }}>
            {rang !== null && <Rang rang={rang} premier={rang === 1 && !rejete} />}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{
                fontSize: 'var(--app-text-base)', fontWeight: 700, color: 'var(--app-text)',
                lineHeight: 1.35, overflowWrap: 'anywhere',
              }}>
                {noms}
              </div>
              <div style={{
                fontSize: 'var(--app-text-xs)', color: 'var(--app-text-muted)',
                marginTop: 4, overflowWrap: 'anywhere',
              }}>
                {[
                  c.date ? formaterLibelleDate(c.date) : c.dayLabel,
                  `${minutesVersHeure(c.windowStart)} – ${minutesVersHeure(c.windowEnd)}`,
                  euros(c.totalCost) + ' / pers.',
                ].join(' · ')}
              </div>
            </div>
          </div>

          <div style={{
            display: 'flex', flexWrap: 'wrap', gap: 'var(--app-space-2)',
            marginTop: 'var(--app-space-3)',
          }}>
            {c.monScore !== null && <Etiquette>{`Vous ${pourcent(c.monScore)}`}</Etiquette>}
            <Etiquette>{`Groupe ${pourcent(c.groupScore)}`}</Etiquette>
            {rejete && <Etiquette ton="attention">Ne me convient pas</Etiquette>}
          </div>
        </div>

        {(poignee || flottant) && <ZonePoignee attributs={poignee?.attributes} declarer={poignee?.declarer} nom={noms} />}
      </div>

      <button
        type="button"
        onClick={onBasculer}
        aria-expanded={ouvert}
        style={{
          width: '100%', minHeight: 44, display: 'flex', alignItems: 'center',
          justifyContent: 'space-between', gap: 'var(--app-space-2)',
          padding: '0 var(--app-space-4)',
          background: 'transparent', border: 'none', borderTop: '1px solid var(--app-border)',
          cursor: 'pointer', color: 'var(--app-text-muted)', fontSize: 'var(--app-text-xs)',
          fontWeight: 600, WebkitTapHighlightColor: 'transparent',
        }}
      >
        <span>{`Déroulé de la journée · ${formaterDuree(c.totalTimeMinutes)}`}</span>
        <Chevron ouvert={ouvert} />
      </button>

      {ouvert && (
        <div style={{ padding: '0 var(--app-space-4) var(--app-space-4)' }}>
          <Frise scenario={c} />
          <Etapes scenario={c} />
          <p style={{
            fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
            margin: 'var(--app-space-3) 0 0', lineHeight: 1.6,
          }}>
            {`${pluriel(c.participantCount, 'participant', 'participants')} disponibles ce jour-là. Le détail de votre satisfaction est sur l\u2019écran du filtre d\u2019équité.`}
          </p>
        </div>
      )}
    </Carte>
  )
}

function CarteAucun({
  rang, poignee, flottant = false, enEvidence,
}: {
  rang: number
  poignee: Poignee | null
  flottant?: boolean
  enEvidence: boolean
}) {
  return (
    <Carte style={{
      padding: 0, overflow: 'hidden',
      background: flottant ? 'var(--app-bg-elev)' : 'transparent',
      border: `1.5px dashed ${enEvidence || flottant ? 'var(--app-primary)' : 'var(--app-border-strong)'}`,
      transition: 'border-color 0.3s',
      ...(flottant ? styleFlottant : {}),
    }}>
      <div style={{ display: 'flex', alignItems: 'stretch' }}>
        <div style={{ flex: 1, minWidth: 0, padding: 'var(--app-space-4)' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--app-space-3)' }}>
            <Rang rang={rang} premier={false} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 'var(--app-text-base)', fontWeight: 700, color: 'var(--app-text)', lineHeight: 1.35 }}>
                Aucun de ces scénarios
              </div>
              <div style={{
                fontSize: 'var(--app-text-xs)', color: 'var(--app-text-muted)',
                marginTop: 4, lineHeight: 1.5,
              }}>
                Ce que vous placez en dessous ne vous convient pas. Si cette option
                l&apos;emporte, l&apos;événement revient aux activités.
              </div>
            </div>
          </div>
        </div>
        {(poignee || flottant) && <ZonePoignee attributs={poignee?.attributes} declarer={poignee?.declarer} nom="Aucun de ces scénarios" />}
      </div>
    </Carte>
  )
}

/**
 * Poignée : saisit la carte dès le contact, et au clavier (Espace ou Entrée).
 * Sans poignée (copie flottante), simple rappel visuel.
 */
function ZonePoignee({
  attributs, declarer, nom,
}: {
  attributs?: Poignee['attributes']
  declarer?: Poignee['declarer']
  nom: string
}) {
  const style: React.CSSProperties = {
    flexShrink: 0, width: 48, display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: 'transparent', border: 'none', borderLeft: '1px solid var(--app-border)',
    color: 'var(--app-text-muted)', padding: 0,
  }
  const points = (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {[6, 12, 18].flatMap(y => [9, 15].map(x => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.7" />))}
    </svg>
  )
  if (!attributs || !declarer) return <div style={{ ...style, cursor: 'grabbing' }}>{points}</div>
  return (
    <button
      type="button"
      ref={declarer}
      {...attributs}
      data-poignee=""
      aria-label={`Déplacer : ${nom}`}
      style={{ ...style, cursor: 'grab', touchAction: 'none', WebkitTapHighlightColor: 'transparent' }}
    >
      {points}
    </button>
  )
}

const styleFlottant: React.CSSProperties = {
  boxShadow: '0 14px 36px rgba(0, 0, 0, 0.5)',
  cursor: 'grabbing',
}

const listeStyle: React.CSSProperties = {
  listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 'var(--app-space-2)',
}

function Rang({ rang, premier }: { rang: number; premier: boolean }) {
  return (
    <span style={{
      width: 28, height: 28, flexShrink: 0, borderRadius: 'var(--app-radius-sm)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: premier ? 'var(--app-grad)' : 'var(--app-surface-2)',
      color: premier ? 'var(--app-on-primary)' : 'var(--app-text-muted)',
      fontSize: 'var(--app-text-sm)', fontWeight: 800,
    }}>
      {rang}
    </span>
  )
}

function Explication() {
  const [ouvert, setOuvert] = useState(false)
  return (
    <Carte style={{ padding: 0, overflow: 'hidden' }}>
      <button
        type="button"
        onClick={() => setOuvert(o => !o)}
        aria-expanded={ouvert}
        style={{
          width: '100%', minHeight: 48, display: 'flex', alignItems: 'center',
          justifyContent: 'space-between', gap: 'var(--app-space-2)',
          padding: '0 var(--app-space-4)', background: 'transparent', border: 'none',
          cursor: 'pointer', color: 'var(--app-text)', fontSize: 'var(--app-text-sm)',
          fontWeight: 600, textAlign: 'left', WebkitTapHighlightColor: 'transparent',
        }}
      >
        <span>Comment le gagnant est désigné</span>
        <Chevron ouvert={ouvert} />
      </button>
      {ouvert && (
        <div style={{
          padding: '0 var(--app-space-4) var(--app-space-4)', display: 'grid',
          gap: 'var(--app-space-2)', fontSize: 'var(--app-text-xs)',
          color: 'var(--app-text-muted)', lineHeight: 1.6,
        }}>
          <p style={{ margin: 0 }}>
            Les scénarios sont comparés deux à deux : l&apos;un gagne le duel quand
            plus de participants le classent devant l&apos;autre. Celui qui gagne
            tous ses duels l&apos;emporte (méthode de Condorcet).
          </p>
          <p style={{ margin: 0 }}>
            Si aucun ne les gagne tous, chaque place rapporte des points : le dernier
            n&apos;en rapporte aucun, chaque place au-dessus un de plus. Le plus haut
            total l&apos;emporte.
          </p>
          <p style={{ margin: 0 }}>
            Le vote se termine quand tout le monde a voté, ou à la clôture. Qui
            n&apos;a pas voté compte avec le classement de sa satisfaction calculée,
            « aucun » en dernier. Les finalistes ont été arrêtés à l&apos;ouverture du
            vote : ils ne changent plus.
          </p>
        </div>
      )}
    </Carte>
  )
}

// ── Après le vote ──────────────────────────────────────────────────────────

function VoteTermine({ evenementId, suite }: { evenementId: string; suite: SuiteDuVote }) {
  return (
    <Carte style={{ padding: 'var(--app-space-4)' }}>
      <p style={{
        fontSize: 'var(--app-text-sm)', color: 'var(--app-text)',
        margin: '0 0 var(--app-space-4)', lineHeight: 1.6,
      }}>
        {suite === 'activites'
          ? 'Le vote est terminé : le groupe a choisi « aucun de ces scénarios ». L\u2019événement revient aux activités pour proposer d\u2019autres idées.'
          : 'Le vote est terminé : un scénario a été retenu. Le détail des résultats se consulte sur le site pour l\u2019instant.'}
      </p>
      <div style={{ display: 'grid', gap: 'var(--app-space-2)' }}>
        {suite === 'activites' ? (
          <Link href={`/app/evenements/${evenementId}/activites`} style={lienPlein}>
            Proposer des activités
          </Link>
        ) : (
          <a href={`/event/${evenementId}/results`} style={lienPlein}>
            Voir les résultats sur le site
          </a>
        )}
        <Link href={`/app/evenements/${evenementId}`} style={lienContour}>
          Retour à l&apos;événement
        </Link>
      </div>
    </Carte>
  )
}

// ── Styles ─────────────────────────────────────────────────────────────────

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

const lienPlein: React.CSSProperties = {
  ...boutonPlein(true),
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  textDecoration: 'none',
}
