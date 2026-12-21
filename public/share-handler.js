/* Alchemy "Delen → Alchemy": loaded into the PWA service worker (importScripts).
   Bestanden die je deelt (Renpho-screenshot of -export) blijven alleen op dit toestel,
   in een tijdelijke inbox, tot de app ze ophaalt. */
const SHARE_INBOX = 'alchemy-share-inbox';

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'POST' || url.pathname !== '/share-target') return;
  event.respondWith((async () => {
    try {
      const form = await event.request.formData();
      const files = form.getAll('files').filter((f) => f && typeof f === 'object' && 'arrayBuffer' in f);
      const cache = await caches.open(SHARE_INBOX);
      for (const key of await cache.keys()) await cache.delete(key);
      let i = 0;
      for (const file of files.slice(0, 5)) {
        await cache.put(`/share-inbox/${Date.now()}-${i++}`, new Response(file, {
          headers: { 'content-type': file.type || 'application/octet-stream', 'x-file-name': encodeURIComponent(file.name || 'gedeeld') },
        }));
      }
      return Response.redirect('/?open=weegschaal', 303);
    } catch (e) {
      return Response.redirect('/?open=weegschaal&share=failed', 303);
    }
  })());
});
