"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { criarProduto, salvarProduto } from "./acoes";
import { Campo } from "@/components/campo";
import { CampoDinheiro } from "@/components/comum/campo-dinheiro";
import { EnviarFoto } from "@/components/comum/enviar-foto";
import { useFormularioSujo } from "@/components/comum/sujo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { formatarCentavos } from "@/lib/formatacao";
import { esquemaProduto, type ProdutoDados, type ProdutoEntrada } from "@/lib/validacao";

export interface ProdutoFormulario {
  id: string;
  codigo: string;
  nome: string;
  categoria: string | null;
  descricao: string | null;
  preco_centavos: number;
  custo_centavos: number | null;
  estoque_minimo: number;
  foto_path: string | null;
  ativo: boolean;
}

interface Props {
  produto: ProdutoFormulario | null;
  empresaId: string;
  fotoUrl: string | null;
  categorias: string[];
  verCusto: boolean;
  aoSalvar: (p: { id: string; codigo: string }) => void;
  aoCancelar?: () => void;
}

function iniciais(p: ProdutoFormulario | null): ProdutoEntrada {
  return {
    codigo: p?.codigo ?? "",
    nome: p?.nome ?? "",
    categoria: p?.categoria ?? "",
    descricao: p?.descricao ?? "",
    preco_centavos: p?.preco_centavos ?? (null as unknown as number),
    custo_centavos: p?.custo_centavos ?? null,
    estoque_inicial: 0,
    estoque_minimo: p?.estoque_minimo ?? 1,
    foto_path: p?.foto_path ?? null,
    ativo: p?.ativo ?? true,
  };
}

/** Margem sobre o preço de venda, ex.: custo 60, preço 100 → 40%. */
function margem(preco: number | null, custo: number | null) {
  if (!preco || custo === null || custo === undefined) return null;
  return Math.round(((preco - custo) / preco) * 1000) / 10;
}

export function FormularioProduto({ produto, empresaId, fotoUrl, categorias, verCusto, aoSalvar, aoCancelar }: Props) {
  const form = useForm<ProdutoEntrada, unknown, ProdutoDados>({ resolver: zodResolver(esquemaProduto), defaultValues: iniciais(produto), mode: "onTouched" });
  const { register, control, formState, setError, setFocus, getValues, reset, setValue } = form;
  const erros = formState.errors;
  useFormularioSujo(formState.isDirty);
  const [preco, custo] = useWatch({ control, name: ["preco_centavos", "custo_centavos"] });
  const m = margem(preco, custo);

  const salvar = form.handleSubmit(
    async (dados) => {
      const r = produto ? await salvarProduto(produto.id, getValues()) : await criarProduto(getValues());
      if (!r.ok) {
        Object.entries(r.campos ?? {}).forEach(([c, msg]) => setError(c as keyof ProdutoEntrada, { message: msg }));
        return void toast.error(r.erro);
      }
      reset({ ...getValues(), codigo: r.dados?.codigo ?? dados.codigo });
      toast.success(r.mensagem);
      aoSalvar(r.dados!);
    },
    (e) => {
      const primeiro = Object.keys(e)[0] as keyof ProdutoEntrada | undefined;
      if (primeiro && primeiro !== "foto_path" && primeiro !== "ativo") setFocus(primeiro);
      toast.error("Confira os campos destacados.");
    },
  );

  const erro = (c: keyof ProdutoEntrada) => erros[c]?.message;
  const inv = (c: keyof ProdutoEntrada) => (erros[c] ? true : undefined);
  const numero = { setValueAs: (v: string) => (v === "" ? Number.NaN : Number(v)) };

  return (
    <form onSubmit={salvar} noValidate className="grid gap-5">
      <EnviarFoto
        bucket="produtos"
        pasta={empresaId}
        prefixo={`produto-${produto?.id ?? "novo"}`}
        previa={fotoUrl}
        rotulo="Foto"
        aoEnviar={(c) => setValue("foto_path", c, { shouldDirty: true })}
      />

      <div className="grid gap-4 sm:grid-cols-[9rem_1fr]">
        <Campo id="codigo" rotulo="Código" erro={erro("codigo")} dica={produto ? undefined : "Em branco: o próximo número."}>
          <Input id="codigo" className="codigo uppercase" placeholder="Automático" autoComplete="off" aria-invalid={inv("codigo")} {...register("codigo")} />
        </Campo>
        <Campo id="nome" rotulo="Nome do produto" erro={erro("nome")}>
          <Input id="nome" autoComplete="off" placeholder="Ex.: Brinco argola dourada" aria-invalid={inv("nome")} {...register("nome")} />
        </Campo>
      </div>

      <Campo id="categoria" rotulo="Categoria" opcional dica="Ajuda a filtrar e a montar catálogos.">
        <Input id="categoria" list="categorias-produto" autoComplete="off" placeholder="Ex.: Brincos" {...register("categoria")} />
        <datalist id="categorias-produto">
          {categorias.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </Campo>

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo id="preco" rotulo="Preço de venda" erro={erro("preco_centavos")}>
          <Controller control={control} name="preco_centavos" render={({ field }) => <CampoDinheiro id="preco" valor={field.value ?? null} aoMudar={(v) => field.onChange(v ?? Number.NaN)} onBlur={field.onBlur} aria-invalid={inv("preco_centavos")} />} />
        </Campo>
        {verCusto && (
          <Campo id="custo" rotulo="Custo (quanto você paga)" opcional erro={erro("custo_centavos")} dica={m !== null ? `Margem de ${m.toLocaleString("pt-BR")}% · lucro de ${formatarCentavos((preco ?? 0) - (custo ?? 0))} por unidade` : "Só Administrador, Gerente, Estoque e Financeiro veem."}>
            <Controller control={control} name="custo_centavos" render={({ field }) => <CampoDinheiro id="custo" valor={field.value ?? null} aoMudar={field.onChange} onBlur={field.onBlur} />} />
          </Campo>
        )}
      </div>

      <div className="grid grid-cols-2 gap-4">
        {!produto && (
          <Campo id="estoque_inicial" rotulo="Estoque inicial" erro={erro("estoque_inicial")} dica="Quantas unidades você tem agora.">
            <Input id="estoque_inicial" type="number" inputMode="numeric" min={0} className="numeros" aria-invalid={inv("estoque_inicial")} {...register("estoque_inicial", numero)} />
          </Campo>
        )}
        <Campo id="estoque_minimo" rotulo="Estoque mínimo" erro={erro("estoque_minimo")} dica="Avisa quando chegar nesse número.">
          <Input id="estoque_minimo" type="number" inputMode="numeric" min={0} className="numeros" aria-invalid={inv("estoque_minimo")} {...register("estoque_minimo", numero)} />
        </Campo>
      </div>

      <Campo id="descricao" rotulo="Descrição" opcional dica="Aparece no catálogo. Material, tamanho, cor…">
        <Textarea id="descricao" rows={3} {...register("descricao")} />
      </Campo>

      {produto && (
        <Controller
          control={control}
          name="ativo"
          render={({ field }) => (
            <label htmlFor="ativo" className="flex items-start gap-3 rounded-xl border border-border bg-card p-4">
              <Switch id="ativo" checked={field.value} onCheckedChange={field.onChange} className="mt-0.5" />
              <span className="space-y-0.5 text-sm">
                <span className="block font-medium">Produto ativo</span>
                <span className="block text-muted-foreground">Desligado, some do balcão e dos catálogos, mas o histórico continua.</span>
              </span>
            </label>
          )}
        />
      )}

      <div className="flex flex-wrap justify-end gap-2">
        {aoCancelar && (
          <Button type="button" variant="outline" onClick={aoCancelar}>
            Cancelar
          </Button>
        )}
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? "Salvando…" : produto ? "Salvar alterações" : "Cadastrar produto"}
        </Button>
      </div>
    </form>
  );
}
