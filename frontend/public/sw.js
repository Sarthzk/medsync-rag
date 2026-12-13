// MedSync service worker: shows reminder notifications and opens the app when one is tapped.
// It caches nothing, so no health data is ever stored by the worker.
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { /* plain-text push */ }
  event.waitUntil(
    self.registration.showNotification(data.title || "MedSync", {
      body: data.body || "",
      data: { url: data.url || "/medications" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => "focus" in c);
      return open ? open.navigate(url).then((c) => c && c.focus()) : self.clients.openWindow(url);
    })
  );
});
