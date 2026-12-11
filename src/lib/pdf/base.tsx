import "server-only";

import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { urlLogo } from "@/lib/contexto";
import { disposicaoArquivo, formatarCnpj, formatarTelefone } from "@/lib/formatacao";
import { supabaseServidor } from "@/lib/supabase/server";

/** Dados da empresa que aparecem no cabeçalho e rodapé dos documentos. O nome do app nunca aparece. */
export interface EmpresaPdf {
  nome_fantasia: string;
  razao_social: string;
  cnpj: string | null;
  telefone: string | null;
  email: string | null;
  instagram: string | null;
  logradouro: string | null;
  numero: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  cor_primaria: string;
  logo_url: string | null;
  chave_pix: string | null;
  condicoes_orcamento: string | null;
  politica_troca: string | null;
  responsavel_nome: string | null;
  responsavel_cpf: string | null;
}

export async function carregarEmpresaPdf(empresaId: string): Promise<EmpresaPdf | null> {
  const supabase = await supabaseServidor();
  const { data } = await supabase
    .from("empresa")
    .select("nome_fantasia, razao_social, cnpj, telefone, email, instagram, logradouro, numero, bairro, cidade, uf, cor_primaria, logo_path, chave_pix, condicoes_orcamento, politica_troca, responsavel_nome, responsavel_cpf")
    .eq("id", empresaId)
    .maybeSingle();
  if (!data) return null;
  const { logo_path, ...resto } = data;
  return { ...resto, logo_url: urlLogo(logo_path) };
}

export const TINTA = "#0e1726";
export const SUAVE = "#5f6b7a";
export const LINHA = "#dfe3ea";
export const FUNDO = "#f3f5f9";

export const estilos = StyleSheet.create({
  pagina: { paddingTop: 36, paddingBottom: 56, paddingHorizontal: 40, fontFamily: "Helvetica", fontSize: 9.5, color: TINTA, lineHeight: 1.4 },
  cabecalho: { flexDirection: "row", alignItems: "center", gap: 14, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: LINHA, marginBottom: 18 },
  logo: { width: 52, height: 52, objectFit: "contain" },
  empresaNome: { fontFamily: "Helvetica-Bold", fontSize: 14, lineHeight: 1.2, marginBottom: 3 },
  empresaInfo: { fontSize: 8, color: SUAVE },
  titulo: { fontFamily: "Helvetica-Bold", fontSize: 16, lineHeight: 1.2, marginBottom: 4 },
  subtitulo: { color: SUAVE, fontSize: 9 },
  secao: { marginTop: 16 },
  secaoTitulo: { fontFamily: "Helvetica-Bold", fontSize: 8, color: SUAVE, textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 6 },
  caixa: { backgroundColor: FUNDO, borderRadius: 6, padding: 10 },
  linha: { flexDirection: "row", paddingVertical: 4, borderBottomWidth: 0.5, borderBottomColor: LINHA },
  negrito: { fontFamily: "Helvetica-Bold" },
  suave: { color: SUAVE },
  direita: { textAlign: "right" },
  rodape: { position: "absolute", bottom: 24, left: 40, right: 40, flexDirection: "row", justifyContent: "space-between", fontSize: 7.5, color: SUAVE, borderTopWidth: 0.5, borderTopColor: LINHA, paddingTop: 6 },
  carimbo: { position: "absolute", top: 14, right: 40, fontFamily: "Helvetica-Bold", fontSize: 8, color: "#b3261e", borderWidth: 1, borderColor: "#b3261e", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 3 },
});

export function enderecoEmpresa(e: EmpresaPdf) {
  return [[e.logradouro, e.numero].filter(Boolean).join(", "), e.bairro, [e.cidade, e.uf].filter(Boolean).join("/")].filter(Boolean).join(" · ");
}

export function Cabecalho({ empresa }: { empresa: EmpresaPdf }) {
  const contato = [formatarTelefone(empresa.telefone), empresa.email, empresa.instagram && `@${empresa.instagram.replace(/^@/, "")}`].filter(Boolean).join(" · ");
  return (
    <View style={estilos.cabecalho} fixed>
      {/* eslint-disable-next-line jsx-a11y/alt-text */}
      {empresa.logo_url && <Image src={empresa.logo_url} style={estilos.logo} />}
      <View style={{ flex: 1 }}>
        <Text style={[estilos.empresaNome, { color: empresa.cor_primaria || TINTA }]}>{empresa.nome_fantasia}</Text>
        {empresa.cnpj && (
          <Text style={estilos.empresaInfo}>
            {empresa.razao_social} · CNPJ {formatarCnpj(empresa.cnpj)}
          </Text>
        )}
        {contato && <Text style={estilos.empresaInfo}>{contato}</Text>}
        {enderecoEmpresa(empresa) && <Text style={estilos.empresaInfo}>{enderecoEmpresa(empresa)}</Text>}
      </View>
    </View>
  );
}

export function Rodape({ texto }: { texto: string }) {
  return (
    <View style={estilos.rodape} fixed>
      <Text>{texto}</Text>
      <Text render={({ pageNumber, totalPages }) => `${pageNumber}/${totalPages}`} />
    </View>
  );
}

export function DocumentoPdf({ titulo, empresa, rodape, carimbo, children, paisagem }: { titulo: string; empresa: EmpresaPdf; rodape: string; carimbo?: string; children: React.ReactNode; paisagem?: boolean }) {
  return (
    <Document title={titulo} author={empresa.nome_fantasia} creator={empresa.nome_fantasia} producer={empresa.nome_fantasia}>
      <Page size="A4" orientation={paisagem ? "landscape" : "portrait"} style={estilos.pagina}>
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: 5, backgroundColor: empresa.cor_primaria || TINTA }} fixed />
        {carimbo && (
          <Text style={estilos.carimbo} fixed>
            {carimbo}
          </Text>
        )}
        <Cabecalho empresa={empresa} />
        {children}
        <Rodape texto={rodape} />
      </Page>
    </Document>
  );
}

/** Gera o PDF e devolve a resposta HTTP, já com nome de arquivo e sem cache. */
export async function respostaPdf(documento: React.ReactElement, nomeArquivo: string, baixar = false) {
  // renderToBuffer espera um <Document>; os nossos componentes devolvem um.
  const buffer = await renderToBuffer(documento as Parameters<typeof renderToBuffer>[0]);
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": disposicaoArquivo(nomeArquivo, baixar),
      "Cache-Control": "private, no-store",
    },
  });
}
