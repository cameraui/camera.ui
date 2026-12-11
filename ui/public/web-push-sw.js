self.addEventListener('push', (event) => {
  const push = readPush(event);
  const scope = self.registration.scope;
  const image = push.image ? new URL(push.image, scope).href : undefined;
  event.waitUntil(
    self.registration.showNotification(push.title || 'camera.ui', {
      body: push.body,
      tag: push.tag || undefined,
      renotify: Boolean(push.tag) && !push.silent,
      silent: Boolean(push.silent),
      icon: image ?? new URL('pwa/pwa-192x192.png', scope).href,
      image,
      data: { url: push.url || '/notifications' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(openApp(event.notification.data?.url || '/'));
});

function readPush(event) {
  try {
    return event.data?.json() ?? {};
  } catch {
    return { title: event.data?.text() };
  }
}

async function openApp(path) {
  const scope = self.registration.scope;
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const open = windows.find((client) => client.url.startsWith(scope));
  if (!open) return self.clients.openWindow(new URL(path.replace(/^\//, ''), scope).href);
  await open.focus();
  open.postMessage({ type: 'web-push:open', url: path });
}
