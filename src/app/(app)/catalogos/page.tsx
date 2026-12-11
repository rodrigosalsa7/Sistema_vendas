import { BookImage, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Cabecalho } from "@/components/cabecalho";
import { Vazio } from "@/components/comum/vazio";
import { Button } from "@/components/ui/button";
import { urlFotoProduto } from "@/lib/arquivos";
import { contextoComEmpresa } from "@/lib/contexto";
import { dataCurta, diaSP, pode } from "@/lib/dominio";
import { supabaseServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Catálogos" };

export default async function Catalogos() {
  const ctx = await contextoComEmpresa();
  const supabase = await supabaseServidor();
  const { data } = await supabase
    .from("catalogo")
    .select("id, nome, subtitulo, mostrar_precos, produto_ids, atualizado_em")
    .eq("empresa_id", ctx.empresa.id)
    .is("arquivado_em", null)
    .order("atualizado_em", { ascending: false });
  const catalogos = data ?? [];

  // Capa: as 4 primeiras fotos de cada catálogo.
  const ids = [...new Set(catalogos.flatMap((c) => (c.produto_ids as string[]).slice(0, 12)))];
  const { data: fotos } = ids.length ? await supabase.from("produto").select("id, foto_path").in("id", ids).not("foto_path", "is", null) : { data: [] };
  const foto = new Map((fotos ?? []).map((f) => [f.id, urlFotoProduto(f.foto_path)]));
  const podeEditar = pode.editarCatalogos(ctx);

  return (
    <div className="max-w-5xl">
      <Cabecalho
        titulo="Catálogos"
        descricao="Monte vitrines em PDF com fotos e preços para mandar aos clientes."
        acoes={
          podeEditar && (
            <Button render={<Link href="/catalogos/novo" />}>
              <Plus /> Novo catálogo
            </Button>
          )
        }
      />
      {catalogos.length === 0 ? (
        <Vazio titulo="Nenhum catálogo ainda" descricao="Escolha os produtos, e o PDF sai pronto para enviar no WhatsApp ou por e-mail.">
          {podeEditar && (
            <Button render={<Link href="/catalogos/novo" />}>
              <Plus /> Montar catálogo
            </Button>
          )}
        </Vazio>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {catalogos.map((c) => {
            const capas = (c.produto_ids as string[]).map((id) => foto.get(id)).filter(Boolean).slice(0, 4) as string[];
            return (
              <li key={c.id}>
                <Link href={`/catalogos/${c.id}`} className="group block overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-foreground/25">
                  <div className="grid aspect-[16/10] grid-cols-2 grid-rows-2 gap-0.5 bg-muted">
                    {capas.length === 0 ? (
                      <div className="col-span-2 row-span-2 grid place-items-center text-muted-foreground/60">
                        <BookImage className="size-8" />
                      </div>
                    ) : (
                      capas.map((src, i) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={i} src={src} alt="" loading="lazy" className={capas.length === 1 ? "col-span-2 row-span-2 size-full object-cover" : capas.length === 2 ? "row-span-2 size-full object-cover" : capas.length === 3 && i === 0 ? "row-span-2 size-full object-cover" : "size-full object-cover"} />
                      ))
                    )}
                  </div>
                  <div className="p-4">
                    <p className="truncate font-semibold">{c.nome}</p>
                    {c.subtitulo && <p className="truncate text-sm text-muted-foreground">{c.subtitulo}</p>}
                    <p className="mt-2 text-xs text-muted-foreground">
                      {(c.produto_ids as string[]).length} produtos · {c.mostrar_precos ? "com preços" : "sem preços"} · atualizado em {dataCurta(diaSP(c.atualizado_em))}
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
