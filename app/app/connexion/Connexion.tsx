// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/browser'
import { avecNext } from '@/lib/redirection'
import Mascotte from '../_components/Mascotte'
import { Carte } from '../_components/Ecran'

/**
 * Formulaire de connexion de l'appli (voir page.tsx).
 *
 * Mêmes appels à Supabase que la page du site, présentés autrement : le mot
 * de passe d'abord, qui connecte sans quitter l'appli, et le lien par email en
 * second choix, puisqu'il s'ouvre dans le navigateur. Création de compte au
 * même endroit ; le mot de passe oublié passe encore par la page du site.
 */

type Mode = 'connexion' | 'inscription' | 'lien'
/**
 * a_confirmer : un email de confirmation vient de partir (inscription, renvoi).
 * non_confirme : connexion refusée, compte pas encore confirmé ; Supabase
 * n'envoie alors rien, d'où le bouton pour renvoyer l'email.
 */
type Statut = 'saisie' | 'envoi' | 'lien_envoye' | 'a_confirmer' | 'non_confirme' | 'renvoi'

const MESSAGE_RESEAU = 'Connexion au serveur impossible. Vérifie ton réseau, puis réessaie.'

/** Messages de Supabase (en anglais) traduits pour les cas courants. */
function messageErreur(message: string, status?: number): string {
  if (message === 'Invalid login credentials') return 'Email ou mot de passe incorrect.'
  if (message === 'User already registered') return 'Un compte existe déjà avec cet email : connecte-toi.'
  if (/password should be at least/i.test(message)) return 'Le mot de passe doit faire au moins 6 caractères.'
  if (status === 429 || /rate limit|security purposes/i.test(message)) {
    return 'Trop de demandes d\u2019un coup : attends quelques minutes avant de réessayer.'
  }
  return `La demande a échoué (${message}).`
}

const champ: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', minHeight: 48, padding: '12px 14px',
  borderRadius: 'var(--app-radius-sm)', border: '1.5px solid var(--app-border-strong)',
  background: 'var(--app-bg-elev)', color: 'var(--app-text)', outline: 'none',
  // 16 px au moins : en dessous, Safari zoome sur le champ à la saisie.
  fontSize: 16, fontFamily: 'inherit',
}
const etiquette: React.CSSProperties = {
  display: 'block', fontSize: 'var(--app-text-sm)', fontWeight: 700, color: 'var(--app-text)', marginBottom: 6,
}
const texte: React.CSSProperties = { fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)', lineHeight: 1.6, margin: 0 }
const lienTexte: React.CSSProperties = {
  background: 'none', border: 'none', padding: '10px 4px', cursor: 'pointer', fontFamily: 'inherit',
  fontSize: 'var(--app-text-sm)', fontWeight: 600, color: 'var(--app-primary)', textDecoration: 'none',
}

const alerte: React.CSSProperties = {
  margin: 0, padding: '10px 12px', borderRadius: 'var(--app-radius-sm)',
  border: '1px solid var(--app-danger)', color: 'var(--app-text)',
  fontSize: 'var(--app-text-sm)', lineHeight: 1.5,
}

function boutonPrincipal(actif: boolean): React.CSSProperties {
  return {
    display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', minHeight: 52,
    borderRadius: 'var(--app-radius)', border: 'none', fontFamily: 'inherit',
    background: actif ? 'var(--app-grad)' : 'var(--app-surface-2)',
    color: actif ? 'var(--app-on-primary)' : 'var(--app-text-dim)',
    fontSize: 'var(--app-text-base)', fontWeight: 700, cursor: actif ? 'pointer' : 'default',
    boxShadow: actif ? 'var(--app-shadow-sm)' : 'none',
  }
}

export default function Connexion({ next, lienEchoue }: { next: string; lienEchoue: boolean }) {
  const [mode, setMode] = useState<Mode>('connexion')
  const [statut, setStatut] = useState<Statut>('saisie')
  const [email, setEmail] = useState('')
  const [voirMotDePasse, setVoirMotDePasse] = useState(false)
  const [erreur, setErreur] = useState<string | null>(
    lienEchoue
      ? 'Ce lien n\u2019a pas pu te connecter ici : il a peut-être expiré ou déjà servi. Si tu venais de créer ton compte, il est sans doute confirmé : connecte-toi avec ton mot de passe.'
      : null,
  )
  // Validité lue dans le formulaire : un gestionnaire de mots de passe peut
  // remplir les champs sans prévenir React.
  const [formulaireValide, setFormulaireValide] = useState(false)
  const formulaire = useRef<HTMLFormElement>(null)
  // Change d'écran, puis relit la validité du formulaire une fois les champs
  // du nouveau mode affichés : l'email déjà saisi peut suffire.
  const afficher = (changement: () => void) => {
    flushSync(changement)
    setFormulaireValide(formulaire.current?.checkValidity() ?? false)
  }

  const invitation = next.startsWith('/app/rejoindre/') ? 'evenement'
    : next.startsWith('/app/groupes/rejoindre/') ? 'groupe'
    : null
  const envoi = statut === 'envoi'

  const changerMode = (m: Mode) => {
    afficher(() => { setMode(m); setStatut('saisie'); setErreur(null); setVoirMotDePasse(false) })
  }

  // Adresse de retour des emails : la destination y voyage, pour retrouver
  // l'invitation ou la page demandée une fois le lien ouvert.
  const retourEmail = () => `${window.location.origin}${avecNext('/auth/callback', next)}`

  async function soumettre(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const mail = String(form.get('email') ?? email).trim().toLowerCase()
    const motDePasse = String(form.get('password') ?? '')
    if (!mail || (mode !== 'lien' && !motDePasse)) return
    setEmail(mail)
    setStatut('envoi')
    setErreur(null)

    try {
      const supabase = createClient()

      if (mode === 'lien') {
        const { error } = await supabase.auth.signInWithOtp({
          email: mail,
          options: { emailRedirectTo: retourEmail(), shouldCreateUser: true },
        })
        if (error) { setStatut('saisie'); setErreur(messageErreur(error.message, error.status)) }
        else setStatut('lien_envoye')
        return
      }

      if (mode === 'inscription') {
        const { data, error } = await supabase.auth.signUp({
          email: mail, password: motDePasse,
          options: { emailRedirectTo: retourEmail() },
        })
        if (error) { setStatut('saisie'); setErreur(messageErreur(error.message, error.status)); return }
        // Adresse déjà inscrite : Supabase ne renvoie pas d'erreur, mais un
        // compte sans identité, et n'envoie aucun email.
        if (data.user && data.user.identities?.length === 0) {
          afficher(() => {
            setMode('connexion'); setStatut('saisie')
            setErreur('Tu as déjà un compte avec cet email : connecte-toi.')
          })
          return
        }
        setStatut('a_confirmer')
        return
      }

      const { error } = await supabase.auth.signInWithPassword({ email: mail, password: motDePasse })
      if (error) {
        if (error.message === 'Email not confirmed') { setStatut('non_confirme'); return }
        setStatut('saisie'); setErreur(messageErreur(error.message, error.status))
        return
      }
      // Navigation complète : les pages serveur relisent la session neuve, et
      // le retour arrière ne ramène pas au formulaire.
      window.location.replace(next)
    } catch {
      setStatut('saisie')
      setErreur(MESSAGE_RESEAU)
    }
  }

  async function renvoyerConfirmation() {
    setStatut('renvoi')
    setErreur(null)
    try {
      const { error } = await createClient().auth.resend({
        type: 'signup', email, options: { emailRedirectTo: retourEmail() },
      })
      if (error) { setStatut('non_confirme'); setErreur(messageErreur(error.message, error.status)) }
      else setStatut('a_confirmer')
    } catch {
      setStatut('non_confirme')
      setErreur(MESSAGE_RESEAU)
    }
  }

  const cadre: React.CSSProperties = {
    maxWidth: 480, margin: '0 auto', minWidth: 0,
    padding: 'calc(env(safe-area-inset-top, 0px) + var(--app-space-6)) var(--app-space-5) var(--app-space-8)',
    display: 'grid', gap: 'var(--app-space-5)',
  }

  // Compte pas encore confirmé, à la connexion.
  if (statut === 'non_confirme' || statut === 'renvoi') {
    return (
      <div style={cadre}>
        <Mascotte key="non_confirme" pose="reflexion" grand titre="Ton compte attend sa confirmation"
          apres={[`Ouvre le lien de l’email reçu à l’inscription, envoyé à ${email}, puis reviens te connecter. Introuvable ? Je peux te le renvoyer.`]} />
        {erreur && <p role="alert" style={alerte}>{erreur}</p>}
        <div style={{ display: 'grid', gap: 'var(--app-space-2)' }}>
          <button type="button" style={boutonPrincipal(statut !== 'renvoi')} disabled={statut === 'renvoi'}
            onClick={() => void renvoyerConfirmation()}>
            {statut === 'renvoi' ? 'Envoi…' : 'Renvoyer l’email de confirmation'}
          </button>
          <button type="button" style={{ ...lienTexte, justifySelf: 'center' }} onClick={() => changerMode('connexion')}>
            Revenir à la connexion
          </button>
        </div>
      </div>
    )
  }

  // Écrans d'attente d'un email.
  if (statut === 'lien_envoye' || statut === 'a_confirmer') {
    const lien = statut === 'lien_envoye'
    return (
      <div style={cadre}>
        <Mascotte key={statut} pose="explique" grand
          titre={lien ? 'Regarde tes emails' : 'Confirme ton email'}
          apres={[lien
            ? `Un lien de connexion est parti à ${email}. Ouvre-le sur ce téléphone : il te connecte directement.`
            : `Un email de confirmation est parti à ${email}. Ouvre le lien qu\u2019il contient pour activer ton compte, puis reviens ici te connecter.`]} />
        <Carte>
          <p style={texte}>
            Rien reçu au bout de quelques minutes ? Regarde dans les courriers indésirables : les
            premiers emails d&apos;IRIS y arrivent parfois.
          </p>
        </Carte>
        <button type="button" style={boutonPrincipal(true)} onClick={() => changerMode(lien ? 'lien' : 'connexion')}>
          {lien ? 'Renvoyer un lien' : 'Me connecter'}
        </button>
      </div>
    )
  }

  const titres: Record<Mode, { titre: string; apres: string }> = {
    connexion: invitation === 'evenement'
      ? { titre: 'On t\u2019attend\u00a0!', apres: 'Tu es invité(e) à une sortie. Connecte-toi, ou crée ton compte en un instant, pour la rejoindre.' }
      : invitation === 'groupe'
      ? { titre: 'On t\u2019attend\u00a0!', apres: 'Tu es invité(e) dans un groupe. Connecte-toi, ou crée ton compte en un instant, pour le rejoindre.' }
      : { titre: 'Bienvenue sur IRIS', apres: 'Connecte-toi pour retrouver tes sorties.' },
    inscription: { titre: 'Créons ton compte', apres: 'Un email de confirmation suivra : il active ton compte.' },
    lien: { titre: 'Sans mot de passe', apres: 'Je t\u2019envoie un lien de connexion par email. Il s\u2019ouvre dans le navigateur.' },
  }

  return (
    <div style={cadre}>
      <Mascotte key={mode} pose="accueil" titre={titres[mode].titre} apres={[titres[mode].apres]} />

      <form ref={formulaire} onSubmit={soumettre} onInput={e => setFormulaireValide(e.currentTarget.checkValidity())}
        style={{ display: 'grid', gap: 'var(--app-space-4)' }}>
        <div>
          <label htmlFor="connexion-email" style={etiquette}>Email</label>
          <input id="connexion-email" type="email" name="email" autoComplete="email" inputMode="email"
            autoCapitalize="none" spellCheck={false} required disabled={envoi}
            value={email} onChange={e => setEmail(e.target.value)} placeholder="toi@exemple.com" style={champ} />
        </div>

        {mode !== 'lien' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
              <label htmlFor="connexion-mdp" style={etiquette}>Mot de passe</label>
              <button type="button" onClick={() => setVoirMotDePasse(v => !v)} aria-pressed={voirMotDePasse}
                style={{ ...lienTexte, padding: '0 2px 6px', fontSize: 'var(--app-text-xs)' }}>
                {voirMotDePasse ? 'Masquer' : 'Afficher'}
              </button>
            </div>
            <input id="connexion-mdp" type={voirMotDePasse ? 'text' : 'password'} name="password"
              autoComplete={mode === 'inscription' ? 'new-password' : 'current-password'}
              required minLength={6} disabled={envoi} style={champ}
              placeholder={mode === 'inscription' ? 'Au moins 6 caractères' : undefined} />
            {mode === 'connexion' && (
              <div style={{ textAlign: 'right' }}>
                <Link href="/auth/forgot-password" style={{ ...lienTexte, display: 'inline-block', fontSize: 'var(--app-text-xs)', padding: '8px 2px 0' }}>
                  Mot de passe oublié ?
                </Link>
              </div>
            )}
          </div>
        )}

        {erreur && <p role="alert" style={alerte}>{erreur}</p>}

        <button type="submit" disabled={envoi || !formulaireValide} style={boutonPrincipal(!envoi && formulaireValide)}>
          {envoi
            ? (mode === 'lien' ? 'Envoi…' : mode === 'inscription' ? 'Création…' : 'Connexion…')
            : (mode === 'lien' ? 'Recevoir mon lien' : mode === 'inscription' ? 'Créer mon compte' : 'Se connecter')}
        </button>
      </form>

      <div style={{ display: 'grid', justifyItems: 'center', gap: 2 }}>
        {mode === 'connexion' && (
          <>
            <button type="button" style={lienTexte} onClick={() => changerMode('inscription')}>
              Pas encore de compte ? Crée-le
            </button>
            <button type="button" style={{ ...lienTexte, color: 'var(--app-text-muted)', fontWeight: 500 }} onClick={() => changerMode('lien')}>
              Recevoir plutôt un lien par email
            </button>
          </>
        )}
        {mode !== 'connexion' && (
          <button type="button" style={lienTexte} onClick={() => changerMode('connexion')}>
            {mode === 'inscription' ? 'Déjà un compte ? Connecte-toi' : 'Utiliser mon mot de passe'}
          </button>
        )}
      </div>
    </div>
  )
}
