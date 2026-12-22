// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

// Cartes du compte, dans l'onglet Plus : adresse et déconnexion, mot de passe,
// effacement du profil.

import { useEffect, useState } from 'react'
import { Carte } from './Ecran'
import {
  MDP_LONGUEUR_MIN, ErreurMotDePasse, chargerImpact, changerMotDePasse, effacerProfil,
  lireEmail, seDeconnecter, type ImpactEffacement,
} from '../_lib/compte'

const PAGE_CONNEXION = '/app/connexion'
/** Mot à écrire pour confirmer l'effacement. */
const MOT_CONFIRMATION = 'EFFACER'

export function CarteCompte() {
  const [email, setEmail] = useState<string | null | undefined>(undefined)
  const [envoi, setEnvoi] = useState<{ nom: 'repos' } | { nom: 'encours' } | { nom: 'echec'; message: string }>({ nom: 'repos' })

  useEffect(() => {
    let actif = true
    lireEmail().then(e => { if (actif) setEmail(e) }).catch(() => { if (actif) setEmail(null) })
    return () => { actif = false }
  }, [])

  async function deconnecter() {
    setEnvoi({ nom: 'encours' })
    try {
      await seDeconnecter()
      window.location.replace(PAGE_CONNEXION)
    } catch (e) {
      setEnvoi({ nom: 'echec', message: e instanceof Error ? e.message : 'Déconnexion impossible.' })
    }
  }

  return (
    <Carte style={{ marginBottom: 'var(--app-space-3)' }}>
      <div style={titre}>Compte</div>
      <p style={{ ...texte, margin: '0 0 var(--app-space-4)', overflowWrap: 'anywhere' }}>
        {email === undefined ? '\u00a0'
          : email ? <>Connecté avec <strong style={{ color: 'var(--app-text)' }}>{email}</strong></>
          : 'Adresse introuvable : ta session a peut-être expiré.'}
      </p>
      {envoi.nom === 'echec' && <p style={{ ...erreur, marginBottom: 'var(--app-space-3)' }}>{envoi.message}</p>}
      <button type="button" onClick={deconnecter} disabled={envoi.nom === 'encours'} style={boutonSecondaire}>
        {envoi.nom === 'encours' ? 'Déconnexion…' : 'Se déconnecter'}
      </button>
      <p style={{ ...aide, marginTop: 'var(--app-space-2)' }}>
        Seulement sur ce téléphone : tes autres appareils restent connectés.
      </p>
    </Carte>
  )
}

type EtatMdp =
  | { nom: 'ferme' }
  | { nom: 'saisie' }
  | { nom: 'encours' }
  | { nom: 'echec'; message: string; parEmail: boolean }
  | { nom: 'fait' }

export function CarteMotDePasse() {
  const [etat, setEtat] = useState<EtatMdp>({ nom: 'ferme' })
  const [mdp, setMdp] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [visible, setVisible] = useState(false)

  const tropCourt = mdp.length > 0 && mdp.length < MDP_LONGUEUR_MIN
  const different = confirmation.length > 0 && confirmation !== mdp
  const valide = mdp.length >= MDP_LONGUEUR_MIN && confirmation === mdp

  function fermer() { setMdp(''); setConfirmation(''); setVisible(false); setEtat({ nom: 'ferme' }) }

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault()
    if (!valide) return
    setEtat({ nom: 'encours' })
    try {
      await changerMotDePasse(mdp)
      setMdp(''); setConfirmation(''); setVisible(false)
      setEtat({ nom: 'fait' })
    } catch (err) {
      setEtat({
        nom: 'echec',
        message: err instanceof Error ? err.message : 'Le changement a échoué.',
        parEmail: err instanceof ErreurMotDePasse && err.parEmail,
      })
    }
  }

  if (etat.nom === 'ferme' || etat.nom === 'fait') {
    return (
      <Carte style={{ marginBottom: 'var(--app-space-3)' }}>
        <div style={titre}>Mot de passe</div>
        <p style={{ ...texte, margin: '0 0 var(--app-space-4)' }}>
          {etat.nom === 'fait'
            ? 'Ton mot de passe est changé. Il sert dès ta prochaine connexion, ici comme sur le site.'
            : 'Si tu te connectes par un lien reçu par email, tu peux aussi en définir un ici.'}
        </p>
        <button type="button" onClick={() => setEtat({ nom: 'saisie' })} style={boutonSecondaire}>
          Changer de mot de passe
        </button>
      </Carte>
    )
  }

  const encours = etat.nom === 'encours'
  return (
    <Carte style={{ marginBottom: 'var(--app-space-3)' }}>
      <div style={titre}>Mot de passe</div>
      <form onSubmit={enregistrer} style={{ display: 'grid', gap: 'var(--app-space-3)' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 'var(--app-space-2)' }}>
            <label htmlFor="mdp-nouveau" style={etiquette}>Nouveau mot de passe</label>
            <button type="button" onClick={() => setVisible(v => !v)} style={lienTexte}>
              {visible ? 'Masquer' : 'Afficher'}
            </button>
          </div>
          <input
            id="mdp-nouveau" type={visible ? 'text' : 'password'} autoComplete="new-password"
            value={mdp} onChange={e => { setMdp(e.target.value); if (etat.nom === 'echec') setEtat({ nom: 'saisie' }) }}
            minLength={MDP_LONGUEUR_MIN} required disabled={encours} style={champ}
          />
          {tropCourt && <p style={{ ...aide, marginTop: 4 }}>Au moins {MDP_LONGUEUR_MIN} caractères.</p>}
        </div>
        <div>
          <label htmlFor="mdp-confirmation" style={etiquette}>Confirme-le</label>
          <input
            id="mdp-confirmation" type={visible ? 'text' : 'password'} autoComplete="new-password"
            value={confirmation} onChange={e => { setConfirmation(e.target.value); if (etat.nom === 'echec') setEtat({ nom: 'saisie' }) }}
            required disabled={encours} style={champ}
          />
          {different && <p style={{ ...aide, marginTop: 4 }}>Les deux saisies sont différentes.</p>}
        </div>
        {etat.nom === 'echec' && (
          <p style={erreur}>
            {etat.message}
            {etat.parEmail && <>{' '}<a href="/auth/forgot-password" style={{ color: 'var(--app-primary)', fontWeight: 700 }}>Mot de passe oublié</a></>}
          </p>
        )}
        <div style={{ display: 'flex', gap: 'var(--app-space-2)' }}>
          <button type="button" onClick={fermer} disabled={encours} style={{ ...boutonSecondaire, flex: '0 0 auto', width: 'auto', padding: '0 var(--app-space-4)' }}>
            Annuler
          </button>
          <button type="submit" disabled={!valide || encours} style={boutonPrincipal(valide && !encours)}>
            {encours ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </div>
      </form>
    </Carte>
  )
}

type EtatEffacement =
  | { nom: 'repos' }
  | { nom: 'chargement' }
  | { nom: 'transferts'; impact: ImpactEffacement }
  | { nom: 'confirmation'; impact: ImpactEffacement }
  | { nom: 'envoi'; impact: ImpactEffacement }
  | { nom: 'echec'; impact: ImpactEffacement | null; message: string }
  | { nom: 'fait' }

export function CarteEffacement() {
  const [etat, setEtat] = useState<EtatEffacement>({ nom: 'repos' })
  const [groupes, setGroupes] = useState<Record<string, string>>({})
  const [evenements, setEvenements] = useState<Record<string, string>>({})
  const [saisie, setSaisie] = useState('')

  async function commencer() {
    setEtat({ nom: 'chargement' })
    try {
      const impact = await chargerImpact()
      // Premier repreneur proposé par défaut, comme sur le site.
      setGroupes(Object.fromEntries(impact.groups.filter(g => g.candidates.length).map(g => [g.id, g.candidates[0].id])))
      setEvenements(Object.fromEntries(impact.events.filter(e => e.candidates.length).map(e => [e.id, e.candidates[0].id])))
      setSaisie('')
      setEtat(impact.groups.length + impact.events.length > 0 ? { nom: 'transferts', impact } : { nom: 'confirmation', impact })
    } catch (e) {
      setEtat({ nom: 'echec', impact: null, message: e instanceof Error ? e.message : 'Chargement impossible.' })
    }
  }

  async function effacer(impact: ImpactEffacement) {
    setEtat({ nom: 'envoi', impact })
    try {
      await effacerProfil(groupes, evenements)
      setEtat({ nom: 'fait' })
    } catch (e) {
      setEtat({ nom: 'echec', impact, message: e instanceof Error ? e.message : 'L\u2019effacement a échoué.' })
    }
  }

  const annuler = () => { setSaisie(''); setEtat({ nom: 'repos' }) }

  if (etat.nom === 'fait') {
    return (
      <Carte style={{ borderColor: 'var(--app-danger)' }}>
        <div style={titre}>Profil effacé</div>
        <p style={{ ...texte, margin: '0 0 var(--app-space-4)' }}>
          Ce téléphone est déconnecté. Tu peux te reconnecter avec le même email pour refaire ton profil.
        </p>
        <button type="button" onClick={() => window.location.replace(PAGE_CONNEXION)} style={boutonSecondaire}>
          Revenir à la connexion
        </button>
      </Carte>
    )
  }

  return (
    <Carte style={{ borderColor: etat.nom === 'repos' ? 'var(--app-border)' : 'var(--app-danger)' }}>
      <div style={titre}>Effacer mon profil</div>

      {(etat.nom === 'repos' || etat.nom === 'chargement' || (etat.nom === 'echec' && !etat.impact)) && (
        <>
          <p style={{ ...texte, margin: '0 0 var(--app-space-4)' }}>
            Efface ton nom, tes préférences, tes contraintes, ton adresse et tes réponses au jeu. Ton compte
            reste ouvert, avec tes groupes et ton historique d&apos;équité.
          </p>
          {etat.nom === 'echec' && <p style={{ ...erreur, marginBottom: 'var(--app-space-3)' }}>{etat.message}</p>}
          <button type="button" onClick={commencer} disabled={etat.nom === 'chargement'} style={boutonDanger(false)}>
            {etat.nom === 'chargement' ? 'Vérification…' : 'Effacer mon profil'}
          </button>
        </>
      )}

      {etat.nom === 'transferts' && (
        <div style={{ display: 'grid', gap: 'var(--app-space-3)' }}>
          <p style={{ ...texte, margin: 0 }}>
            Tu es responsable de groupes ou d&apos;événements en cours. Choisis qui les reprend.
          </p>
          {etat.impact.groups.map(g => (
            <Transfert key={g.id} id={`groupe-${g.id}`} libelle={`Groupe « ${g.name} »`} candidats={g.candidates}
              valeur={groupes[g.id]} onChange={v => setGroupes(x => ({ ...x, [g.id]: v }))}
              sansRepreneur={'Personne d\u2019autre n\u2019y est actif : tu en restes propriétaire.'} />
          ))}
          {etat.impact.events.map(ev => (
            <Transfert key={ev.id} id={`evenement-${ev.id}`} libelle={`Événement « ${ev.name} »`} candidats={ev.candidates}
              valeur={evenements[ev.id]} onChange={v => setEvenements(x => ({ ...x, [ev.id]: v }))}
              sansRepreneur={'Personne ne peut le reprendre : tu en restes l\u2019organisateur.'} />
          ))}
          <div style={{ display: 'flex', gap: 'var(--app-space-2)' }}>
            <button type="button" onClick={annuler} style={{ ...boutonSecondaire, flex: '0 0 auto', width: 'auto', padding: '0 var(--app-space-4)' }}>
              Annuler
            </button>
            <button type="button" onClick={() => setEtat({ nom: 'confirmation', impact: etat.impact })} style={boutonPrincipal(true)}>
              Continuer
            </button>
          </div>
        </div>
      )}

      {(etat.nom === 'confirmation' || etat.nom === 'envoi' || (etat.nom === 'echec' && etat.impact)) && (() => {
        const impact = 'impact' in etat && etat.impact ? etat.impact : { groups: [], events: [] }
        const pret = saisie.trim().toUpperCase() === MOT_CONFIRMATION && etat.nom !== 'envoi'
        return (
          <div style={{ display: 'grid', gap: 'var(--app-space-3)' }}>
            <div>
              <p style={{ ...texte, margin: '0 0 var(--app-space-2)' }}><strong style={{ color: 'var(--app-text)' }}>Effacé :</strong></p>
              <ul style={liste}>
                <li>ton nom affiché, ton adresse, ton moyen de transport et ton budget ;</li>
                <li>tes préférences d&apos;activités, tes poids et tes contraintes ;</li>
                <li>tes réponses au jeu de préférences.</li>
              </ul>
            </div>
            <div>
              <p style={{ ...texte, margin: '0 0 var(--app-space-2)' }}><strong style={{ color: 'var(--app-text)' }}>Gardé :</strong></p>
              <ul style={liste}>
                <li>ton compte et ton email : tu pourras te reconnecter ;</li>
                <li>tes groupes, tes réponses aux événements et tes votes ;</li>
                <li>ton historique d&apos;équité, pour rester juste envers les autres membres.</li>
              </ul>
            </div>
            <div>
              <label htmlFor="effacement-confirmation" style={etiquette}>
                Écris {MOT_CONFIRMATION} pour confirmer
              </label>
              <input
                id="effacement-confirmation" type="text" autoCapitalize="characters" autoComplete="off" spellCheck={false}
                value={saisie} onChange={e => setSaisie(e.target.value)} disabled={etat.nom === 'envoi'} style={champ}
              />
            </div>
            {etat.nom === 'echec' && <p style={erreur}>{etat.message}</p>}
            <div style={{ display: 'flex', gap: 'var(--app-space-2)' }}>
              <button type="button" onClick={annuler} disabled={etat.nom === 'envoi'} style={{ ...boutonSecondaire, flex: '0 0 auto', width: 'auto', padding: '0 var(--app-space-4)' }}>
                Annuler
              </button>
              <button type="button" onClick={() => effacer(impact)} disabled={!pret} style={boutonDanger(pret, pret)}>
                {etat.nom === 'envoi' ? 'Effacement…' : 'Effacer'}
              </button>
            </div>
          </div>
        )
      })()}
    </Carte>
  )
}

function Transfert({
  id, libelle, candidats, valeur, onChange, sansRepreneur,
}: {
  id: string
  libelle: string
  candidats: { id: string; displayName: string }[]
  valeur: string | undefined
  onChange: (v: string) => void
  sansRepreneur: string
}) {
  return (
    <div style={{ minWidth: 0 }}>
      <label htmlFor={id} style={{ ...etiquette, overflowWrap: 'anywhere' }}>{libelle}</label>
      {candidats.length > 0 ? (
        <select id={id} value={valeur ?? ''} onChange={e => onChange(e.target.value)} style={champ}>
          {candidats.map(c => <option key={c.id} value={c.id}>{c.displayName}</option>)}
        </select>
      ) : (
        <p style={{ ...aide, margin: 0 }}>{sansRepreneur}</p>
      )}
    </div>
  )
}

const titre: React.CSSProperties = {
  fontSize: 'var(--app-text-base)', fontWeight: 700, color: 'var(--app-text)', marginBottom: 'var(--app-space-2)',
}
const texte: React.CSSProperties = { fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)', lineHeight: 1.6 }
const aide: React.CSSProperties = { fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)', lineHeight: 1.5, margin: 0 }
const erreur: React.CSSProperties = {
  fontSize: 'var(--app-text-sm)', color: 'var(--app-danger)', lineHeight: 1.5, margin: 0, overflowWrap: 'anywhere',
}
const liste: React.CSSProperties = {
  // La remise à zéro de Tailwind retire les puces des listes.
  margin: 0, paddingLeft: 'var(--app-space-5)', listStyle: 'disc', fontSize: 'var(--app-text-sm)',
  color: 'var(--app-text-muted)', lineHeight: 1.6,
}
const etiquette: React.CSSProperties = {
  display: 'block', fontSize: 'var(--app-text-sm)', fontWeight: 700, color: 'var(--app-text)', marginBottom: 6,
}
const champ: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', minHeight: 48, padding: '12px 14px',
  borderRadius: 'var(--app-radius-sm)', border: '1.5px solid var(--app-border-strong)',
  background: 'var(--app-bg-elev)', color: 'var(--app-text)', outline: 'none',
  // 16 px au moins : en dessous, Safari zoome sur le champ à la saisie.
  fontSize: 16, fontFamily: 'inherit',
}
const lienTexte: React.CSSProperties = {
  background: 'none', border: 'none', padding: '4px', cursor: 'pointer', fontFamily: 'inherit',
  fontSize: 'var(--app-text-sm)', fontWeight: 600, color: 'var(--app-primary)',
}
const boutonSecondaire: React.CSSProperties = {
  width: '100%', minHeight: 48, borderRadius: 'var(--app-radius-sm)',
  border: '1.5px solid var(--app-border-strong)', background: 'transparent',
  color: 'var(--app-text)', fontSize: 'var(--app-text-sm)', fontWeight: 700,
  cursor: 'pointer', fontFamily: 'inherit',
}
function boutonPrincipal(actif: boolean): React.CSSProperties {
  return {
    flex: 1, minWidth: 0, minHeight: 48, borderRadius: 'var(--app-radius-sm)', border: 'none',
    background: actif ? 'var(--app-grad)' : 'var(--app-surface-2)',
    color: actif ? 'var(--app-on-primary)' : 'var(--app-text-dim)',
    fontSize: 'var(--app-text-sm)', fontWeight: 700, cursor: actif ? 'pointer' : 'default', fontFamily: 'inherit',
  }
}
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
