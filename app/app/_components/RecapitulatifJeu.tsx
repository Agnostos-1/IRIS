// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import type { Ligne } from '@/lib/question-engine/recapitulatif'
import type { EtatParcours, OrigineParcours } from '@/lib/question-engine/stockage'
import Mascotte from './Mascotte'
import {
  libelleAmbiance, libelleCritere, libelleType, motifNote, phrasesPoids, useRecapitulatif,
} from '../_lib/recapitulatif'

/**
 * Récapitulatif « avant → après » de fin de partie (ou d'arrêt en cours de
 * route). Chaque changement proposé est une ligne à cocher ; rien n'est écrit
 * avant le bouton d'enregistrement. Les poids forment une seule ligne : ils se
 * répartissent 100 %, on ne peut pas en garder un seul.
 */

const texteDim = { fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)', lineHeight: 1.5 } as const

function Case({ cochee }: { cochee: boolean }) {
  return (
    <span aria-hidden="true" style={{
      flexShrink: 0, width: 24, height: 24, borderRadius: 7, marginTop: 1,
      border: cochee ? 'none' : '2px solid var(--app-border-strong)',
      background: cochee ? 'var(--app-grad)' : 'transparent',
      display: 'grid', placeItems: 'center', color: 'var(--app-on-primary)',
    }}>
      {cochee && (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      )}
    </span>
  )
}

/** Barre de 0 à 100 : remplissage jusqu'à la nouvelle valeur, repère à l'ancienne s'il y en a une. */
function Barre({ avant, apres }: { avant: number | null; apres: number }) {
  return (
    <div aria-hidden="true" style={{ position: 'relative', height: 6, borderRadius: 3, background: 'var(--app-surface-2)', marginTop: 8 }}>
      <div style={{ position: 'absolute', inset: 0, width: `${apres}%`, borderRadius: 3, background: 'var(--app-grad-accent)' }} />
      {avant !== null && (
        <div style={{ position: 'absolute', top: -3, left: `calc(${avant}% - 1px)`, width: 2, height: 12, borderRadius: 1, background: 'var(--app-text-muted)' }} />
      )}
    </div>
  )
}

/** « avant → après » ; la seule nouvelle valeur s'il n'y avait rien avant ou si rien ne change. */
function Valeurs({ avant, apres }: { avant: string | null; apres: string }) {
  const change = avant !== null && avant !== apres
  return (
    <span style={{ flexShrink: 0, fontSize: 'var(--app-text-sm)', whiteSpace: 'nowrap' }}>
      {change && (
        <>
          <span style={{ color: 'var(--app-text-dim)', textDecoration: 'line-through' }}>{avant}</span>
          <span style={{ color: 'var(--app-text-dim)', margin: '0 5px' }}>&rarr;</span>
        </>
      )}
      <strong style={{ color: change || avant === null ? 'var(--app-primary)' : 'var(--app-text-muted)' }}>{apres}</strong>
    </span>
  )
}

function LigneCochable({ ligne, cochee, surBascule, retour }: { ligne: Ligne; cochee: boolean; surBascule: () => void; retour: boolean }) {
  let titre: string, avant: string | null, apres: string, detail: React.ReactNode
  if (ligne.genre === 'note') {
    titre = libelleType(ligne.type)
    // Un type jamais noté n'a pas d'ancienne valeur à montrer (le moteur le lit à 50 %) ;
    // un sous-type sans note propre montre celle de son parent, que le moteur utilisait.
    const ancienne = ligne.avant ?? ligne.herite ?? null
    avant = ancienne === null ? null : `${ancienne} %`; apres = `${ligne.apres} %`
    detail = (
      <>
        {ligne.parent && (
          <div style={texteDim}>
            {ligne.avant === null && ligne.herite !== undefined
              ? `Sous-type de ${ligne.parent}, dont il suivait la note jusqu\u2019ici`
              : `Sous-type de ${ligne.parent}`}
          </div>
        )}
        <div style={texteDim}>{motifNote(ligne, retour)}</div>
        <Barre avant={ancienne} apres={ligne.apres} />
      </>
    )
  } else if (ligne.genre === 'ambiance') {
    titre = 'Ambiance préférée'
    avant = ligne.avant === null ? null : libelleAmbiance(ligne.avant); apres = libelleAmbiance(ligne.apres)
    detail = <div style={texteDim}>D&apos;après tes choix entre ambiances calmes et animées</div>
  } else {
    titre = 'Importance des critères'
    avant = ''; apres = ''
    detail = (
      <>
        <div style={{ display: 'grid', gap: 6, margin: '8px 0 6px' }}>
          {(Object.keys(ligne.apres) as (keyof typeof ligne.apres)[]).map(c => (
            <div key={c} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 'var(--app-text-sm)' }}>
              <span style={{ color: 'var(--app-text)', minWidth: 0, overflowWrap: 'anywhere' }}>{libelleCritere(c)}</span>
              <Valeurs avant={`${ligne.avant[c]} %`} apres={`${ligne.apres[c]} %`} />
            </div>
          ))}
        </div>
        {phrasesPoids(ligne).map(p => <div key={p} style={texteDim}>{p}</div>)}
        <div style={{ ...texteDim, marginTop: 4, fontStyle: 'italic' }}>
          Estimation moins précise que tes goûts : garde-la seulement si elle te ressemble.
        </div>
      </>
    )
  }
  return (
    <button type="button" role="checkbox" aria-checked={cochee} onClick={surBascule} style={{
      display: 'flex', gap: 12, alignItems: 'flex-start', width: '100%', textAlign: 'left',
      padding: '12px 14px', minHeight: 56, cursor: 'pointer', font: 'inherit',
      background: 'var(--app-surface)', color: 'var(--app-text)',
      border: `1px solid ${cochee ? 'var(--app-border-strong)' : 'var(--app-border)'}`,
      borderRadius: 'var(--app-radius)', opacity: cochee ? 1 : 0.72, transition: 'opacity 0.15s',
    }}>
      <Case cochee={cochee} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
          <span style={{ fontSize: 'var(--app-text-base)', fontWeight: 700, minWidth: 0, overflowWrap: 'anywhere' }}>{titre}</span>
          {ligne.genre !== 'poids' && <Valeurs avant={avant} apres={apres} />}
        </span>
        {detail}
      </span>
    </button>
  )
}

function Titre({ children }: { children: React.ReactNode }) {
  return (
    <h2 style={{
      fontSize: 'var(--app-text-xs)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em',
      color: 'var(--app-text-dim)', margin: '18px 0 8px',
    }}>{children}</h2>
  )
}

const boutonPrincipal: React.CSSProperties = {
  width: '100%', minHeight: 52, borderRadius: 'var(--app-radius)', background: 'var(--app-grad)', border: 'none',
  color: 'var(--app-on-primary)', fontSize: 'var(--app-text-base)', fontWeight: 700, cursor: 'pointer',
}
const boutonTexte: React.CSSProperties = {
  background: 'none', border: 'none', color: 'var(--app-primary)', fontSize: 'var(--app-text-sm)',
  fontWeight: 600, cursor: 'pointer', minHeight: 44, padding: '0 8px',
}

export default function RecapitulatifJeu({ parcoursId, origine, avantLecture, surValide, surContinuer, surRetour }: {
  parcoursId: string | null
  origine: OrigineParcours
  avantLecture: () => Promise<void>
  /** Récapitulatif validé : état de la partie (close) et nombre de changements gardés. */
  surValide: (e: EtatParcours, gardes: number) => void
  /** Partie interrompue : revenir aux cartes. Absent en fin de partie. */
  surContinuer?: () => void
  surRetour: () => void
}) {
  const recap = useRecapitulatif(parcoursId, avantLecture, surValide)
  const { donnees, coches } = recap

  if (recap.statut === 'chargement') {
    return <p style={{ margin: 'auto', color: 'var(--app-text-muted)', fontSize: 'var(--app-text-base)' }}>Calcul de ton profil…</p>
  }
  if (recap.statut === 'erreur' || !donnees) {
    return (
      <div style={{ margin: 'auto 0', textAlign: 'center' }}>
        <p style={{ color: 'var(--app-text-muted)', fontSize: 'var(--app-text-base)', lineHeight: 1.55 }}>{recap.message}</p>
        <button type="button" style={boutonPrincipal} onClick={recap.recharger}>Réessayer</button>
      </div>
    )
  }

  if (donnees.applique) {
    return (
      <div style={{ margin: 'auto 0', textAlign: 'center' }}>
        <h1 style={{ fontSize: 'var(--app-text-xl)', fontWeight: 800, margin: '0 0 10px' }}>Déjà enregistré</h1>
        <p style={{ color: 'var(--app-text-muted)', fontSize: 'var(--app-text-base)', lineHeight: 1.55, margin: '0 0 24px' }}>
          Ce récapitulatif a déjà été validé ; ton profil en tient compte.
        </p>
        <button type="button" style={boutonPrincipal} onClick={surRetour}>Continuer</button>
      </div>
    )
  }

  const { lignes, confirmes, poidsEcartes, reponses } = donnees.recapitulatif
  const notes = lignes.filter(l => l.genre === 'note')
  const autres = lignes.filter(l => l.genre !== 'note')
  const nb = lignes.filter(l => coches.has(l.cle)).length
  const envoi = recap.statut === 'envoi'
  const premier = origine === 'premier_lancement'
  const retour = origine === 'retour'

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', margin: '0 -4px', padding: '0 4px 12px' }}>
        {premier ? (
          // Premier lancement : Iris présente ce qu'elle a compris (suite du dialogue de l'accueil).
          <div style={{ marginTop: 14 }}>
            <Mascotte pose="tablette" titre={'Voilà ce que j\u2019ai compris de tes goûts.'} apres={[
              lignes.length
                ? `D\u2019après tes ${reponses} réponses. Décoche ce que tu ne veux pas garder : je ne change rien sans ton accord.`
                : `Tes ${reponses} réponses confirment ton profil : il n\u2019y a rien à changer.`,
            ]} />
          </div>
        ) : (
          <>
            <h1 style={{ fontSize: 'var(--app-text-xl)', fontWeight: 800, letterSpacing: '-0.02em', margin: '14px 0 6px', color: 'var(--app-text)' }}>
              {retour ? 'Ce que ton avis change' : 'Ce que tes réponses changent'}
            </h1>
            <p style={{ fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)', lineHeight: 1.55, margin: 0 }}>
              {retour
                ? lignes.length
                  ? 'D\u2019après ton avis sur la sortie. Décoche ce que tu ne veux pas garder : rien n\u2019est modifié sans ton accord.'
                  : confirmes.length ? 'Ton avis confirme ton profil : il n\u2019y a rien à changer.' : 'Rien à changer dans ton profil.'
                : lignes.length
                  ? `D'après tes ${reponses} réponses. Décoche ce que tu ne veux pas garder : rien n'est modifié sans ton accord.`
                  : `Tes ${reponses} réponses confirment ton profil : il n'y a rien à changer.`}
            </p>
          </>
        )}

        {recap.message && (
          <div role="status" style={{
            marginTop: 12, padding: '8px 12px', borderRadius: 'var(--app-radius-sm)', background: 'var(--app-surface-2)',
            border: '1px solid var(--app-border-strong)', fontSize: 'var(--app-text-sm)', color: 'var(--app-text)',
          }}>{recap.message}</div>
        )}

        {lignes.length > 1 && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}>
            <button type="button" style={boutonTexte} onClick={() => recap.toutBasculer(nb < lignes.length)}>
              {nb < lignes.length ? 'Tout cocher' : 'Tout décocher'}
            </button>
          </div>
        )}

        {notes.length > 0 && (
          <>
            <Titre>Tes goûts</Titre>
            <div style={{ display: 'grid', gap: 8 }}>
              {notes.map(l => <LigneCochable key={l.cle} ligne={l} cochee={coches.has(l.cle)} surBascule={() => recap.basculer(l.cle)} retour={retour} />)}
            </div>
          </>
        )}

        {autres.length > 0 && (
          <>
            <Titre>Tes réglages</Titre>
            <div style={{ display: 'grid', gap: 8 }}>
              {autres.map(l => <LigneCochable key={l.cle} ligne={l} cochee={coches.has(l.cle)} surBascule={() => recap.basculer(l.cle)} retour={retour} />)}
            </div>
          </>
        )}

        {(confirmes.length > 0 || poidsEcartes) && (
          <div style={{ ...texteDim, marginTop: 16, display: 'grid', gap: 6 }}>
            {confirmes.length > 0 && (
              <div>
                {confirmes.length === 1 ? 'Goût confirmé, sans changement : ' : `${confirmes.length} goûts confirmés, sans changement : `}
                {confirmes.map(t => donnees.recapitulatif.parents?.[t]
                  ? `${libelleType(t)} (sous-type de ${donnees.recapitulatif.parents[t]})`
                  : libelleType(t)).join(', ')}.
              </div>
            )}
            {poidsEcartes && <div>L&apos;importance des critères bouge trop peu pour être fiable : on la laisse telle quelle.</div>}
          </div>
        )}
      </div>

      <div style={{ paddingTop: 10, borderTop: '1px solid var(--app-border)', display: 'grid', gap: 4 }}>
        <button type="button" style={{ ...boutonPrincipal, opacity: envoi ? 0.6 : 1 }} disabled={envoi} onClick={recap.valider}>
          {envoi ? 'Enregistrement…'
            : nb > 0 ? `Enregistrer ${nb > 1 ? `ces ${nb} changements` : 'ce changement'}`
            : lignes.length ? 'Terminer sans rien changer' : 'Terminer'}
        </button>
        {surContinuer && (
          <button type="button" style={boutonTexte} onClick={surContinuer} disabled={envoi}>Continuer à jouer</button>
        )}
      </div>
    </div>
  )
}
