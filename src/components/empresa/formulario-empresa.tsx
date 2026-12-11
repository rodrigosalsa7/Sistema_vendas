"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, Check, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Controller, useForm, useWatch, type UseFormRegisterReturn } from "react-hook-form";
import { toast } from "sonner";
import { salvarEmpresa } from "@/app/(app)/empresas/acoes";
import { Campo } from "@/components/campo";
import { CORES_SUGERIDAS, contrasteComBranco } from "@/components/empresa/cores";
import { EnviarLogo } from "@/components/empresa/enviar-logo";
import { Selecao, UFS } from "@/components/selecao";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { formatarCep, formatarCnpj, formatarCpf, formatarTelefone, somenteDigitos } from "@/lib/formatacao";
import type { Empresa } from "@/lib/tipos";
import { EVENTO_FORMULARIO_SUJO } from "@/lib/eventos";
import { cn } from "@/lib/utils";
import { esquemaEmpresa, type EmpresaDados, type EmpresaEntrada } from "@/lib/validacao";



const SECOES = [
  { id: "identificacao", nome: "Identificação" },
  { id: "contato", nome: "Contato" },
  { id: "endereco", nome: "Endereço" },
  { id: "marca", nome: "Logo e cor" },
  { id: "recibos", nome: "Recibos e Pix" },
  { id: "orcamentos", nome: "Orçamentos" },
  { id: "vendas", nome: "Vendas e estoque" },
];

function valoresIniciais(e: Empresa): EmpresaEntrada {
  return {
    nome_fantasia: e.nome_fantasia,
    razao_social: e.razao_social,
    cnpj: formatarCnpj(e.cnpj),
    telefone: formatarTelefone(e.telefone),
    email: e.email ?? "",
    instagram: e.instagram ? `@${e.instagram}` : "",
    cep: formatarCep(e.cep),
    logradouro: e.logradouro ?? "",
    numero: e.numero ?? "",
    complemento: e.complemento ?? "",
    bairro: e.bairro ?? "",
    cidade: e.cidade ?? "",
    uf: e.uf ?? "",
    cor_primaria: e.cor_primaria.toUpperCase(),
    responsavel_nome: e.responsavel_nome ?? "",
    responsavel_cpf: formatarCpf(e.responsavel_cpf),
    chave_pix: e.chave_pix ?? "",
    condicoes_orcamento: e.condicoes_orcamento ?? "",
    validade_orcamento_dias: String(e.validade_orcamento_dias),
    politica_troca: e.politica_troca ?? "",
    dias_produto_parado: String(e.dias_produto_parado ?? 60),
    vender_sem_estoque: Boolean(e.vender_sem_estoque),
  };
}

function Secao({ id, titulo, descricao, children }: { id: string; titulo: string; descricao?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-border py-7 first:border-t-0 first:pt-0 md:grid md:grid-cols-[14rem_1fr] md:gap-8">
      <div className="mb-4 space-y-1 md:mb-0">
        <h2 className="font-semibold">{titulo}</h2>
        {descricao && <p className="text-sm text-muted-foreground">{descricao}</p>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

export function FormularioEmpresa({ empresa, logoUrl }: { empresa: Empresa; logoUrl: string | null }) {
  const router = useRouter();
  const [buscandoCep, setBuscandoCep] = useState(false);
  const form = useForm<EmpresaEntrada, unknown, EmpresaDados>({
    resolver: zodResolver(esquemaEmpresa),
    defaultValues: valoresIniciais(empresa),
    mode: "onTouched",
  });
  const { register, formState, setValue, setError, setFocus, reset, getValues, control } = form;
  const erros = formState.errors;
  const cor = useWatch({ control, name: "cor_primaria" });
  const nome = useWatch({ control, name: "nome_fantasia" });
  const contraste = contrasteComBranco(cor);

  // Esconde o botão (+) enquanto houver alterações sem salvar e avisa antes de sair.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(EVENTO_FORMULARIO_SUJO, { detail: formState.isDirty }));
    if (!formState.isDirty) return;
    const aviso = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [formState.isDirty]);
  useEffect(() => () => void window.dispatchEvent(new CustomEvent(EVENTO_FORMULARIO_SUJO, { detail: false })), []);

  const comMascara = (campo: keyof EmpresaEntrada, mascara: (v: string) => string): UseFormRegisterReturn => {
    const r = register(campo);
    return { ...r, onChange: async (e) => { e.target.value = mascara(e.target.value); return r.onChange(e); } };
  };

  const buscarCep = async () => {
    const cep = somenteDigitos(getValues("cep"));
    if (cep.length !== 8) return;
    setBuscandoCep(true);
    try {
      const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const d = (await r.json()) as { erro?: boolean; logradouro?: string; bairro?: string; localidade?: string; uf?: string };
      if (d.erro) return void setError("cep", { message: "CEP não encontrado. Preencha o endereço à mão." });
      const opcoes = { shouldDirty: true, shouldValidate: true };
      if (d.logradouro) setValue("logradouro", d.logradouro, opcoes);
      if (d.bairro) setValue("bairro", d.bairro, opcoes);
      if (d.localidade) setValue("cidade", d.localidade, opcoes);
      if (d.uf) setValue("uf", d.uf, opcoes);
      setFocus("numero");
    } catch {
      toast.error("Não consegui buscar o CEP agora. Preencha o endereço à mão.");
    } finally {
      setBuscandoCep(false);
    }
  };

  const salvar = form.handleSubmit(
    async () => {
      const r = await salvarEmpresa(empresa.id, getValues());
      if (!r.ok) {
        Object.entries(r.campos ?? {}).forEach(([campo, mensagem]) => setError(campo as keyof EmpresaEntrada, { message: mensagem }));
        return void toast.error(r.erro);
      }
      reset(getValues());
      toast.success(r.mensagem);
      router.refresh();
    },
    (e) => {
      const primeiro = Object.keys(e)[0] as keyof EmpresaEntrada | undefined;
      if (primeiro) setFocus(primeiro);
      toast.error("Confira os campos destacados.");
    },
  );

  const erro = (c: keyof EmpresaEntrada) => erros[c]?.message;
  const invalido = (c: keyof EmpresaEntrada) => (erros[c] ? true : undefined);

  return (
    <form onSubmit={salvar} noValidate className="pb-24">
      <nav aria-label="Seções" className="mb-6 flex flex-wrap gap-2">
        {SECOES.map((s) => (
          <a key={s.id} href={`#${s.id}`} className="inline-flex h-9 items-center rounded-full border border-border bg-card px-3.5 text-sm text-muted-foreground hover:text-foreground">
            {s.nome}
          </a>
        ))}
      </nav>

      <Secao id="identificacao" titulo="Identificação" descricao="Aparece no cabeçalho dos orçamentos e recibos.">
        <Campo id="nome_fantasia" rotulo="Nome da empresa" erro={erro("nome_fantasia")}>
          <Input id="nome_fantasia" aria-invalid={invalido("nome_fantasia")} {...register("nome_fantasia")} />
        </Campo>
        <Campo id="razao_social" rotulo="Razão social" erro={erro("razao_social")}>
          <Input id="razao_social" aria-invalid={invalido("razao_social")} {...register("razao_social")} />
        </Campo>
        <Campo id="cnpj" rotulo="CNPJ" erro={erro("cnpj")} opcional>
          <Input id="cnpj" inputMode="numeric" placeholder="00.000.000/0000-00" aria-invalid={invalido("cnpj")} {...comMascara("cnpj", formatarCnpj)} />
        </Campo>
      </Secao>

      <Secao id="contato" titulo="Contato">
        <Campo id="telefone" rotulo="Telefone / WhatsApp" erro={erro("telefone")} opcional>
          <Input id="telefone" type="tel" inputMode="tel" placeholder="(11) 91234-5678" aria-invalid={invalido("telefone")} {...comMascara("telefone", formatarTelefone)} />
        </Campo>
        <Campo id="email" rotulo="E-mail" erro={erro("email")} opcional>
          <Input id="email" type="email" inputMode="email" autoCapitalize="none" aria-invalid={invalido("email")} {...register("email")} />
        </Campo>
        <Campo id="instagram" rotulo="Instagram" erro={erro("instagram")} opcional>
          <Input id="instagram" autoCapitalize="none" placeholder="@sualoja" {...register("instagram")} />
        </Campo>
      </Secao>

      <Secao id="endereco" titulo="Endereço" descricao="Digite o CEP e o resto é preenchido sozinho.">
        <Campo id="cep" rotulo="CEP" erro={erro("cep")} opcional>
          <div className="relative">
            <Input id="cep" inputMode="numeric" placeholder="00000-000" aria-invalid={invalido("cep")} {...comMascara("cep", formatarCep)} onBlur={(e) => { void register("cep").onBlur(e); void buscarCep(); }} />
            {buscandoCep && <LoaderCircle className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
          </div>
        </Campo>
        <Campo id="logradouro" rotulo="Rua / avenida" className="sm:col-span-2">
          <Input id="logradouro" autoComplete="address-line1" {...register("logradouro")} />
        </Campo>
        <div className="grid grid-cols-[6rem_1fr] gap-4 sm:col-span-2 sm:grid-cols-[8rem_1fr]">
          <Campo id="numero" rotulo="Número">
            <Input id="numero" inputMode="numeric" {...register("numero")} />
          </Campo>
          <Campo id="complemento" rotulo="Complemento" opcional>
            <Input id="complemento" {...register("complemento")} />
          </Campo>
        </div>
        <Campo id="bairro" rotulo="Bairro">
          <Input id="bairro" {...register("bairro")} />
        </Campo>
        <div className="grid grid-cols-[1fr_6rem] gap-4">
          <Campo id="cidade" rotulo="Cidade">
            <Input id="cidade" {...register("cidade")} />
          </Campo>
          <Campo id="uf" rotulo="UF" erro={erro("uf")}>
            <Selecao id="uf" {...register("uf")}>
              <option value="">—</option>
              {UFS.map((uf) => (
                <option key={uf}>{uf}</option>
              ))}
            </Selecao>
          </Campo>
        </div>
      </Secao>

      <Secao id="marca" titulo="Logo e cor" descricao="A cor aparece nos botões do app e nos PDFs desta empresa.">
        <div className="sm:col-span-2">
          <EnviarLogo empresaId={empresa.id} nome={nome} cor={cor} logoUrl={logoUrl} />
        </div>
        <fieldset className="space-y-3 sm:col-span-2">
          <legend className="mb-2 text-sm font-medium">Cor principal</legend>
          <div className="flex flex-wrap gap-2.5">
            {CORES_SUGERIDAS.map((c) => (
              <button
                key={c.valor}
                type="button"
                title={c.nome}
                aria-label={c.nome}
                aria-pressed={cor.toUpperCase() === c.valor}
                onClick={() => setValue("cor_primaria", c.valor, { shouldDirty: true, shouldValidate: true })}
                className={cn("grid size-11 place-items-center rounded-full ring-offset-2 ring-offset-background", cor.toUpperCase() === c.valor && "ring-2 ring-foreground")}
                style={{ background: c.valor }}
              >
                {cor.toUpperCase() === c.valor && <Check className="size-5 text-white" />}
              </button>
            ))}
            <label className="relative grid size-11 cursor-pointer place-items-center overflow-hidden rounded-full border border-dashed border-input text-xs text-muted-foreground" title="Outra cor">
              <span aria-hidden>+</span>
              <input type="color" value={cor} onChange={(e) => setValue("cor_primaria", e.target.value.toUpperCase(), { shouldDirty: true, shouldValidate: true })} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Escolher outra cor" />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex h-10 items-center rounded-lg px-4 text-sm font-medium text-white" style={{ background: cor }}>
              Exemplo de botão
            </span>
            <span className="font-mono text-xs text-muted-foreground">{cor.toUpperCase()}</span>
            {contraste < 4.5 && (
              <span className="flex items-center gap-1 text-xs text-parcial">
                <AlertTriangle className="size-3.5" /> Cor clara demais: texto branco fica difícil de ler.
              </span>
            )}
          </div>
        </fieldset>
      </Secao>

      <Secao id="recibos" titulo="Recibos e Pix" descricao="Quem assina os recibos e a chave que vai nos orçamentos.">
        <Campo id="responsavel_nome" rotulo="Nome completo do responsável" opcional>
          <Input id="responsavel_nome" autoComplete="name" {...register("responsavel_nome")} />
        </Campo>
        <Campo id="responsavel_cpf" rotulo="CPF do responsável" erro={erro("responsavel_cpf")} opcional>
          <Input id="responsavel_cpf" inputMode="numeric" placeholder="000.000.000-00" aria-invalid={invalido("responsavel_cpf")} {...comMascara("responsavel_cpf", formatarCpf)} />
        </Campo>
        <Campo id="chave_pix" rotulo="Chave Pix" dica="CNPJ, e-mail, telefone ou chave aleatória." className="sm:col-span-2" opcional>
          <Input id="chave_pix" autoCapitalize="none" {...register("chave_pix")} />
        </Campo>
      </Secao>

      <Secao id="orcamentos" titulo="Orçamentos" descricao="Validade e condições que saem em cada orçamento novo.">
        <Campo id="validade_orcamento_dias" rotulo="Validade (dias)" erro={erro("validade_orcamento_dias")}>
          <Input id="validade_orcamento_dias" inputMode="numeric" aria-invalid={invalido("validade_orcamento_dias")} {...register("validade_orcamento_dias")} />
        </Campo>
        <Campo id="condicoes_orcamento" rotulo="Condições, reserva e cancelamento" dica="Texto que sai no fim do PDF do orçamento." className="sm:col-span-2" opcional>
          <Textarea id="condicoes_orcamento" rows={5} placeholder="Ex.: Pagamento em até 3x sem juros no cartão. Entrega em até 5 dias úteis após a confirmação…" {...register("condicoes_orcamento")} />
        </Campo>
      </Secao>

      <Secao id="vendas" titulo="Vendas e estoque" descricao="Regras do balcão, da troca e dos alertas de estoque.">
        <Campo id="politica_troca" rotulo="Política de troca" dica="Sai no recibo e no comprovante da venda." className="sm:col-span-2" opcional>
          <Textarea id="politica_troca" rows={3} placeholder="Ex.: Trocas em até 7 dias com a etiqueta e o comprovante. Peças em promoção não têm troca." {...register("politica_troca")} />
        </Campo>
        <Campo id="dias_produto_parado" rotulo="Produto parado após (dias)" erro={erro("dias_produto_parado")} dica="Sem venda nesse prazo, o produto aparece no alerta do início.">
          <Input id="dias_produto_parado" inputMode="numeric" aria-invalid={invalido("dias_produto_parado")} {...register("dias_produto_parado")} />
        </Campo>
        <Controller
          control={control}
          name="vender_sem_estoque"
          render={({ field }) => (
            <label className="flex min-h-11 items-start gap-3 self-end rounded-lg border border-border bg-card px-3 py-2.5 text-sm">
              <Switch checked={Boolean(field.value)} onCheckedChange={(v: boolean) => field.onChange(v)} className="mt-0.5" />
              <span>
                <span className="block font-medium">Permitir vender sem estoque</span>
                <span className="block text-xs text-muted-foreground">Útil para encomendas. O estoque fica negativo até a entrada da mercadoria.</span>
              </span>
            </label>
          )}
        />
      </Secao>

      <div
        className={cn(
          "fixed inset-x-0 z-40 border-t border-border bg-card/95 backdrop-blur transition-transform duration-200",
          "bottom-[calc(4rem+env(safe-area-inset-bottom))] md:bottom-0 md:left-[72px] lg:left-64",
          formState.isDirty ? "translate-y-0" : "pointer-events-none translate-y-[200%]",
        )}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-end gap-2 px-4 py-3 md:px-8">
          <span className="mr-auto text-sm text-muted-foreground">Alterações não salvas</span>
          <Button type="button" variant="ghost" onClick={() => reset()} disabled={formState.isSubmitting}>
            Desfazer
          </Button>
          <Button type="submit" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? "Salvando…" : "Salvar"}
          </Button>
        </div>
      </div>
    </form>
  );
}
