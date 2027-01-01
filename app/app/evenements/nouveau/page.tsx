// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { Carte } from '../../_components/Ecran'
import { QUORUM_MAX, QUORUM_MIN, quorumValide } from '@/lib/iris/quorum'
import {
  HEURE_DEBUT_DEFAUT, HEURE_FIN_DEFAUT, MAX_CRENEAUX, MODES_LIEU, QUORUM_DEFAUT,
  aujourdhui, creerEvenement, creerGroupe,
  chargerModele, chercherEvenements, fenetreMinutes, formaterLibelleDate, listerGroupes, personnesDe,
  type Creneau, type EvenementAReprendre, type Groupe, type ModeLieu, type Personne,
} from '../../_lib/evenement'

type Etat =
  | { nom: 'chargement' }
  | { nom: 'erreur'; message: string }
  | { nom: 'pret'; groupes: Groupe[]; moi: string }

type Envoi =
  | { nom: 'repos' }
  | { nom: 'encours' }
  | { nom: 'echec'; message: string }

export default function NouvelEvenementApp() {
  const router = useRouter()
  const [etat, setEtat] = useState<Etat>({ nom: 'chargement' })
  const [envoi, setEnvoi] = useState<Envoi>({ nom: 'repos' })

  const [nom, setNom] = useState('')
  const [description, setDescription] = useState('')
  const [groupeIds, setGroupeIds] = useState<string[]>([])
  const [creneaux, setCreneaux] = useState<Creneau[]>([])
  const [dateSaisie, setDateSaisie] = useState('')
  const [modeLieu, setModeLieu] = useState<ModeLieu>('zone')
  const [lieu, setLieu] = useState('')
  // Budget : chacun paie sa part (défaut), ou l'organisateur paie pour tous.
  const [jePaieTout, setJePaieTout] = useState(false)
  const [montantBudget, setMontantBudget] = useState('')
  const [depassement, setDepassement] = useState('0')
  const [budgetVisible, setBudgetVisible] = useState(true)
  const [invitationOuverte, setInvitationOuverte] = useState(false)
  const [echeance, setEcheance] = useState('')
  // Ne compte qu'avec une date limite ; 0 : champ vidé, à compléter.
  const [quorum, setQuorum] = useState<number | null>(null)
  // Personnes écartées de cet événement ; vide, tous les membres sont conviés.
  const [exclus, setExclus] = useState<string[]>([])
  const [reprise, setReprise] = useState<Reprise | null>(null)

  const charger = useCallback(async () => {
    try {
      const { groupes, moi } = await listerGroupes()
      setEtat({ nom: 'pret', groupes, moi })
      // Venu de la page d'un groupe (?groupe=…) : ce groupe est présélectionné.
      // Lu ici plutôt que par useSearchParams, qui imposerait une frontière
      // Suspense pour un paramètre lu une seule fois.
      const demande = new URLSearchParams(window.location.search).get('groupe')
      if (demande && groupes.some(g => g.id === demande)) setGroupeIds([demande])
      // Un seul groupe : le présélectionner évite une étape inutile.
      else if (groupes.length === 1) setGroupeIds([groupes[0].id])
    } catch (e) {
      setEtat({
        nom: 'erreur',
        message: e instanceof Error && e.message ? e.message : 'Connexion impossible.',
      })
    }
  }, [])

  // Les mises à jour d'état suivent toutes l'await.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { charger() }, [charger])

  function ajouterDate() {
    if (!dateSaisie || creneaux.length >= MAX_CRENEAUX) return
    if (creneaux.some(c => c.date === dateSaisie)) { setDateSaisie(''); return }
    setCreneaux(c => [...c, {
      date: dateSaisie,
      label: formaterLibelleDate(dateSaisie),
      startTime: HEURE_DEBUT_DEFAUT,
      endTime: HEURE_FIN_DEFAUT,
    }].sort((a, b) => a.date.localeCompare(b.date)))
    setDateSaisie('')
  }

  const valide =
    nom.trim().length > 0 &&
    groupeIds.length > 0 &&
    creneaux.length > 0 &&
    creneaux.every(c => fenetreMinutes(c.startTime, c.endTime) > 0) &&
    (!jePaieTout || Number(montantBudget) > 0) &&
    (!echeance || quorum === null || quorumValide(quorum))

  const personnes = etat.nom === 'pret' ? personnesDe(etat.groupes, groupeIds) : []

  async function reprendre(source: EvenementAReprendre) {
    const modele = await chargerModele(source.id)
    if (etat.nom !== 'pret') return
    // Seulement mes groupes : les autres personnes se réinvitent par le lien.
    const miens = modele.groupIds.filter(id => etat.groupes.some(g => g.id === id))
    setEnvoi({ nom: 'repos' })
    setNom(modele.name ? `${modele.name} (copie)` : '')
    setDescription(modele.description ?? '')
    if (miens.length > 0) setGroupeIds(miens)
    setExclus([])
    setModeLieu(modele.locationMode ?? 'zone')
    setLieu(modele.location ?? '')
    setInvitationOuverte(modele.openInvite ?? false)
    // La date limite de l'ancien n'a plus de sens : le quorum attend la nouvelle.
    setEcheance('')
    setQuorum(modele.quorum)
    setJePaieTout(modele.budgetGlobal != null)
    setMontantBudget(modele.budgetGlobal != null ? String(modele.budgetGlobal) : '')
    setDepassement(String(Math.round((modele.budgetOverrunPct ?? 0) * 100)))
    setBudgetVisible(modele.budgetVisible ?? true)
    setReprise({
      id: source.id, nom: source.name,
      activites: modele.activityCount,
      groupesManquants: modele.groupIds.length - miens.length,
    })
  }

  async function creer() {
    if (!valide || etat.nom !== 'pret') return
    const conviees = personnes.filter(p => !exclus.includes(p.id))
    setEnvoi({ nom: 'encours' })
    try {
      const id = await creerEvenement({
        nom, groupeIds, creneaux, description,
        lieu, modeLieu, invitationOuverte,
        personnesConviees: conviees.length < personnes.length
          ? [etat.moi, ...conviees.map(p => p.id)]
          : null,
        echeance: echeance || null,
        quorum: echeance ? quorum : null,
        sourceId: reprise?.id ?? null,
        budgetGlobal: jePaieTout
          ? {
              montant: Number(montantBudget),
              depassement: Math.min(100, Math.max(0, Number(depassement) || 0)) / 100,
              visible: budgetVisible,
            }
          : null,
      })
      // ?cree=1 : la page met le lien d'invitation en tête.
      router.push(`/app/evenements/${id}?cree=1`)
    } catch (e) {
      setEnvoi({
        nom: 'echec',
        message: e instanceof Error && e.message ? e.message : 'Création impossible.',
      })
    }
  }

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

      <h1 style={{
        fontSize: 'var(--app-text-xl)', fontWeight: 800, letterSpacing: '-0.02em',
        color: 'var(--app-text)', margin: '0 0 var(--app-space-5)',
      }}>
        Nouvel événement
      </h1>

      {etat.nom === 'chargement' && (
        <Carte>
          <div style={{ height: 16, width: '50%', borderRadius: 6, background: 'var(--app-surface-2)' }} />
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
          <button onClick={() => { setEtat({ nom: 'chargement' }); charger() }} style={boutonPrincipal(true)}>
            Réessayer
          </button>
        </Carte>
      )}

      {etat.nom === 'pret' && etat.groupes.length === 0 && (
        <Carte>
          <p style={{
            fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
            margin: 0, lineHeight: 1.6,
          }}>
            Un événement appartient toujours à un groupe — c&apos;est ce qui permet
            de suivre l&apos;historique et de calculer l&apos;équité entre participants.
            Crées-en un pour commencer.
          </p>
          <CreationGroupe
            onCree={groupe => {
              setEtat(e => e.nom === 'pret' ? { ...e, groupes: [groupe] } : e)
              setGroupeIds([groupe.id])
            }}
          />
        </Carte>
      )}

      {etat.nom === 'pret' && etat.groupes.length > 0 && (
        <div style={{ display: 'grid', gap: 'var(--app-space-3)', paddingBottom: 96 }}>

          <RepriseEvenement
            reprise={reprise}
            onChoisir={reprendre}
            onRetirer={() => setReprise(null)}
          />

          <Bloc titre="Nom">
            <input
              type="text"
              value={nom}
              onChange={e => { setEnvoi({ nom: 'repos' }); setNom(e.target.value) }}
              placeholder="Week-end entre amis"
              style={champStyle}
            />

            <label htmlFor="description" style={{
              display: 'block', marginTop: 'var(--app-space-4)',
              fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
              marginBottom: 6,
            }}>
              Description, facultative
            </label>
            <textarea
              id="description"
              value={description}
              onChange={e => setDescription(e.target.value)}
              rows={3}
              placeholder="Ce que tu as en tête, le contexte, ce qu'il faut prévoir…"
              style={{ ...champStyle, resize: 'vertical', lineHeight: 1.5 }}
            />
          </Bloc>

          <Bloc titre={etat.groupes.length > 1 ? 'Groupes conviés' : 'Groupe'}>
            <div style={{ display: 'grid', gap: 'var(--app-space-2)' }}>
              {etat.groupes.map(groupe => {
                const actif = groupeIds.includes(groupe.id)
                return (
                  <button
                    key={groupe.id}
                    type="button"
                    aria-pressed={actif}
                    onClick={() => {
                      setEnvoi({ nom: 'repos' })
                      setGroupeIds(ids => actif ? ids.filter(i => i !== groupe.id) : [...ids, groupe.id])
                    }}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 'var(--app-space-3)',
                      textAlign: 'left', padding: 'var(--app-space-3)',
                      borderRadius: 'var(--app-radius-sm)',
                      border: `1.5px solid ${actif ? 'var(--app-primary)' : 'var(--app-border)'}`,
                      background: actif ? 'rgba(139, 92, 246, 0.14)' : 'transparent',
                      cursor: 'pointer', minWidth: 0,
                    }}
                  >
                    <Coche actif={actif} />
                    <span style={{
                      flex: 1, minWidth: 0, overflowWrap: 'anywhere',
                      fontSize: 'var(--app-text-sm)', fontWeight: actif ? 700 : 500,
                      color: actif ? 'var(--app-text)' : 'var(--app-text-muted)',
                    }}>
                      {groupe.name}
                    </span>
                  </button>
                )
              })}
            </div>
            {groupeIds.length > 1 && personnes.length === 0 && (
              <p style={{
                fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
                margin: 'var(--app-space-3) 0 0', lineHeight: 1.5,
              }}>
                Les membres de tous les groupes choisis seront conviés.
              </p>
            )}

            {personnes.length > 0 && (
              <ChoixPersonnes
                personnes={personnes}
                exclus={exclus}
                onBasculer={id => setExclus(ids => ids.includes(id) ? ids.filter(i => i !== id) : [...ids, id])}
              />
            )}

            <CreationGroupe
              onCree={groupe => {
                setEtat(e => e.nom === 'pret' ? { ...e, groupes: [groupe, ...e.groupes] } : e)
                setGroupeIds(ids => [...ids, groupe.id])
              }}
            />
          </Bloc>

          <Bloc titre="Dates proposées">
            <div style={{ display: 'flex', gap: 'var(--app-space-2)', flexWrap: 'wrap' }}>
              <input
                type="date"
                value={dateSaisie}
                min={aujourdhui()}
                onChange={e => setDateSaisie(e.target.value)}
                style={{ ...champStyle, flex: 1, minWidth: 150, width: 'auto' }}
              />
              <button
                type="button"
                onClick={ajouterDate}
                disabled={!dateSaisie || creneaux.length >= MAX_CRENEAUX}
                style={{
                  flex: '0 0 auto', padding: '0 var(--app-space-4)',
                  borderRadius: 'var(--app-radius-sm)', border: 'none',
                  background: dateSaisie && creneaux.length < MAX_CRENEAUX ? 'var(--app-grad)' : 'var(--app-surface-2)',
                  color: dateSaisie && creneaux.length < MAX_CRENEAUX ? 'var(--app-on-primary)' : 'var(--app-text-dim)',
                  fontSize: 'var(--app-text-sm)', fontWeight: 700,
                  cursor: dateSaisie && creneaux.length < MAX_CRENEAUX ? 'pointer' : 'default',
                }}
              >
                Ajouter
              </button>
            </div>

            {creneaux.length >= MAX_CRENEAUX && (
              <p style={{
                fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
                margin: 'var(--app-space-2) 0 0',
              }}>
                Maximum atteint : {MAX_CRENEAUX} dates.
              </p>
            )}

            {creneaux.length === 0 ? (
              <p style={{
                fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
                margin: 'var(--app-space-3) 0 0', lineHeight: 1.5,
              }}>
                Propose une ou plusieurs dates. Les participants indiqueront
                ensuite lesquelles leur conviennent.
              </p>
            ) : (
              <div style={{ display: 'grid', gap: 'var(--app-space-2)', marginTop: 'var(--app-space-3)' }}>
                {creneaux.map(creneau => (
                  <LigneCreneau
                    key={creneau.date}
                    creneau={creneau}
                    onChange={modifie => setCreneaux(cs => cs.map(c => c.date === creneau.date ? modifie : c))}
                    onRetirer={() => setCreneaux(cs => cs.filter(c => c.date !== creneau.date))}
                  />
                ))}
              </div>
            )}
          </Bloc>

          <Bloc titre="Date limite de réponse, facultative">
            <input
              type="date"
              aria-label="Date limite de réponse"
              value={echeance}
              min={aujourdhui()}
              max={creneaux[0]?.date}
              onChange={e => { setEnvoi({ nom: 'repos' }); setEcheance(e.target.value) }}
              style={champStyle}
            />
            <Note>
              Ceux qui n&apos;ont pas répondu reçoivent un rappel deux jours avant.
              C&apos;est toi qui clôtures les disponibilités.
            </Note>

            <button
              type="button"
              aria-pressed={Boolean(echeance) && quorum !== null}
              disabled={!echeance}
              onClick={() => { setEnvoi({ nom: 'repos' }); setQuorum(q => q === null ? QUORUM_DEFAUT : null) }}
              style={{
                ...ligneACocher, marginTop: 'var(--app-space-3)',
                opacity: echeance ? 1 : 0.5, cursor: echeance ? 'pointer' : 'default',
              }}
            >
              <Coche actif={Boolean(echeance) && quorum !== null} />
              <span style={{ flex: 1, minWidth: 0, fontSize: 'var(--app-text-sm)', color: 'var(--app-text)' }}>
                Exiger un quorum
              </span>
            </button>
            {echeance && quorum !== null && (
              <input
                type="number" inputMode="numeric" min={QUORUM_MIN} max={QUORUM_MAX}
                aria-label="Nombre minimum de personnes disponibles"
                value={quorum || ''}
                onChange={e => { setEnvoi({ nom: 'repos' }); setQuorum(Number(e.target.value) || 0) }}
                style={{ ...champStyle, marginTop: 'var(--app-space-2)' }}
              />
            )}
            <Note>
              {!echeance
                ? 'Le quorum demande une date limite.'
                : `Nombre minimum de personnes disponibles à une même date, toi compris (de ${QUORUM_MIN} à ${QUORUM_MAX}). Une date qui ne l\u2019atteint pas ne pourra pas être retenue. Le matin de la date limite, une notification te dit où tu en es, si tu les as activées.`}
            </Note>
          </Bloc>

          <Bloc titre="Localisation, facultative">
            <div style={{ display: 'flex', gap: 'var(--app-space-2)', marginBottom: 'var(--app-space-3)' }}>
              {MODES_LIEU.map(mode => {
                const actif = modeLieu === mode.valeur
                return (
                  <button
                    key={mode.valeur}
                    type="button"
                    aria-pressed={actif}
                    onClick={() => setModeLieu(mode.valeur)}
                    style={{
                      flex: 1, minWidth: 0, padding: 'var(--app-space-2)',
                      borderRadius: 'var(--app-radius-sm)',
                      border: `1.5px solid ${actif ? 'var(--app-primary)' : 'var(--app-border)'}`,
                      background: actif ? 'rgba(139, 92, 246, 0.16)' : 'transparent',
                      color: actif ? 'var(--app-text)' : 'var(--app-text-muted)',
                      fontSize: 'var(--app-text-sm)', fontWeight: actif ? 700 : 600,
                      cursor: 'pointer', overflowWrap: 'anywhere',
                    }}
                  >
                    {mode.libelle}
                  </button>
                )
              })}
            </div>

            <p style={{
              fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
              margin: '0 0 var(--app-space-3)', lineHeight: 1.5,
            }}>
              {MODES_LIEU.find(m => m.valeur === modeLieu)?.aide}
            </p>

            <input
              type="text"
              value={lieu}
              onChange={e => setLieu(e.target.value)}
              placeholder={MODES_LIEU.find(m => m.valeur === modeLieu)?.exemple}
              style={champStyle}
            />
          </Bloc>

          <Bloc titre="Budget">
            <div style={{ display: 'flex', gap: 'var(--app-space-2)', marginBottom: 'var(--app-space-2)' }}>
              {([
                { valeur: false, libelle: 'Chacun paie sa part' },
                { valeur: true, libelle: 'Je paie pour tout le groupe' },
              ]).map(choix => {
                const actif = jePaieTout === choix.valeur
                return (
                  <button
                    key={String(choix.valeur)}
                    type="button"
                    aria-pressed={actif}
                    onClick={() => { setEnvoi({ nom: 'repos' }); setJePaieTout(choix.valeur) }}
                    style={{
                      flex: 1, minWidth: 0, padding: 'var(--app-space-2)',
                      borderRadius: 'var(--app-radius-sm)',
                      border: `1.5px solid ${actif ? 'var(--app-primary)' : 'var(--app-border)'}`,
                      background: actif ? 'rgba(139, 92, 246, 0.16)' : 'transparent',
                      color: actif ? 'var(--app-text)' : 'var(--app-text-muted)',
                      fontSize: 'var(--app-text-sm)', fontWeight: actif ? 700 : 600,
                      cursor: 'pointer', overflowWrap: 'anywhere',
                    }}
                  >
                    {choix.libelle}
                  </button>
                )
              })}
            </div>

            <p style={{
              fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
              margin: jePaieTout ? '0 0 var(--app-space-3)' : 0, lineHeight: 1.5,
            }}>
              {jePaieTout
                ? 'Entreprise, association, cadeau… Personne n’indique de budget ; les scénarios dont le coût total pour le groupe dépasse ton montant sont écartés. Ce choix ne pourra plus changer après la création.'
                : 'Chacun indique son budget avec ses disponibilités ; le plus bas du groupe filtre les scénarios.'}
            </p>

            {jePaieTout && (
              <div style={{ display: 'grid', gap: 'var(--app-space-3)' }}>
                <div style={{ display: 'flex', gap: 'var(--app-space-2)', flexWrap: 'wrap' }}>
                  <label style={{ flex: '2 1 140px', minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: 'var(--app-text-xs)', color: 'var(--app-text-muted)', marginBottom: 4 }}>
                      Montant total (€)
                    </span>
                    <input
                      type="number" inputMode="numeric" min={1} step={10}
                      value={montantBudget}
                      onChange={e => { setEnvoi({ nom: 'repos' }); setMontantBudget(e.target.value) }}
                      placeholder="Ex. : 500"
                      style={champStyle}
                    />
                  </label>
                  <label style={{ flex: '1 1 100px', minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: 'var(--app-text-xs)', color: 'var(--app-text-muted)', marginBottom: 4 }}>
                      Dépassement toléré (%)
                    </span>
                    <input
                      type="number" inputMode="numeric" min={0} max={100} step={5}
                      value={depassement}
                      onChange={e => setDepassement(e.target.value)}
                      style={champStyle}
                    />
                  </label>
                </div>
                <button
                  type="button"
                  aria-pressed={budgetVisible}
                  onClick={() => setBudgetVisible(v => !v)}
                  style={ligneACocher}
                >
                  <Coche actif={budgetVisible} />
                  <span style={{ flex: 1, minWidth: 0, fontSize: 'var(--app-text-sm)', color: 'var(--app-text)' }}>
                    Montant visible des participants
                  </span>
                </button>
              </div>
            )}
          </Bloc>

          <Bloc titre="Invitations">
            <p style={{
              fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
              margin: '0 0 var(--app-space-4)', lineHeight: 1.6,
            }}>
              Juste après la création, tu auras un lien à envoyer à qui tu veux,
              même hors du groupe, et un QR code à faire scanner sur place.
            </p>
            <button
              type="button"
              aria-pressed={invitationOuverte}
              onClick={() => setInvitationOuverte(v => !v)}
              style={ligneACocher}
            >
              <Coche actif={invitationOuverte} />
              <span style={{ flex: 1, minWidth: 0, fontSize: 'var(--app-text-sm)', color: 'var(--app-text)' }}>
                Les participants peuvent inviter aussi
              </span>
            </button>
            <p style={{
              fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
              margin: 'var(--app-space-2) 0 0', lineHeight: 1.5,
            }}>
              Modifiable ensuite, comme l&apos;échéance et la relance, dans les
              réglages de l&apos;événement.
            </p>
          </Bloc>
        </div>
      )}

      {etat.nom === 'pret' && etat.groupes.length > 0 && (
        <div style={{
          position: 'fixed', left: 0, right: 0,
          bottom: 'calc(var(--app-nav-height) + env(safe-area-inset-bottom, 0px))',
          zIndex: 40, padding: 'var(--app-space-3) var(--app-space-5)',
          background: 'var(--app-bg-elev)', borderTop: '1px solid var(--app-border)',
        }}>
          <div style={{ maxWidth: 560, margin: '0 auto' }}>
            {envoi.nom === 'echec' && (
              <p style={{
                fontSize: 'var(--app-text-xs)', color: 'var(--app-danger)',
                margin: '0 0 var(--app-space-2)', overflowWrap: 'anywhere',
              }}>
                {envoi.message}
              </p>
            )}
            <button
              onClick={creer}
              disabled={!valide || envoi.nom === 'encours'}
              style={boutonPrincipal(valide && envoi.nom !== 'encours')}
            >
              {envoi.nom === 'encours' ? 'Création…' : "Créer l'événement"}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function LigneCreneau({
  creneau, onChange, onRetirer,
}: {
  creneau: Creneau
  onChange: (c: Creneau) => void
  onRetirer: () => void
}) {
  const duree = fenetreMinutes(creneau.startTime, creneau.endTime)
  const invalide = duree <= 0

  return (
    <div style={{
      padding: 'var(--app-space-3)',
      borderRadius: 'var(--app-radius-sm)',
      border: `1px solid ${invalide ? 'var(--app-danger)' : 'var(--app-border)'}`,
      background: 'var(--app-surface-2)',
      minWidth: 0,
    }}>
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        gap: 'var(--app-space-2)', marginBottom: 'var(--app-space-2)', flexWrap: 'wrap',
      }}>
        <span style={{
          flex: 1, minWidth: 0, overflowWrap: 'anywhere',
          fontSize: 'var(--app-text-sm)', fontWeight: 700, color: 'var(--app-text)',
        }}>
          {creneau.label}
        </span>
        <button
          type="button"
          onClick={onRetirer}
          aria-label={`Retirer ${creneau.label}`}
          style={{
            flexShrink: 0, minHeight: 32, padding: '0 var(--app-space-3)',
            borderRadius: 'var(--app-radius-full)',
            border: '1px solid var(--app-border-strong)',
            background: 'transparent', color: 'var(--app-text-dim)',
            fontSize: 'var(--app-text-xs)', cursor: 'pointer',
          }}
        >
          Retirer
        </button>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--app-space-2)', flexWrap: 'wrap' }}>
        <input
          type="time"
          value={creneau.startTime}
          onChange={e => onChange({ ...creneau, startTime: e.target.value })}
          aria-label={`Heure de début, ${creneau.label}`}
          style={{ ...champStyle, flex: '1 1 0', minWidth: 104, width: 'auto' }}
        />
        <span style={{ color: 'var(--app-text-dim)', fontSize: 'var(--app-text-sm)' }}>→</span>
        <input
          type="time"
          value={creneau.endTime}
          onChange={e => onChange({ ...creneau, endTime: e.target.value })}
          aria-label={`Heure de fin, ${creneau.label}`}
          style={{ ...champStyle, flex: '1 1 0', minWidth: 104, width: 'auto' }}
        />
      </div>

      {invalide && (
        <p style={{
          fontSize: 'var(--app-text-xs)', color: 'var(--app-danger)',
          margin: 'var(--app-space-2) 0 0',
        }}>
          L&apos;heure de fin doit suivre l&apos;heure de début.
        </p>
      )}
    </div>
  )
}

/**
 * Création d'un groupe sans quitter l'écran. Un événement exige un groupe, et
 * sortir de l'application pour en créer un sur le site ferait perdre toute la
 * saisie en cours.
 */
function CreationGroupe({ onCree }: { onCree: (groupe: Groupe) => void }) {
  const [ouvert, setOuvert] = useState(false)
  const [nom, setNom] = useState('')
  const [etat, setEtat] = useState<'repos' | 'encours' | string>('repos')

  async function creer() {
    if (!nom.trim()) return
    setEtat('encours')
    try {
      const id = await creerGroupe({ nom })
      onCree({ id, name: nom.trim(), description: null, owner: true, membres: [] })
      setNom('')
      setOuvert(false)
      setEtat('repos')
    } catch (e) {
      setEtat(e instanceof Error && e.message ? e.message : 'Création impossible.')
    }
  }

  if (!ouvert) {
    return (
      <button
        type="button"
        onClick={() => setOuvert(true)}
        style={{
          width: '100%', marginTop: 'var(--app-space-3)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
          borderRadius: 'var(--app-radius-sm)',
          border: '1.5px dashed var(--app-border-strong)',
          background: 'transparent', color: 'var(--app-text-muted)',
          fontSize: 'var(--app-text-sm)', fontWeight: 600, cursor: 'pointer',
        }}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
        Créer un groupe
      </button>
    )
  }

  return (
    <div style={{
      marginTop: 'var(--app-space-3)', padding: 'var(--app-space-3)',
      borderRadius: 'var(--app-radius-sm)',
      border: '1px solid var(--app-border-strong)',
      background: 'var(--app-surface-2)',
    }}>
      <input
        type="text"
        value={nom}
        onChange={e => { setNom(e.target.value); setEtat('repos') }}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); creer() } }}
        placeholder="Nom du groupe"
        autoFocus
        style={champStyle}
      />
      <p style={{
        fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
        margin: 'var(--app-space-2) 0 var(--app-space-3)', lineHeight: 1.5,
      }}>
        Tu pourras ensuite inviter ses membres par lien, depuis la page du
        groupe. C&apos;est le moyen le plus simple : pas de courriel à saisir, et
        rien qui risque d&apos;atterrir en indésirable.
      </p>

      {typeof etat === 'string' && etat !== 'repos' && etat !== 'encours' && (
        <p style={{
          fontSize: 'var(--app-text-xs)', color: 'var(--app-danger)',
          margin: '0 0 var(--app-space-2)', overflowWrap: 'anywhere',
        }}>
          {etat}
        </p>
      )}

      <div style={{ display: 'flex', gap: 'var(--app-space-2)' }}>
        <button
          type="button"
          onClick={() => { setOuvert(false); setNom(''); setEtat('repos') }}
          style={{
            flex: '0 0 auto', padding: '0 var(--app-space-4)',
            borderRadius: 'var(--app-radius-sm)',
            border: '1.5px solid var(--app-border-strong)',
            background: 'transparent', color: 'var(--app-text-muted)',
            fontSize: 'var(--app-text-sm)', fontWeight: 600, cursor: 'pointer',
          }}
        >
          Annuler
        </button>
        <button
          type="button"
          onClick={creer}
          disabled={!nom.trim() || etat === 'encours'}
          style={boutonPrincipal(Boolean(nom.trim()) && etat !== 'encours')}
        >
          {etat === 'encours' ? 'Création…' : 'Créer'}
        </button>
      </div>
    </div>
  )
}

/** Événement repris comme modèle. */
type Reprise = { id: string; nom: string; activites: number; groupesManquants: number }

/**
 * Repartir d'un événement passé : ses réglages remplissent l'écran, et ses
 * activités seront copiées à la création. Restent les dates à choisir.
 */
function RepriseEvenement({
  reprise, onChoisir, onRetirer,
}: {
  reprise: Reprise | null
  onChoisir: (source: EvenementAReprendre) => Promise<void>
  onRetirer: () => void
}) {
  const [ouvert, setOuvert] = useState(false)
  const [texte, setTexte] = useState('')
  const [resultats, setResultats] = useState<EvenementAReprendre[] | null>(null)
  const [enCours, setEnCours] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    if (!ouvert) return
    let vivant = true
    const attente = setTimeout(async () => {
      try {
        const trouves = await chercherEvenements(texte)
        if (vivant) { setResultats(trouves); setErreur(null) }
      } catch (e) {
        if (vivant) setErreur(e instanceof Error && e.message ? e.message : 'Connexion impossible.')
      }
    }, texte ? 250 : 0)
    return () => { vivant = false; clearTimeout(attente) }
  }, [ouvert, texte])

  async function choisir(source: EvenementAReprendre) {
    setEnCours(source.id)
    setErreur(null)
    try {
      await onChoisir(source)
      setOuvert(false)
      setTexte('')
    } catch (e) {
      setErreur(e instanceof Error && e.message ? e.message : 'Reprise impossible.')
    } finally {
      setEnCours(null)
    }
  }

  if (reprise) {
    return (
      <Carte style={{ padding: 'var(--app-space-4)', background: 'var(--app-surface-2)' }}>
        <p style={{
          fontSize: 'var(--app-text-sm)', color: 'var(--app-text)',
          margin: 0, lineHeight: 1.6, overflowWrap: 'anywhere',
        }}>
          Repris de « {reprise.nom} ». Choisis de nouvelles dates.
          {reprise.activites > 0 && (reprise.activites === 1
            ? ' Son activité sera copiée.'
            : ` Ses ${reprise.activites} activités seront copiées.`)}
        </p>
        <p style={{
          fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
          margin: 'var(--app-space-2) 0 var(--app-space-3)', lineHeight: 1.5,
        }}>
          {reprise.groupesManquants > 0 && 'Un groupe dont tu ne fais pas partie n\u2019est pas repris. '}
          Les personnes venues hors de tes groupes sont à réinviter par le lien.
        </p>
        <button type="button" onClick={onRetirer} style={boutonDiscret}>
          Ne pas copier les activités
        </button>
      </Carte>
    )
  }

  if (!ouvert) {
    return (
      <button type="button" onClick={() => setOuvert(true)} style={boutonDiscret}>
        Reprendre un événement passé
      </button>
    )
  }

  return (
    <Bloc titre="Reprendre un événement passé">
      <input
        type="search"
        value={texte}
        onChange={e => setTexte(e.target.value)}
        placeholder="Chercher par nom"
        aria-label="Chercher un événement par nom"
        style={champStyle}
      />
      <div style={{
        display: 'grid', gap: 'var(--app-space-2)', margin: 'var(--app-space-3) 0',
        maxHeight: 280, overflowY: 'auto',
      }}>
        {resultats === null && !erreur && <Note>Chargement…</Note>}
        {resultats?.length === 0 && <Note>Aucun événement trouvé.</Note>}
        {resultats?.map(ev => (
          <button
            key={ev.id}
            type="button"
            onClick={() => choisir(ev)}
            disabled={enCours !== null}
            style={{
              textAlign: 'left', padding: 'var(--app-space-3)', minWidth: 0,
              borderRadius: 'var(--app-radius-sm)', border: '1px solid var(--app-border)',
              background: 'var(--app-surface-2)', cursor: 'pointer',
              opacity: enCours !== null && enCours !== ev.id ? 0.5 : 1,
            }}
          >
            <span style={{
              display: 'block', fontSize: 'var(--app-text-sm)', fontWeight: 600,
              color: 'var(--app-text)', overflowWrap: 'anywhere',
            }}>
              {ev.name}
            </span>
            <span style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)', overflowWrap: 'anywhere' }}>
              {enCours === ev.id ? 'Reprise…' : [ev.groupName, ev.dateLabel].filter(Boolean).join(' · ')}
            </span>
          </button>
        ))}
      </div>
      {erreur && (
        <p role="alert" style={{
          fontSize: 'var(--app-text-xs)', color: 'var(--app-danger)', margin: '0 0 var(--app-space-3)',
        }}>
          {erreur}
        </p>
      )}
      <button type="button" onClick={() => { setOuvert(false); setErreur(null) }} style={boutonDiscret}>
        Annuler
      </button>
    </Bloc>
  )
}

/** Qui convier parmi les membres des groupes choisis : tout le monde, sauf ceux qu'on décoche. */
function ChoixPersonnes({
  personnes, exclus, onBasculer,
}: {
  personnes: Personne[]
  exclus: string[]
  onBasculer: (id: string) => void
}) {
  const [ouvert, setOuvert] = useState(false)
  const conviees = personnes.filter(p => !exclus.includes(p.id)).length
  const tous = conviees === personnes.length

  return (
    <div style={{ marginTop: 'var(--app-space-3)' }}>
      <button
        type="button"
        aria-expanded={ouvert}
        onClick={() => setOuvert(o => !o)}
        style={{ ...ligneACocher, width: '100%', justifyContent: 'space-between' }}
      >
        <span style={{ minWidth: 0, fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)' }}>
          {tous
            ? (personnes.length === 1 ? 'Toi et 1 autre personne' : `Toi et les ${personnes.length} autres personnes`)
            : `Toi et ${conviees} personne${conviees > 1 ? 's' : ''} sur ${personnes.length}`}
        </span>
        <span style={{ flexShrink: 0, fontSize: 'var(--app-text-sm)', fontWeight: 700, color: 'var(--app-text)' }}>
          {ouvert ? 'Replier' : 'Choisir'}
        </span>
      </button>

      {ouvert && (
        <div style={{
          display: 'grid', gap: 'var(--app-space-1)', marginTop: 'var(--app-space-2)',
          maxHeight: 280, overflowY: 'auto',
        }}>
          {personnes.map(p => {
            const conviee = !exclus.includes(p.id)
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={conviee}
                onClick={() => onBasculer(p.id)}
                style={ligneACocher}
              >
                <Coche actif={conviee} />
                <span style={{
                  flex: 1, minWidth: 0, overflowWrap: 'anywhere', fontSize: 'var(--app-text-sm)',
                  color: conviee ? 'var(--app-text)' : 'var(--app-text-dim)',
                }}>
                  {p.displayName}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {!tous && (
        <Note>
          La liste est alors fixe : une personne qui rejoint le groupe plus tard
          devra passer par le lien de l&apos;événement.
        </Note>
      )}
    </div>
  )
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <p style={{
      fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
      margin: 'var(--app-space-2) 0 0', lineHeight: 1.5,
    }}>
      {children}
    </p>
  )
}

const ligneACocher: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 'var(--app-space-3)',
  textAlign: 'left', padding: 0, background: 'transparent', border: 'none',
  cursor: 'pointer', minWidth: 0,
}

const boutonDiscret: React.CSSProperties = {
  width: '100%', borderRadius: 'var(--app-radius-sm)',
  border: '1.5px solid var(--app-border-strong)',
  background: 'transparent', color: 'var(--app-text-muted)',
  fontSize: 'var(--app-text-sm)', fontWeight: 600, cursor: 'pointer',
}

function Coche({ actif }: { actif: boolean }) {
  return (
    <span aria-hidden="true" style={{
      flexShrink: 0, width: 20, height: 20, borderRadius: 6,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      border: `1.5px solid ${actif ? 'var(--app-primary)' : 'var(--app-border-strong)'}`,
      background: actif ? 'var(--app-primary)' : 'transparent',
    }}>
      {actif && (
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none"
          stroke="var(--app-on-primary)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 6 9 17l-5-5" />
        </svg>
      )}
    </span>
  )
}

const champStyle: React.CSSProperties = {
  width: '100%',
  padding: '10px 12px',
  borderRadius: 'var(--app-radius-sm)',
  border: '1.5px solid var(--app-border-strong)',
  background: 'var(--app-bg-elev)',
  color: 'var(--app-text)',
  outline: 'none',
  boxSizing: 'border-box',
}

function boutonPrincipal(actif: boolean): React.CSSProperties {
  return {
    width: '100%',
    borderRadius: 'var(--app-radius-sm)',
    border: 'none',
    background: actif ? 'var(--app-grad)' : 'var(--app-surface-2)',
    color: actif ? 'var(--app-on-primary)' : 'var(--app-text-dim)',
    fontSize: 'var(--app-text-sm)',
    fontWeight: 700,
    cursor: actif ? 'pointer' : 'default',
  }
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
