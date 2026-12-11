/* VendaFácil — service worker.
 * - Arquivos estáticos (JS, CSS, fontes, ícones): guardados para abrir mais rápido.
 * - Consulta offline: as páginas de consulta já visitadas (início, produtos, clientes, vendas, orçamentos)
 *   são guardadas a cada visita com internet. Sem internet, abre a última cópia, com um aviso no topo.
 *   Nada é editado offline.
 * - Ao sair (ou quando a sessão expira e o app cai no /entrar), as páginas guardadas são apagadas.
 * - Ao ativar, apaga os caches da versão antiga do app (0.x), para ninguém ficar preso nela.
 */
const ESTATICOS = "vf-estaticos-v1";
const PAGINAS = "vf-paginas-v1";
const MAX_PAGINAS = 80;
const CONSULTA = /^\/(inicio|produtos(\/[0-9a-f-]{36})?|clientes(\/[0-9a-f-]{36})?|vendas(\/[0-9a-f-]{36})?|orcamentos(\/[0-9a-f-]{36})?|receber)$/;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n !== ESTATICOS && n !== PAGINAS).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "limpar-paginas") event.waitUntil(caches.delete(PAGINAS));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.open(ESTATICOS).then(async (cache) => {
        const salvo = await cache.match(request);
        if (salvo) return salvo;
        const resposta = await fetch(request);
        if (resposta.ok) cache.put(request, resposta.clone());
        return resposta;
      }),
    );
    return;
  }

  if (request.mode !== "navigate") return;

  if (url.pathname === "/entrar") {
    event.waitUntil(caches.delete(PAGINAS));
    return;
  }

  if (!CONSULTA.test(url.pathname)) {
    event.respondWith(fetch(request).catch(() => caches.match("/offline").then((r) => r ?? Response.error())));
    return;
  }

  event.respondWith(
    fetch(request)
      .then((resposta) => {
        const destino = new URL(resposta.url || request.url);
        if (destino.pathname === "/entrar") {
          event.waitUntil(caches.delete(PAGINAS));
        } else if (resposta.ok && !resposta.redirected) {
          event.waitUntil(guardar(request, resposta.clone()));
        }
        return resposta;
      })
      .catch(async () => {
        const salvo = await caches.open(PAGINAS).then((c) => c.match(request, { ignoreSearch: false }));
        if (salvo) return comAviso(salvo);
        return (await caches.match("/offline")) ?? Response.error();
      }),
  );
});

async function guardar(request, resposta) {
  const cache = await caches.open(PAGINAS);
  const corpo = await resposta.blob();
  const cabecalhos = new Headers(resposta.headers);
  cabecalhos.set("x-vf-salvo-em", new Date().toISOString());
  await cache.put(request, new Response(corpo, { status: 200, headers: cabecalhos }));
  const chaves = await cache.keys();
  for (const antiga of chaves.slice(0, Math.max(0, chaves.length - MAX_PAGINAS))) await cache.delete(antiga);
}

async function comAviso(resposta) {
  const html = await resposta.text();
  const salvoEm = resposta.headers.get("x-vf-salvo-em");
  const quando = salvoEm
    ? new Date(salvoEm).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })
    : "";
  const aviso =
    '<div role="status" style="position:sticky;top:0;z-index:100;background:#0e1726;color:#fff;font:500 13px/1.4 system-ui,sans-serif;padding:8px 16px;text-align:center">' +
    `Sem internet: cópia salva${quando ? ` em ${quando}` : ""}. Só consulta; alterações precisam de conexão.</div>`;
  const comBanner = html.replace(/<body([^>]*)>/i, (m) => `${m}${aviso}`);
  const cabecalhos = new Headers(resposta.headers);
  cabecalhos.delete("content-length");
  return new Response(comBanner, { status: 200, headers: cabecalhos });
}
