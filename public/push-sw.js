// Rappels de séance reçus en push web. Chargé par le service worker généré (vite.config.js).
self.addEventListener('push', (event) => {
  const { title, body, tag } = event.data.json()
  event.waitUntil(self.registration.showNotification(title, {
    body,
    tag,
    lang: 'fr',
    icon: '/icon-192.png',
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil((async () => {
    const [client] = await self.clients.matchAll({ type: 'window' })
    // Une fenêtre déjà ouverte garde sa page : une séance est peut-être en cours
    if (client) return client.focus()
    return self.clients.openWindow('/dashboard')
  })())
})
