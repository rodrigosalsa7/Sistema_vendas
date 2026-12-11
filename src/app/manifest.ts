import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "VendaFácil",
    short_name: "VendaFácil",
    description: "Vendas, orçamentos, estoque, recebimentos e caixa da sua loja.",
    lang: "pt-BR",
    start_url: "/inicio",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f3f4f1",
    theme_color: "#0e1726",
    icons: [
      { src: "/icons/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Vender", url: "/vender" },
      { name: "Novo orçamento", url: "/orcamentos/novo" },
      { name: "Produtos", url: "/produtos" },
    ],
  };
}
