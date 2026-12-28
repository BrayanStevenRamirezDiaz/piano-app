// Lo carga el service worker. Recibe el archivo que se comparte con la app desde Android,
// lo deja guardado en el propio celular y abre la app. No se envía a ningún servidor.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'POST' || !url.pathname.endsWith('/compartir')) return;
  event.respondWith(
    (async () => {
      try {
        const file = (await event.request.formData()).get('archivo');
        if (file && typeof file !== 'string') {
          const cache = await caches.open('piano-compartido');
          await cache.put('compartido', new Response(file, { headers: { 'x-nombre': encodeURIComponent(file.name) } }));
        }
      } catch (cause) {
        console.error(cause);
      }
      return Response.redirect('./?compartido', 303);
    })(),
  );
});
