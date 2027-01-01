// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026
//
// Service worker de l'application IRIS.
//
// Il ne met RIEN en cache, volontairement. Android exige un service worker
// doté d'un gestionnaire fetch pour proposer l'installation et générer une
// vraie application (WebAPK) ; c'est son seul rôle ici.
//
// Mettre en cache dès maintenant serait contre-productif pendant une phase de
// développement quotidienne : un service worker trop zélé sert d'anciennes
// versions, et l'utilisateur reste bloqué dessus sans comprendre pourquoi. La
// stratégie de cache et le mode hors ligne viendront quand les écrans seront
// stabilisés, de façon délibérée plutôt que par effet de bord.

self.addEventListener('install', () => {
  // Pas d'attente : la nouvelle version remplace immédiatement l'ancienne.
  self.skipWaiting()
})

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('fetch', () => {
  // Gestionnaire présent mais sans respondWith : chaque requête part sur le
  // réseau comme si le service worker n'existait pas.
})

// ─── Notifications (lib/notifications/) ─────────────────────────────────────

self.addEventListener('push', event => {
  let message = {}
  try { message = event.data?.json() ?? {} } catch { /* message illisible : texte par défaut */ }
  // Toujours afficher quelque chose : un message reçu sans notification fait
  // retirer l'autorisation par le navigateur.
  event.waitUntil(self.registration.showNotification(message.titre || 'IRIS', {
    body: message.corps || 'Il y a du nouveau.',
    icon: '/app/icon-192.png',
    // Silhouette blanche : Android n'en garde que la forme, dans la barre d'état.
    badge: '/app/badge-96.png',
    lang: 'fr',
    ...(message.etiquette ? { tag: message.etiquette, renotify: true } : {}),
    data: { url: message.url },
  }))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const cible = new URL(event.notification.data?.url || '/app', self.location.origin)
  const url = cible.origin === self.location.origin && cible.pathname.startsWith('/app')
    ? cible.href
    : `${self.location.origin}/app`

  event.waitUntil((async () => {
    const fenetres = await self.clients.matchAll({ type: 'window' })
    const ouverte = fenetres.find(f => new URL(f.url).pathname.startsWith('/app'))
    if (ouverte) {
      try {
        await ouverte.focus()
        await ouverte.navigate(url)
        return
      } catch { /* fenêtre que ce service worker ne contrôle pas : en ouvrir une */ }
    }
    await self.clients.openWindow(url)
  })())
})
