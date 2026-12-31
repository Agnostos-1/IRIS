// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

/**
 * Reconnaissance sommaire d'un téléphone ou d'une tablette à partir de
 * l'en-tête User-Agent.
 *
 * La détection par User-Agent n'est jamais exacte, et on ne s'en sert ici que
 * pour choisir vers quelle version rediriger quelqu'un qui arrive par un lien
 * d'invitation, ou sur l'accueil du site depuis un téléphone (renvoyé vers
 * l'appli). Une erreur de reconnaissance envoie vers l'autre interface, ce qui
 * se rattrape en naviguant, et ne casse rien.
 *
 * Volontairement limité à ce cas. L'adaptation de l'affichage, elle, relève du
 * CSS et des requêtes de média, jamais d'un test sur l'User-Agent.
 */
export function estMobile(userAgent: string | null | undefined): boolean {
  if (!userAgent) return false
  const ua = userAgent.toLowerCase()

  // iPadOS se présente comme un Mac de bureau depuis iPadOS 13 ; il n'est
  // reconnaissable qu'au support tactile, invisible côté serveur. Une tablette
  // sur l'interface bureau reste parfaitement utilisable, donc on l'accepte.
  if (/ipad|iphone|ipod/.test(ua)) return true
  if (/android/.test(ua)) {
    // « Android » seul couvre aussi les téléviseurs et les liseuses ; la
    // présence de « mobile » distingue les téléphones, et les tablettes
    // Android s'en passent — on les prend également.
    return true
  }
  return /windows phone|blackberry|iemobile|opera mini|silk|kindle/.test(ua)
}
