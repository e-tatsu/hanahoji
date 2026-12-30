"use strict";
/* オフライン対応と更新の管理。
   つながる時は毎回サーバーに最新版を確認し、オフラインや通信が遅い時だけ保存済みの版を使う。
   ゲームを更新する時に、このファイルを書き換える必要はない。 */
const CACHE = "hanahoji-v1";
const PAGE = "./";
const FILES = [PAGE, "manifest.webmanifest", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png"];
const WAIT = 3000; // 通信をこれだけ待っても返事がなければ保存済みの版を使う（ミリ秒）

const abs = f => new URL(f, self.registration.scope).href;

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(FILES.map(f => new Request(abs(f), { cache: "reload" })));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    // 同じ github.io にある別サイトの保存データには触らない
    for (const k of await caches.keys()) if (k.startsWith("hanahoji-") && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  let url = e.request.url.split(/[?#]/)[0];
  if (url === abs("index.html")) url = abs(PAGE);
  if (!FILES.some(f => abs(f) === url)) return;

  const network = (async () => {
    const res = await fetch(url, { cache: "no-cache" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    await (await caches.open(CACHE)).put(url, res.clone());
    return res;
  })();
  e.waitUntil(network.catch(() => {})); // 保存済みの版で始めても、次回のための更新は続ける

  e.respondWith((async () => {
    const timeout = new Promise((_, ng) => setTimeout(ng, WAIT));
    try { return await Promise.race([network, timeout]); }
    catch (err) {
      const saved = await (await caches.open(CACHE)).match(url);
      return saved || network;
    }
  })());
});
