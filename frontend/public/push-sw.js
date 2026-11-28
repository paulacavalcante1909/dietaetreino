/* Lembretes (Web Push): importado pelo service worker gerado pelo Workbox. */

self.addEventListener('push', (event) => {
  let msg = {}
  try {
    msg = event.data ? event.data.json() : {}
  } catch {
    msg = { title: 'Dieta & Treino', body: event.data ? event.data.text() : '' }
  }
  const actions = (msg.actions || []).map((a) => ({ action: a.action, title: a.title }))
  event.waitUntil(
    self.registration.showNotification(msg.title || 'Dieta & Treino', {
      body: msg.body || '',
      icon: '/icon-192.png',
      badge: '/favicon-32.png',
      tag: msg.tag || msg.type || 'lembrete',
      renotify: true,
      data: { url: msg.url || '/', actions: msg.actions || [] },
      actions,
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  const n = event.notification
  const data = n.data || {}
  n.close()

  // Ação rápida (ex.: "+250 ml"): registra sem abrir o app, por link assinado pelo servidor
  const quick = (data.actions || []).find((a) => a.action === event.action)
  if (quick) {
    event.waitUntil(
      fetch(quick.url, { method: 'POST', headers: { Accept: 'application/json' } })
        .then((r) => self.registration.showNotification(r.ok ? `${quick.title} registrados 💧` : 'Não deu para registrar', {
          body: r.ok ? 'Boa! Continue assim.' : 'Abra o app para registrar.',
          icon: '/icon-192.png',
          badge: '/favicon-32.png',
          tag: 'water-ok',
        }))
        .catch(() => {}),
    )
    return
  }

  // Toque na notificação: abre (ou foca) o app na tela certa
  const target = new URL(data.url || '/', self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) {
          c.navigate(target).catch(() => {})
          return c.focus()
        }
      }
      return self.clients.openWindow(target)
    }),
  )
})
