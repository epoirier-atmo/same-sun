export function start() {
  if (!('serviceWorker' in navigator)) return
  // Files that loaded before the worker was in charge are handed to it by name.
  const tell = () => void navigator.serviceWorker.ready.then((r) => {
    const used = performance.getEntriesByType('resource').map((e) => e.name).filter((u) => u.startsWith(new URL('.', document.baseURI).href))
    r.active?.postMessage({ used: [...new Set(used)] })
  })
  navigator.serviceWorker.register(new URL('sw.js', document.baseURI)).then(tell, () => { /* works without it */ })
  navigator.serviceWorker.addEventListener('controllerchange', tell)
}
