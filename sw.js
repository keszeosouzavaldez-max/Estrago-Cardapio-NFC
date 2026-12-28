/* Es.trago Bar · Cardápio da mesa
   Service worker do web app instalável (GitHub Pages, raiz do repo).
   Guarda o app shell em cache para abrir em tela cheia e funcionar
   sem rede. Não toca no localStorage: o estado de cada mesa
   (pessoas, pedidos, chamada de garçom) continua guardado por mesa. */
"use strict";

var CACHE = "estrago-cardapio-v1";
var APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png",
  "./apple-touch-icon.png",
  "./assets/favicon.svg",
  "./assets/favicon-32.png",
  "./assets/favicon-16.png",
  "./assets/apple-touch-icon.png",
  "./assets/manifest.webmanifest",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/icon-maskable-512.png"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE)
      .then(function (cache) {
        /* Um arquivo faltando não pode derrubar a instalação inteira. */
        return Promise.all(APP_SHELL.map(function (url) {
          return cache.add(url).catch(function () { /* segue sem ele */ });
        }));
      })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (nomes) {
        return Promise.all(nomes.map(function (nome) {
          return nome === CACHE ? null : caches.delete(nome);
        }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;

  var url = new URL(req.url);

  /* Navegação (inclusive ?mesa=NN da tag): rede primeiro para nunca
     prender versão velha; sem rede, cai para o shell em cache e a
     página lê a mesa do endereço e o estado do localStorage. */
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then(function (resp) {
          var copia = resp.clone();
          caches.open(CACHE).then(function (cache) {
            cache.put("./index.html", copia);
          });
          return resp;
        })
        .catch(function () {
          return caches.match("./index.html", { ignoreSearch: true })
            .then(function (hit) { return hit || caches.match("./"); });
        })
    );
    return;
  }

  /* Fontes do Google: cache primeiro, atualiza em segundo plano. */
  if (url.hostname === "fonts.googleapis.com" ||
      url.hostname === "fonts.gstatic.com") {
    event.respondWith(
      caches.open(CACHE).then(function (cache) {
        return cache.match(req).then(function (hit) {
          var rede = fetch(req).then(function (resp) {
            if (resp && (resp.ok || resp.type === "opaque")) {
              cache.put(req, resp.clone());
            }
            return resp;
          }).catch(function () { return hit; });
          return hit || rede;
        });
      })
    );
    return;
  }

  /* Mesmo domínio (ícones, manifest, imagens): cache primeiro,
     revalida em segundo plano para a próxima abertura vir atual. */
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(CACHE).then(function (cache) {
        return cache.match(req, { ignoreSearch: true }).then(function (hit) {
          var rede = fetch(req).then(function (resp) {
            if (resp && resp.ok) cache.put(req, resp.clone());
            return resp;
          }).catch(function () { return hit; });
          return hit || rede;
        });
      })
    );
  }
});
