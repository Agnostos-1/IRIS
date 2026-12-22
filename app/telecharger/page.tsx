// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { estMobile } from '@/lib/appareil'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import CodeQR from './CodeQR'

export const metadata: Metadata = {
  title: 'Installer l\u2019appli — IRIS',
  description: 'L\u2019appli IRIS sur ton téléphone : répondre aux invitations, donner tes disponibilités et voter en quelques gestes.',
}

const ATOUTS = [
  { titre: 'Tes sorties en un coup d\u2019œil', texte: 'Chaque événement, où il en est, et ce qu\u2019on attend de toi.' },
  { titre: 'Répondre en quelques gestes', texte: 'Disponibilités, activités, vote : pensé pour le pouce.' },
  { titre: 'Ton profil, en jouant', texte: 'Quelques cartes à glisser avec Iris, et IRIS connaît tes goûts.' },
]

/**
 * Installer l'appli, version ordinateur : la page du site, avec un QR code à
 * scanner. Un téléphone est renvoyé vers /app/installer, dans la portée du
 * manifeste, d'où le navigateur peut installer l'appli.
 */
export default async function TelechargerPage() {
  if (estMobile((await headers()).get('user-agent'))) redirect('/app/installer')

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  return (
    <div className="min-h-screen bg-slate-50 font-sans flex flex-col justify-between">
      <div>
        <Navbar user={user} />

        <section className="relative overflow-hidden py-16 px-6 bg-gradient-to-b from-purple-50/50 via-white to-slate-50">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-full pointer-events-none opacity-40">
            <div className="absolute top-12 left-10 w-72 h-72 bg-purple-300 rounded-full blur-3xl" />
            <div className="absolute top-20 right-10 w-96 h-96 bg-indigo-200 rounded-full blur-3xl" />
          </div>

          <div className="relative mx-auto max-w-5xl grid grid-cols-1 md:grid-cols-[1fr_auto] gap-12 items-center">
            <div>
              <span className="inline-flex items-center text-xs font-bold uppercase tracking-widest text-purple-600 bg-purple-100/80 px-3 py-1 rounded-full mb-4">
                Application mobile
              </span>
              <h1 className="text-4xl md:text-5xl font-black text-slate-950 tracking-tight mb-5 leading-tight">
                Emporte IRIS{' '}
                <span className="bg-gradient-to-r from-purple-600 to-indigo-600 bg-clip-text text-transparent">
                  sur ton téléphone
                </span>
              </h1>
              <p className="max-w-xl text-lg leading-relaxed text-slate-600 mb-8">
                L&apos;appli est faite pour les participants : répondre à une invitation, donner
                tes disponibilités, voter, en quelques gestes. Elle s&apos;installe directement
                depuis le navigateur du téléphone, sans passer par un store.
              </p>

              <div className="flex flex-col sm:flex-row items-center gap-6 bg-white border border-slate-200 rounded-3xl p-6 shadow-sm max-w-xl">
                <CodeQR />
                <div>
                  <h2 className="text-lg font-bold text-slate-900 mb-2">Scanne ce code avec ton téléphone</h2>
                  <p className="text-sm leading-relaxed text-slate-600">
                    Il ouvre la page d&apos;installation. Sur Android, un bouton suffit ; sur iPhone,
                    on te montre le geste à faire dans Safari. L&apos;appli utilise ton compte IRIS habituel.
                  </p>
                </div>
              </div>
            </div>

            <Image src="/mascotte/telephone.webp" alt="Iris, la mascotte d'IRIS, montre l'appli sur un téléphone"
              width={472} height={720} priority className="hidden md:block h-[420px] w-auto" />
          </div>
        </section>

        <section className="py-12 px-6 max-w-5xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {ATOUTS.map(a => (
              <div key={a.titre} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
                <h3 className="text-base font-bold text-slate-900 mb-2">{a.titre}</h3>
                <p className="text-sm leading-relaxed text-slate-600">{a.texte}</p>
              </div>
            ))}
          </div>
          <p className="text-center text-sm text-slate-500 mt-10">
            Sur ordinateur, tout reste disponible sur le site : créer un événement, suivre ses
            étapes, voir les résultats.{' '}
            <Link href={user ? '/dashboard' : '/auth/login'} className="text-purple-600 font-semibold hover:text-purple-800">
              {user ? 'Mon dashboard' : 'Se connecter'}
            </Link>
          </p>
        </section>
      </div>

      <Footer />
    </div>
  )
}
