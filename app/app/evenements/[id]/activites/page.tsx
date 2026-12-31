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
import { Carte } from '../../../_components/Ecran'
import {
  AMBIANCES, CATEGORIES_ACTIVITE, CONTRAINTES_ACTIVITE, DUREES, JOURS, PHASE_ACTIVITES,
  chargerActivites, contraintesDepuisBase, enregistrerActivite, formaterCout, formaterDuree, supprimerActivite,
  listerSousTypes, normaliserNomType, resoudreType,
  type Activite, type DonneesActivites, type Horaires, type SousType, type TypePrefereGroupe,
} from '../../../_lib/activites'
import { TYPES_ACTIVITE_PAR_DEFAUT, rechercherAdresse, type AdresseTrouvee } from '../../../_lib/profil'
import { GENERIC_MEAL_WINDOWS, isMealActivity } from '@/lib/iris/scenario-engine'

type Etat =
  | { nom: 'chargement' }
  | { nom: 'erreur'; message: string }
  | { nom: 'pret'; donnees: DonneesActivites }

export default function ActivitesApp() {
  const params = useParams<{ id: string }>()
  const [etat, setEtat] = useState<Etat>({ nom: 'chargement' })
  const [formulaireOuvert, setFormulaireOuvert] = useState(false)
  // Un seul formulaire à la fois : l'ajout, ou l'activité modifiée.
  const [enModification, setEnModification] = useState<string | null>(null)

  const charger = useCallback(async () => {
    try {
      setEtat({ nom: 'pret', donnees: await chargerActivites(params.id) })
    } catch (e) {
      setEtat({
        nom: 'erreur',
        message: e instanceof Error && e.message ? e.message : 'Connexion impossible.',
      })
    }
  }, [params.id])

  // Les mises à jour d'état suivent toutes l'await.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { charger() }, [charger])

  const donnees = etat.nom === 'pret' ? etat.donnees : null
  const phaseOuverte = donnees !== null && donnees.evenement.phase <= PHASE_ACTIVITES
  const jePeuxProposer = phaseOuverte && donnees.jeParticipe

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
        {donnees?.evenement.name ?? 'Retour'}
      </Link>

      <h1 style={{
        fontSize: 'var(--app-text-xl)', fontWeight: 800, letterSpacing: '-0.02em',
        color: 'var(--app-text)', margin: '0 0 var(--app-space-2)',
      }}>
        Activités
      </h1>

      {etat.nom === 'chargement' && (
        <Carte><div style={{ height: 16, width: '50%', borderRadius: 6, background: 'var(--app-surface-2)' }} /></Carte>
      )}

      {etat.nom === 'erreur' && (
        <Carte>
          <p style={{
            fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
            margin: '0 0 var(--app-space-4)', lineHeight: 1.6,
          }}>
            {etat.message}
          </p>
          <button onClick={() => { setEtat({ nom: 'chargement' }); charger() }} style={boutonPlein(true)}>
            Réessayer
          </button>
        </Carte>
      )}

      {donnees && (
        <>
          <p style={{
            fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
            margin: '0 0 var(--app-space-5)', lineHeight: 1.6,
          }}>
            {donnees.activites.length} proposition{donnees.activites.length !== 1 ? 's' : ''}
            {donnees.nbParticipants > 0 && ` · ${donnees.nbParticipants} profil${donnees.nbParticipants > 1 ? 's' : ''} pris en compte`}
          </p>

          <div style={{ display: 'grid', gap: 'var(--app-space-3)', paddingBottom: 'var(--app-space-8)' }}>

            {donnees.typesPreferes.length > 0 && (
              <TypesPreferes types={donnees.typesPreferes} />
            )}

            {jePeuxProposer && !formulaireOuvert && (
              <button
                type="button"
                onClick={() => { setEnModification(null); setFormulaireOuvert(true) }}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                  minHeight: 50, borderRadius: 'var(--app-radius)',
                  border: '1.5px dashed var(--app-border-strong)',
                  background: 'transparent', color: 'var(--app-text-muted)',
                  fontSize: 'var(--app-text-sm)', fontWeight: 700, cursor: 'pointer',
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                  strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
                  <path d="M12 5v14M5 12h14" />
                </svg>
                Proposer une activité
              </button>
            )}

            {jePeuxProposer && formulaireOuvert && (
              <Formulaire
                evenementId={params.id}
                sousTypesConnus={donnees.sousTypesConnus}
                onAnnule={() => setFormulaireOuvert(false)}
                onEnregistree={() => { setFormulaireOuvert(false); charger() }}
              />
            )}

            {!jePeuxProposer && (
              <Carte style={{ background: 'var(--app-surface-2)' }}>
                <span style={{ fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)', lineHeight: 1.6 }}>
                  {phaseOuverte
                    ? 'Tu ne participes pas à cet événement : tu peux consulter les propositions, sans en ajouter.'
                    : 'La phase Activités est close : les propositions ne sont plus modifiables.'}
                </span>
              </Carte>
            )}

            {donnees.activites.length === 0 ? (
              <Carte>
                <p style={{
                  fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
                  margin: 0, lineHeight: 1.6,
                }}>
                  Aucune proposition pour l&apos;instant. Chacun peut en ajouter —
                  le moteur combinera ensuite celles qui tiennent ensemble.
                </p>
              </Carte>
            ) : (
              donnees.activites.map(activite => jePeuxProposer && enModification === activite.id ? (
                <Formulaire
                  key={activite.id}
                  evenementId={params.id}
                  sousTypesConnus={donnees.sousTypesConnus}
                  activite={activite}
                  onAnnule={() => setEnModification(null)}
                  onEnregistree={() => { setEnModification(null); charger() }}
                />
              ) : (
                <CarteActivite
                  key={activite.id}
                  activite={activite}
                  estLaMienne={activite.suggested_by === donnees.monId}
                  suppressionPossible={phaseOuverte}
                  onModifier={jePeuxProposer ? () => { setFormulaireOuvert(false); setEnModification(activite.id) } : null}
                  evenementId={params.id}
                  onSupprimee={charger}
                />
              ))
            )}
          </div>
        </>
      )}
    </div>
  )
}

/**
 * Types préférés du groupe.
 *
 * La moyenne, et non la médiane, est volontaire : sur un petit groupe la
 * médiane efface un avis dissident, alors que ce classement n'est qu'une
 * suggestion d'idées, pas un mécanisme d'équité.
 */
function TypesPreferes({ types }: { types: TypePrefereGroupe[] }) {
  return (
    <Carte style={{
      padding: 'var(--app-space-4)',
      background: 'linear-gradient(145deg, rgba(124,58,237,0.14), rgba(168,85,247,0.05))',
      borderColor: 'var(--app-border-strong)',
    }}>
      <h2 style={{
        fontSize: 'var(--app-text-xs)', fontWeight: 700, textTransform: 'uppercase',
        letterSpacing: '0.06em', color: 'var(--app-text-muted)',
        margin: '0 0 var(--app-space-2)',
      }}>
        Ce qui plairait au groupe
      </h2>
      <p style={{
        fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
        margin: '0 0 var(--app-space-3)', lineHeight: 1.5,
      }}>
        D&apos;après les profils des participants. Une suggestion d&apos;idées, rien
        de plus : aucun scénario n&apos;en dépend.
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--app-space-2)' }}>
        {types.map((t, i) => (
          <span key={t.type} style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            fontSize: 'var(--app-text-xs)', fontWeight: 600,
            color: i === 0 ? 'var(--app-on-primary)' : 'var(--app-text)',
            background: i === 0 ? 'var(--app-primary)' : 'var(--app-surface-2)',
            border: `1px solid ${i === 0 ? 'var(--app-primary)' : 'var(--app-border)'}`,
            padding: '5px 10px', borderRadius: 'var(--app-radius-full)',
            minWidth: 0, overflowWrap: 'anywhere',
          }}>
            {t.type}
            <span style={{
              fontWeight: 800,
              color: i === 0 ? 'var(--app-on-primary)' : 'var(--app-primary)',
            }}>
              {Math.round(t.avg)} %
            </span>
          </span>
        ))}
      </div>
    </Carte>
  )
}

function CarteActivite({
  activite, estLaMienne, suppressionPossible, evenementId, onModifier, onSupprimee,
}: {
  activite: Activite
  estLaMienne: boolean
  suppressionPossible: boolean
  evenementId: string
  /** null : je ne peux pas, ou plus, modifier. */
  onModifier: (() => void) | null
  onSupprimee: () => void
}) {
  const [confirme, setConfirme] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [encours, setEncours] = useState(false)

  const details = [
    formaterDuree(activite.duration_minutes),
    formaterCout(activite.cost_per_person),
  ].filter(Boolean) as string[]

  async function supprimer() {
    setEncours(true)
    try {
      await supprimerActivite(evenementId, activite.id)
      onSupprimee()
    } catch (e) {
      setErreur(e instanceof Error && e.message ? e.message : 'Suppression impossible.')
      setEncours(false)
      setConfirme(false)
    }
  }

  return (
    <Carte style={{ padding: 'var(--app-space-4)' }}>
      <div style={{
        display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
        gap: 'var(--app-space-3)', flexWrap: 'wrap',
      }}>
        <h3 style={{
          flex: 1, minWidth: 0, overflowWrap: 'anywhere',
          fontSize: 'var(--app-text-base)', fontWeight: 700,
          color: 'var(--app-text)', margin: 0, lineHeight: 1.3,
        }}>
          {activite.name}
        </h3>
        <span style={{
          flexShrink: 0, fontSize: 'var(--app-text-xs)', fontWeight: 600,
          color: 'var(--app-primary)', background: 'rgba(139, 92, 246, 0.14)',
          padding: '3px 9px', borderRadius: 'var(--app-radius-full)',
          overflowWrap: 'anywhere',
        }}>
          {activite.type}
        </span>
      </div>

      {activite.address && (
        <p style={{
          fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
          margin: 'var(--app-space-2) 0 0', lineHeight: 1.5, overflowWrap: 'anywhere',
        }}>
          {activite.address}
        </p>
      )}

      {details.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--app-space-2)', marginTop: 'var(--app-space-3)' }}>
          {details.map(d => (
            <span key={d} style={{
              fontSize: 'var(--app-text-xs)', color: 'var(--app-text-muted)',
              background: 'var(--app-surface-2)', border: '1px solid var(--app-border)',
              padding: '3px 9px', borderRadius: 'var(--app-radius-full)',
            }}>
              {d}
            </span>
          ))}
        </div>
      )}

      {erreur && (
        <p style={{
          fontSize: 'var(--app-text-xs)', color: 'var(--app-danger)',
          margin: 'var(--app-space-3) 0 0', overflowWrap: 'anywhere',
        }}>
          {erreur}
        </p>
      )}

      {estLaMienne && suppressionPossible && (
        <div style={{ marginTop: 'var(--app-space-3)' }}>
          {!confirme ? (
            <div style={{ display: 'flex', gap: 'var(--app-space-2)', flexWrap: 'wrap' }}>
              {onModifier && (
                <button type="button" onClick={onModifier} style={{ ...boutonDiscret, color: 'var(--app-text)' }}>
                  Modifier
                </button>
              )}
              <button type="button" onClick={() => setConfirme(true)} style={boutonDiscret}>
                Retirer ma proposition
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 'var(--app-space-2)', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setConfirme(false)}
                style={{
                  flex: 1, minWidth: 100, minHeight: 34,
                  borderRadius: 'var(--app-radius-sm)',
                  border: '1px solid var(--app-border-strong)',
                  background: 'transparent', color: 'var(--app-text-muted)',
                  fontSize: 'var(--app-text-xs)', fontWeight: 600, cursor: 'pointer',
                }}
              >
                Garder
              </button>
              <button
                type="button"
                onClick={supprimer}
                disabled={encours}
                style={{
                  flex: 1, minWidth: 100, minHeight: 34,
                  borderRadius: 'var(--app-radius-sm)', border: 'none',
                  background: 'var(--app-danger)', color: '#1A1130',
                  fontSize: 'var(--app-text-xs)', fontWeight: 700, cursor: 'pointer',
                }}
              >
                {encours ? 'Retrait…' : 'Confirmer'}
              </button>
            </div>
          )}
        </div>
      )}
    </Carte>
  )
}

function Formulaire({
  evenementId, sousTypesConnus, activite, onAnnule, onEnregistree,
}: {
  evenementId: string
  sousTypesConnus: string[]
  /** Activité à modifier ; absente pour une nouvelle proposition. */
  activite?: Activite
  onAnnule: () => void
  onEnregistree: () => void
}) {
  const [nom, setNom] = useState(activite?.name ?? '')
  const [parent, setParent] = useState(activite ? activite.type_parent ?? activite.type : '')
  const [sousType, setSousType] = useState(activite?.type_parent ? activite.type : '')
  const [sousTypesProposes, setSousTypesProposes] = useState<SousType[]>([])
  const [detailsOuverts, setDetailsOuverts] = useState(false)
  // Une adresse déjà enregistrée peut ne pas avoir de coordonnées.
  const [adresse, setAdresse] = useState<{ libelle: string; lat: number | null; lng: number | null } | null>(
    activite?.address ? { libelle: activite.address, lat: activite.address_lat, lng: activite.address_lng } : null
  )
  const [requete, setRequete] = useState('')
  const [resultats, setResultats] = useState<AdresseTrouvee[]>([])
  const [rechercheEnCours, setRechercheEnCours] = useState(false)
  const [duree, setDuree] = useState<number | null>(activite ? activite.duration_minutes : 120)
  const [cout, setCout] = useState(activite?.cost_per_person?.toString() ?? '')
  const [ambiance, setAmbiance] = useState(activite?.social_level ?? 3)
  const [horaires, setHoraires] = useState<Horaires>(activite?.opening_hours ?? {})
  const [contraintes, setContraintes] = useState<Set<string>>(() => activite ? contraintesDepuisBase(activite) : new Set())
  const [envoi, setEnvoi] = useState<'repos' | 'encours' | string>('repos')

  // Types racine, plus les sous-types déjà créés ailleurs dans l'événement :
  // reproposer un sous-type connu évite d'en créer un doublon mal orthographié.
  // Les sous-types connus sont volontairement exclus du choix de type racine :
  // un sous-type stocké à plat dans activity_prefs ne doit jamais devenir
  // sélectionnable comme racine, sous peine de créer un type parallèle au
  // sien. C'est précisément à cela que sert knownSubtypeNames.
  const typesRacine = TYPES_ACTIVITE_PAR_DEFAUT.filter(
    t => !sousTypesConnus.includes(t.cle)
  )
  // Un type personnalisé, créé sur le site, n'est pas dans la liste : sans cet
  // ajout, l'activité modifiée paraîtrait sans type.
  const typeEnregistre = activite ? activite.type_parent ?? activite.type : ''
  if (typeEnregistre && !typesRacine.some(t => t.cle === typeEnregistre)) {
    typesRacine.push({ cle: typeEnregistre, libelle: typeEnregistre })
  }

  // En modification, le type est déjà choisi : ses sous-types sont à proposer.
  useEffect(() => {
    if (typeEnregistre) listerSousTypes(typeEnregistre).then(setSousTypesProposes).catch(() => {})
  }, [typeEnregistre])

  const { type, typeParent } = resoudreType(parent, sousType)
  const valide = nom.trim().length > 0 && parent.length > 0

  async function chercher() {
    if (requete.trim().length < 3) return
    setRechercheEnCours(true)
    try {
      setResultats(await rechercherAdresse(requete))
    } catch {
      setResultats([])
    } finally {
      setRechercheEnCours(false)
    }
  }

  async function envoyer() {
    if (!valide) return
    setEnvoi('encours')
    try {
      await enregistrerActivite(evenementId, {
        nom,
        type,
        typeParent,
        adresse: adresse?.libelle ?? null,
        lat: adresse?.lat ?? null,
        lng: adresse?.lng ?? null,
        dureeMinutes: duree,
        coutParPersonne: cout === '' ? null : Number(cout),
        ambiance,
        horaires,
        contraintesCochees: contraintes,
      }, activite?.id)
      onEnregistree()
    } catch (e) {
      setEnvoi(e instanceof Error && e.message ? e.message : 'Enregistrement impossible.')
    }
  }

  return (
    <Carte style={{ padding: 'var(--app-space-4)' }}>
      <h2 style={{
        fontSize: 'var(--app-text-xs)', fontWeight: 700, textTransform: 'uppercase',
        letterSpacing: '0.06em', color: 'var(--app-text-dim)',
        margin: '0 0 var(--app-space-4)',
      }}>
        {activite ? 'Modifier ma proposition' : 'Proposer une activité'}
      </h2>

      <input
        type="text"
        value={nom}
        onChange={e => { setNom(e.target.value); setEnvoi('repos') }}
        placeholder="Nom de l'activité"
        style={champStyle}
      />

      <span style={{
        display: 'block', marginTop: 'var(--app-space-4)', marginBottom: 'var(--app-space-2)',
        fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
      }}>
        Type
      </span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--app-space-2)' }}>
        {typesRacine.map(t => {
          const actif = parent === t.cle
          return (
            <button
              key={t.cle}
              type="button"
              aria-pressed={actif}
              onClick={() => {
                setParent(t.cle)
                setSousType('')
                setSousTypesProposes([])
                setEnvoi('repos')
                // Suggestions scopées au parent : proposer un sous-type déjà
                // enregistré évite d'en créer un doublon mal orthographié.
                listerSousTypes(t.cle).then(setSousTypesProposes).catch(() => {})
              }}
              style={{
                minHeight: 36, padding: '0 var(--app-space-3)',
                borderRadius: 'var(--app-radius-full)',
                border: `1.5px solid ${actif ? 'var(--app-primary)' : 'var(--app-border)'}`,
                background: actif ? 'var(--app-primary)' : 'transparent',
                color: actif ? 'var(--app-on-primary)' : 'var(--app-text-muted)',
                fontSize: 'var(--app-text-xs)', fontWeight: actif ? 700 : 500,
                cursor: 'pointer', minWidth: 0, overflowWrap: 'anywhere',
              }}
            >
              {t.libelle}
            </button>
          )
        })}
      </div>

      {parent && (
        <div style={{ marginTop: 'var(--app-space-4)' }}>
          <label htmlFor="sous-type" style={{
            display: 'block', fontSize: 'var(--app-text-sm)',
            color: 'var(--app-text-muted)', marginBottom: 4,
          }}>
            Préciser un sous-type, facultatif
          </label>
          <p style={{
            fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
            margin: '0 0 var(--app-space-2)', lineHeight: 1.5,
          }}>
            Par exemple « Laser Game » plutôt que « Jeux ». Chacun pourra ensuite
            noter ce sous-type indépendamment de son type parent.
          </p>
          <input
            id="sous-type"
            type="text"
            value={sousType}
            onChange={e => { setSousType(e.target.value); setEnvoi('repos') }}
            placeholder={`Sous-type de « ${parent} »`}
            style={champStyle}
          />
          {sousType.trim() && normaliserNomType(sousType) !== sousType && (
            <p style={{
              fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
              margin: '4px 0 0',
            }}>
              Sera enregistré comme « {normaliserNomType(sousType)} ».
            </p>
          )}

          {sousTypesProposes.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--app-space-2)', marginTop: 'var(--app-space-2)' }}>
              {sousTypesProposes.map(s => {
                const actif = normaliserNomType(sousType) === s.name
                return (
                  <button
                    key={s.name}
                    type="button"
                    onClick={() => { setSousType(actif ? '' : s.name); setEnvoi('repos') }}
                    style={{
                      minHeight: 32, padding: '0 var(--app-space-3)',
                      borderRadius: 'var(--app-radius-full)',
                      border: `1px solid ${actif ? 'var(--app-primary)' : 'var(--app-border)'}`,
                      background: 'transparent',
                      color: actif ? 'var(--app-primary)' : 'var(--app-text-dim)',
                      fontSize: 'var(--app-text-xs)', fontWeight: actif ? 700 : 500,
                      cursor: 'pointer', minWidth: 0, overflowWrap: 'anywhere',
                    }}
                  >
                    {s.name}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}

      <span style={{
        display: 'block', marginTop: 'var(--app-space-4)', marginBottom: 'var(--app-space-2)',
        fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
      }}>
        Lieu, facultatif
      </span>
      {adresse ? (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 'var(--app-space-2)',
          padding: 'var(--app-space-3)', borderRadius: 'var(--app-radius-sm)',
          background: 'var(--app-surface-2)', border: '1px solid var(--app-success)',
        }}>
          <span style={{
            flex: 1, minWidth: 0, overflowWrap: 'anywhere',
            fontSize: 'var(--app-text-sm)', color: 'var(--app-text)', lineHeight: 1.4,
          }}>
            {adresse.libelle}
          </span>
          <button
            type="button"
            onClick={() => setAdresse(null)}
            aria-label="Retirer l'adresse"
            style={{
              flexShrink: 0, minHeight: 30, padding: '0 var(--app-space-3)',
              borderRadius: 'var(--app-radius-full)',
              border: '1px solid var(--app-border-strong)',
              background: 'transparent', color: 'var(--app-text-dim)',
              fontSize: 'var(--app-text-xs)', cursor: 'pointer',
            }}
          >
            Changer
          </button>
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 'var(--app-space-2)', flexWrap: 'wrap' }}>
            <input
              type="text"
              value={requete}
              onChange={e => setRequete(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); chercher() } }}
              placeholder="Rechercher une adresse"
              style={{ ...champStyle, flex: 1, minWidth: 140, width: 'auto' }}
            />
            <button
              type="button"
              onClick={chercher}
              disabled={requete.trim().length < 3 || rechercheEnCours}
              style={{
                flex: '0 0 auto', padding: '0 var(--app-space-4)',
                borderRadius: 'var(--app-radius-sm)', border: 'none',
                background: requete.trim().length < 3 ? 'var(--app-surface-2)' : 'var(--app-grad)',
                color: requete.trim().length < 3 ? 'var(--app-text-dim)' : 'var(--app-on-primary)',
                fontSize: 'var(--app-text-sm)', fontWeight: 700,
                cursor: requete.trim().length < 3 ? 'default' : 'pointer',
              }}
            >
              {rechercheEnCours ? '…' : 'Chercher'}
            </button>
          </div>
          {resultats.length > 0 && (
            <div style={{ display: 'grid', gap: 'var(--app-space-2)', marginTop: 'var(--app-space-2)' }}>
              {resultats.map((r, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => { setAdresse(r); setResultats([]); setRequete('') }}
                  style={{
                    textAlign: 'left', padding: 'var(--app-space-3)',
                    borderRadius: 'var(--app-radius-sm)',
                    border: '1px solid var(--app-border)',
                    background: 'transparent', color: 'var(--app-text-muted)',
                    fontSize: 'var(--app-text-sm)', cursor: 'pointer',
                    lineHeight: 1.4, overflowWrap: 'anywhere', minWidth: 0,
                  }}
                >
                  {r.libelle}
                </button>
              ))}
            </div>
          )}
        </>
      )}

      <label htmlFor="duree" style={{
        display: 'block', marginTop: 'var(--app-space-4)', marginBottom: 'var(--app-space-2)',
        fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
      }}>
        Durée estimée, en minutes
      </label>
      <input
        id="duree"
        type="number"
        inputMode="numeric"
        min={0}
        step={5}
        value={duree ?? ''}
        onChange={e => setDuree(e.target.value === '' ? null : Number(e.target.value))}
        placeholder="Laisser vide si tu ne sais pas"
        style={champStyle}
      />
      {duree !== null && duree > 0 && (
        <p style={{
          fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
          margin: '4px 0 0',
        }}>
          Soit {formaterDuree(duree)}.
        </p>
      )}
      {/* Raccourcis : saisir un nombre au clavier sur téléphone est pénible,
          mais la valeur reste entièrement libre. */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--app-space-2)', marginTop: 'var(--app-space-2)' }}>
        {DUREES.map(d => (
          <button
            key={d.minutes}
            type="button"
            onClick={() => setDuree(d.minutes)}
            style={{
              flex: 1, minWidth: 58, minHeight: 32,
              borderRadius: 'var(--app-radius-full)',
              border: `1px solid ${duree === d.minutes ? 'var(--app-primary)' : 'var(--app-border)'}`,
              background: 'transparent',
              color: duree === d.minutes ? 'var(--app-primary)' : 'var(--app-text-dim)',
              fontSize: 'var(--app-text-xs)',
              fontWeight: duree === d.minutes ? 700 : 500,
              cursor: 'pointer',
            }}
          >
            {d.libelle}
          </button>
        ))}
      </div>

      <label htmlFor="cout" style={{
        display: 'block', marginTop: 'var(--app-space-4)', marginBottom: 'var(--app-space-2)',
        fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
      }}>
        Coût par personne, facultatif
      </label>
      <input
        id="cout"
        type="number"
        inputMode="numeric"
        min={0}
        step={1}
        value={cout}
        onChange={e => setCout(e.target.value)}
        placeholder="0 pour gratuit"
        style={champStyle}
      />

      {/* Repliés pour ne pas noyer le formulaire, mais derrière un bouton
          nettement marqué : à la première version il passait inaperçu, et une
          contrainte qu'on ne voit pas est une contrainte qu'on ne renseigne
          pas — donc quelqu'un d'exclu plus tard sans que personne ne l'ait
          voulu. Le compteur signale ce qui est déjà rempli. */}
      <button
        type="button"
        onClick={() => setDetailsOuverts(o => !o)}
        aria-expanded={detailsOuverts}
        style={{
          width: '100%', marginTop: 'var(--app-space-5)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          gap: 'var(--app-space-2)', minHeight: 46,
          padding: '0 var(--app-space-4)',
          borderRadius: 'var(--app-radius-sm)',
          border: '1.5px solid var(--app-primary)',
          background: 'rgba(139, 92, 246, 0.12)',
          color: 'var(--app-text)',
          fontSize: 'var(--app-text-sm)', fontWeight: 700, cursor: 'pointer',
        }}
      >
        <span style={{ minWidth: 0, overflowWrap: 'anywhere', textAlign: 'left' }}>
          Ambiance, horaires et contraintes
          <span style={{
            display: 'block', fontSize: 'var(--app-text-xs)', fontWeight: 500,
            color: 'var(--app-text-dim)', marginTop: 1,
          }}>
            {Object.keys(horaires).length + contraintes.size > 0
              ? `${Object.keys(horaires).length + contraintes.size} renseigné${Object.keys(horaires).length + contraintes.size > 1 ? 's' : ''}`
              : 'Facultatif, mais évite des exclusions non voulues'}
          </span>
        </span>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
          style={{ flexShrink: 0, transform: detailsOuverts ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {detailsOuverts && (
        <div style={{ marginTop: 'var(--app-space-4)', display: 'grid', gap: 'var(--app-space-5)' }}>
          <div>
            <span style={{
              display: 'block', marginBottom: 'var(--app-space-2)',
              fontSize: 'var(--app-text-sm)', color: 'var(--app-text-muted)',
            }}>
              Ambiance
            </span>
            <div style={{ display: 'flex', gap: 'var(--app-space-2)', flexWrap: 'wrap' }}>
              {AMBIANCES.map(a => {
                const actif = ambiance === a.valeur
                return (
                  <button
                    key={a.valeur}
                    type="button"
                    aria-pressed={actif}
                    onClick={() => setAmbiance(a.valeur)}
                    style={{
                      flex: '1 1 0', minWidth: 62, minHeight: 36,
                      display: 'flex', flexDirection: 'column',
                      alignItems: 'center', justifyContent: 'center',
                      borderRadius: 'var(--app-radius-sm)',
                      border: `1.5px solid ${actif ? 'var(--app-primary)' : 'var(--app-border)'}`,
                      background: actif ? 'rgba(139, 92, 246, 0.16)' : 'transparent',
                      color: actif ? 'var(--app-text)' : 'var(--app-text-muted)',
                      fontSize: 10, fontWeight: actif ? 700 : 600,
                      cursor: 'pointer', overflowWrap: 'anywhere',
                    }}
                  >
                    {a.libelle}
                  </button>
                )
              })}
            </div>
          </div>

          <Ouverture
            horaires={horaires}
            onChange={setHoraires}
            repas={isMealActivity({ type, type_parent: typeParent })}
          />

          <div>
            <span style={{
              display: 'block', fontSize: 'var(--app-text-sm)',
              color: 'var(--app-text-muted)', marginBottom: 4,
            }}>
              Ce qui pourrait exclure quelqu&apos;un
            </span>
            <p style={{
              fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
              margin: '0 0 var(--app-space-3)', lineHeight: 1.5,
            }}>
              Coche ce qui s&apos;applique. Ces caractéristiques écartent
              l&apos;activité pour les personnes concernées, elles ne la
              dévaluent pas.
            </p>

            <div style={{ display: 'grid', gap: 'var(--app-space-4)' }}>
              {CATEGORIES_ACTIVITE.map(categorie => (
                <div key={categorie} style={{ minWidth: 0 }}>
                  <span style={{
                    display: 'block', fontSize: 10, fontWeight: 700,
                    textTransform: 'uppercase', letterSpacing: '0.06em',
                    color: 'var(--app-text-dim)', marginBottom: 'var(--app-space-2)',
                  }}>
                    {categorie}
                  </span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--app-space-2)' }}>
                    {CONTRAINTES_ACTIVITE.filter(c => c.categorie === categorie).map(c => {
                      const actif = contraintes.has(c.champ)
                      return (
                        <button
                          key={c.champ}
                          type="button"
                          aria-pressed={actif}
                          onClick={() => setContraintes(s => {
                            const n = new Set(s)
                            if (actif) n.delete(c.champ); else n.add(c.champ)
                            return n
                          })}
                          style={{
                            minHeight: 36, padding: '0 var(--app-space-3)',
                            borderRadius: 'var(--app-radius-full)',
                            border: `1.5px solid ${actif ? 'var(--app-warning)' : 'var(--app-border)'}`,
                            background: actif ? 'rgba(251, 191, 36, 0.16)' : 'transparent',
                            color: actif ? 'var(--app-warning)' : 'var(--app-text-muted)',
                            fontSize: 'var(--app-text-xs)', fontWeight: actif ? 700 : 500,
                            cursor: 'pointer', minWidth: 0, overflowWrap: 'anywhere',
                          }}
                        >
                          {c.libelle}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {typeof envoi === 'string' && envoi !== 'repos' && envoi !== 'encours' && (
        <p style={{
          fontSize: 'var(--app-text-xs)', color: 'var(--app-danger)',
          margin: 'var(--app-space-3) 0 0', overflowWrap: 'anywhere',
        }}>
          {envoi}
        </p>
      )}

      <div style={{ display: 'flex', gap: 'var(--app-space-2)', marginTop: 'var(--app-space-4)' }}>
        <button
          type="button"
          onClick={onAnnule}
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
          onClick={envoyer}
          disabled={!valide || envoi === 'encours'}
          style={boutonPlein(valide && envoi !== 'encours')}
        >
          {envoi === 'encours' ? 'Envoi…' : activite ? 'Enregistrer' : 'Proposer'}
        </button>
      </div>
    </Carte>
  )
}

/** 660 → « 11 h », 1439 → « 23 h 59 ». */
function heureLisible(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`
}

/**
 * Horaires d'ouverture.
 *
 * Aucun jour coché vaut « ouvert sans restriction » : le moteur ne filtre
 * alors sur rien — sauf pour un repas, qu'il place aux heures de service.
 * Déclarer un jour n'a de sens que s'il contraint vraiment — d'où le choix de
 * ne rien cocher par défaut plutôt que de pré-remplir sept jours que personne
 * ne relira.
 *
 * La règle « repas » vient du moteur lui-même (isMealActivity), pour que ce
 * que dit l'écran ne puisse pas diverger de ce que calcule le moteur.
 */
function Ouverture({
  horaires, onChange, repas,
}: {
  horaires: Horaires
  onChange: (h: Horaires) => void
  repas: boolean
}) {
  function basculer(cle: string) {
    const suivant = { ...horaires }
    if (suivant[cle]) delete suivant[cle]
    // Mêmes valeurs que le site : un service de midi à la fin du soir pour un
    // repas, une journée ordinaire sinon.
    else suivant[cle] = repas ? { open: '12:00', close: '23:00' } : { open: '10:00', close: '19:00' }
    onChange(suivant)
  }

  const aucun = Object.keys(horaires).length === 0

  return (
    <div style={{ minWidth: 0 }}>
      <span style={{
        display: 'block', fontSize: 'var(--app-text-sm)',
        color: 'var(--app-text-muted)', marginBottom: 4,
      }}>
        Jours et horaires d&apos;ouverture
      </span>
      <p style={{
        fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)',
        margin: '0 0 var(--app-space-3)', lineHeight: 1.5,
      }}>
        {!aucun
          ? 'Seuls les jours cochés sont retenus ; les autres excluent l’activité.'
          : repas
            ? `Aucun jour coché : le repas est placé aux heures de service, ${GENERIC_MEAL_WINDOWS.map(f => `${heureLisible(f.open)} – ${heureLisible(f.close)}`).join(' et ')}.`
            : "Aucun jour coché : l'activité est considérée ouverte sans restriction."}
      </p>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--app-space-2)' }}>
        {JOURS.map(j => {
          const actif = horaires[j.cle] !== undefined
          return (
            <button
              key={j.cle}
              type="button"
              aria-pressed={actif}
              onClick={() => basculer(j.cle)}
              style={{
                flex: '1 1 0', minWidth: 44, minHeight: 36,
                borderRadius: 'var(--app-radius-sm)',
                border: `1.5px solid ${actif ? 'var(--app-primary)' : 'var(--app-border)'}`,
                background: actif ? 'var(--app-primary)' : 'transparent',
                color: actif ? 'var(--app-on-primary)' : 'var(--app-text-muted)',
                fontSize: 'var(--app-text-xs)', fontWeight: actif ? 700 : 500,
                cursor: 'pointer',
              }}
            >
              {j.libelle}
            </button>
          )
        })}
      </div>

      {JOURS.filter(j => horaires[j.cle]).map(j => (
        <div key={j.cle} style={{
          display: 'flex', alignItems: 'center', gap: 'var(--app-space-2)',
          marginTop: 'var(--app-space-2)', flexWrap: 'wrap',
        }}>
          <span style={{
            flex: '0 0 auto', width: 34,
            fontSize: 'var(--app-text-xs)', fontWeight: 700, color: 'var(--app-text)',
          }}>
            {j.libelle}
          </span>
          <input
            type="time"
            value={horaires[j.cle].open}
            onChange={e => onChange({ ...horaires, [j.cle]: { ...horaires[j.cle], open: e.target.value } })}
            aria-label={`Ouverture ${j.libelle}`}
            style={{ ...champStyle, flex: '1 1 0', minWidth: 98, width: 'auto' }}
          />
          <span style={{ color: 'var(--app-text-dim)' }}>→</span>
          <input
            type="time"
            value={horaires[j.cle].close}
            onChange={e => onChange({ ...horaires, [j.cle]: { ...horaires[j.cle], close: e.target.value } })}
            aria-label={`Fermeture ${j.libelle}`}
            style={{ ...champStyle, flex: '1 1 0', minWidth: 98, width: 'auto' }}
          />
          {horaires[j.cle].break_start && horaires[j.cle].break_end && (
            <span style={{ flexBasis: '100%', fontSize: 'var(--app-text-xs)', color: 'var(--app-text-dim)' }}>
              {`Pause de ${horaires[j.cle].break_start} à ${horaires[j.cle].break_end}, conservée. Elle se règle sur le site.`}
            </span>
          )}
        </div>
      ))}
    </div>
  )
}

const boutonDiscret: React.CSSProperties = {
  minHeight: 34, padding: '0 var(--app-space-3)',
  borderRadius: 'var(--app-radius-full)',
  border: '1px solid var(--app-border-strong)',
  background: 'transparent', color: 'var(--app-text-dim)',
  fontSize: 'var(--app-text-xs)', cursor: 'pointer',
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

function boutonPlein(actif: boolean): React.CSSProperties {
  return {
    flex: 1, minWidth: 0,
    borderRadius: 'var(--app-radius-sm)', border: 'none',
    background: actif ? 'var(--app-grad)' : 'var(--app-surface-2)',
    color: actif ? 'var(--app-on-primary)' : 'var(--app-text-dim)',
    fontSize: 'var(--app-text-sm)', fontWeight: 700,
    cursor: actif ? 'pointer' : 'default',
  }
}
