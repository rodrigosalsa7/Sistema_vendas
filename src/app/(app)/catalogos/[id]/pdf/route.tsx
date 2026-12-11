import { Image, Text, View } from "@react-pdf/renderer";
import { NextResponse } from "next/server";
import { urlFotoProduto } from "@/lib/arquivos";
import { contextoComEmpresa } from "@/lib/contexto";
import { dataCurta, hojeSP } from "@/lib/dominio";
import { formatarCentavos, nomeArquivoDocumento } from "@/lib/formatacao";
import { DocumentoPdf, FUNDO, LINHA, SUAVE, TINTA, carregarEmpresaPdf, estilos, respostaPdf } from "@/lib/pdf/base";
import { supabaseServidor } from "@/lib/supabase/server";

const SEM_CATEGORIA = "Outros";

/** Catálogo em PDF: grade de 3 colunas com foto, nome, código e preço, agrupado por categoria. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await contextoComEmpresa();
  const supabase = await supabaseServidor();
  const { data: c } = await supabase
    .from("catalogo")
    .select("id, nome, subtitulo, mostrar_precos, mostrar_codigos, produto_ids")
    .eq("id", id)
    .eq("empresa_id", ctx.empresa.id)
    .is("arquivado_em", null)
    .maybeSingle();
  if (!c) return new NextResponse("Catálogo não encontrado.", { status: 404 });
  const empresa = await carregarEmpresaPdf(ctx.empresa.id);
  if (!empresa) return new NextResponse("Empresa não encontrada.", { status: 404 });

  const ids = c.produto_ids as string[];
  const { data } = ids.length
    ? await supabase.from("produto").select("id, codigo, nome, categoria, descricao, preco_centavos, foto_path").in("id", ids).eq("ativo", true).is("arquivado_em", null)
    : { data: [] };
  const produtos = (data ?? []).sort((a, b) => (a.categoria ?? "~").localeCompare(b.categoria ?? "~", "pt-BR") || a.nome.localeCompare(b.nome, "pt-BR"));

  const grupos = new Map<string, typeof produtos>();
  for (const p of produtos) {
    const k = p.categoria?.trim() || SEM_CATEGORIA;
    grupos.set(k, [...(grupos.get(k) ?? []), p]);
  }
  const comTitulos = grupos.size > 1;
  const cor = empresa.cor_primaria || TINTA;

  const documento = (
    <DocumentoPdf titulo={`Catálogo ${c.nome}`} empresa={empresa} rodape={`${c.nome} · ${c.mostrar_precos ? `preços de ${dataCurta(hojeSP())}, sujeitos a disponibilidade` : `gerado em ${dataCurta(hojeSP())}`}`}>
      <View style={{ marginBottom: 14 }}>
        <Text style={[estilos.titulo, { fontSize: 22, color: cor }]}>{c.nome}</Text>
        {c.subtitulo && <Text style={[estilos.subtitulo, { fontSize: 10.5 }]}>{c.subtitulo}</Text>}
      </View>

      {produtos.length === 0 && <Text style={estilos.suave}>Nenhum produto disponível neste catálogo.</Text>}

      {[...grupos.entries()].map(([categoria, itens]) => (
        <View key={categoria} style={{ marginBottom: 8 }}>
          {comTitulos && (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8, marginTop: 4 }} minPresenceAhead={180}>
              <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 11, color: cor, textTransform: "uppercase", letterSpacing: 1 }}>{categoria}</Text>
              <View style={{ flex: 1, height: 0.5, backgroundColor: LINHA }} />
            </View>
          )}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {itens.map((p) => {
              const foto = urlFotoProduto(p.foto_path);
              return (
                <View key={p.id} wrap={false} style={{ width: "31.8%", borderWidth: 0.5, borderColor: LINHA, borderRadius: 6, overflow: "hidden" }}>
                  <View style={{ height: 160, backgroundColor: FUNDO, alignItems: "center", justifyContent: "center" }}>
                    {/* eslint-disable-next-line jsx-a11y/alt-text */}
                    {foto ? <Image src={foto} style={{ width: "100%", height: 160, objectFit: "cover" }} /> : <Text style={{ fontSize: 8, color: SUAVE }}>sem foto</Text>}
                  </View>
                  <View style={{ padding: 7, gap: 2 }}>
                    <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 9.5, lineHeight: 1.25 }}>{p.nome}</Text>
                    {p.descricao && <Text style={{ fontSize: 7.5, color: SUAVE, lineHeight: 1.3 }}>{p.descricao.length > 110 ? `${p.descricao.slice(0, 108)}…` : p.descricao}</Text>}
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginTop: 3 }}>
                      <Text style={{ fontFamily: "Courier", fontSize: 8, color: SUAVE }}>{c.mostrar_codigos ? p.codigo : ""}</Text>
                      {c.mostrar_precos && <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 11, color: cor }}>{formatarCentavos(p.preco_centavos)}</Text>}
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      ))}

      {(empresa.telefone || empresa.instagram || empresa.chave_pix) && (
        <View style={[estilos.caixa, { marginTop: 12 }]} wrap={false}>
          <Text style={estilos.negrito}>Gostou de alguma peça?</Text>
          <Text style={estilos.suave}>
            {[empresa.telefone && "Chame no WhatsApp informando o código", empresa.instagram && `siga @${empresa.instagram.replace(/^@/, "")}`, empresa.chave_pix && `Pix: ${empresa.chave_pix}`].filter(Boolean).join(" · ")}
          </Text>
        </View>
      )}
    </DocumentoPdf>
  );

  const baixar = new URL(req.url).searchParams.has("baixar");
  return respostaPdf(documento, nomeArquivoDocumento("Catálogo", c.nome), baixar);
}
