/* Pulse web notifications (service worker).
   Lives at the root of the website, next to index.html. */

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let note = {};
  try {
    note = event.data ? event.data.json() : {};
  } catch (e) {
    note = { title: 'Pulse', body: event.data ? event.data.text() : '' };
  }

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const looking = windows.some((w) => w.focused && w.visibilityState === 'visible');

    const options = {
      body: note.body || '',
      icon: '/pulse-icon-192.png',
      badge: '/pulse-badge-96.png',
      tag: note.tag || undefined,
      renotify: !!note.tag,
      data: { url: note.url || '/' },
      requireInteraction: !!note.call,
      vibrate: note.call ? [400, 250, 400, 250, 400, 250, 400] : [120, 60, 120],
      silent: looking && !note.call,
    };
    await self.registration.showNotification(note.title || 'Pulse', options);

    // Pulse is open and on screen: the message already appears live, so tidy the notification away.
    if (looking && !note.call) {
      const shown = await self.registration.getNotifications({ tag: note.tag });
      shown.forEach((n) => n.close());
    }
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of windows) {
      if (w.url.startsWith(self.location.origin)) {
        await w.focus();
        w.postMessage({ type: 'pulse-open', url });
        return;
      }
    }
    await self.clients.openWindow(url);
  })());
});
