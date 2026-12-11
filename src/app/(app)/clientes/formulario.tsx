"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { Controller, useForm, type UseFormRegisterReturn } from "react-hook-form";
import { toast } from "sonner";
import { salvarCliente } from "./acoes";
import { Campo } from "@/components/campo";
import { useFormularioSujo } from "@/components/comum/sujo";
import { Selecao, UFS } from "@/components/selecao";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { formatarCep, formatarCpf, formatarTelefone, somenteDigitos } from "@/lib/formatacao";
import { esquemaCliente, type ClienteDados, type ClienteEntrada } from "@/lib/validacao";

export interface ClienteFormulario {
  id: string;
  nome: string;
  cpf: string | null;
  data_nascimento: string | null;
  telefone: string | null;
  email: string | null;
  instagram: string | null;
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  observacoes: string | null;
  consentimento_lgpd: boolean;
}

function iniciais(c: ClienteFormulario | null): ClienteEntrada {
  return {
    nome: c?.nome ?? "",
    cpf: formatarCpf(c?.cpf),
    data_nascimento: c?.data_nascimento ?? "",
    telefone: formatarTelefone(c?.telefone),
    email: c?.email ?? "",
    instagram: c?.instagram ?? "",
    cep: formatarCep(c?.cep),
    logradouro: c?.logradouro ?? "",
    numero: c?.numero ?? "",
    complemento: c?.complemento ?? "",
    bairro: c?.bairro ?? "",
    cidade: c?.cidade ?? "",
    uf: c?.uf ?? "",
    observacoes: c?.observacoes ?? "",
    consentimento_lgpd: c?.consentimento_lgpd ?? false,
  };
}

interface Props {
  cliente: ClienteFormulario | null;
  empresaId?: string;
  /** Formulário curto, dentro de outra tela (ex.: orçamento). */
  compacto?: boolean;
  aoSalvar: (cliente: { id: string; nome: string }) => void;
  aoCancelar?: () => void;
}

export function FormularioCliente({ cliente, compacto, aoSalvar, aoCancelar }: Props) {
  const [buscandoCep, setBuscandoCep] = useState(false);
  const form = useForm<ClienteEntrada, unknown, ClienteDados>({ resolver: zodResolver(esquemaCliente), defaultValues: iniciais(cliente), mode: "onTouched" });
  const { register, formState, setValue, setError, setFocus, getValues, reset, control } = form;
  const erros = formState.errors;
  useFormularioSujo(formState.isDirty && !compacto);

  const comMascara = (campo: keyof ClienteEntrada, mascara: (v: string) => string): UseFormRegisterReturn => {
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
      if (d.erro) return void setError("cep", { message: "CEP não encontrado. Preencha à mão." });
      const o = { shouldDirty: true, shouldValidate: true };
      if (d.logradouro) setValue("logradouro", d.logradouro, o);
      if (d.bairro) setValue("bairro", d.bairro, o);
      if (d.localidade) setValue("cidade", d.localidade, o);
      if (d.uf) setValue("uf", d.uf, o);
      setFocus("numero");
    } catch {
      toast.error("Não consegui buscar o CEP agora. Preencha à mão.");
    } finally {
      setBuscandoCep(false);
    }
  };

  const salvar = form.handleSubmit(
    async () => {
      const r = await salvarCliente(cliente?.id ?? null, getValues());
      if (!r.ok) {
        Object.entries(r.campos ?? {}).forEach(([c, m]) => setError(c as keyof ClienteEntrada, { message: m }));
        return void toast.error(r.erro);
      }
      reset(getValues());
      toast.success(r.mensagem);
      aoSalvar(r.dados!);
    },
    (e) => {
      const primeiro = Object.keys(e)[0] as keyof ClienteEntrada | undefined;
      if (primeiro && primeiro !== "consentimento_lgpd") setFocus(primeiro);
      toast.error("Confira os campos destacados.");
    },
  );

  const erro = (c: keyof ClienteEntrada) => erros[c]?.message;
  const inv = (c: keyof ClienteEntrada) => (erros[c] ? true : undefined);

  return (
    <form onSubmit={salvar} noValidate className="grid gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo id="nome" rotulo="Nome completo" erro={erro("nome")} className="sm:col-span-2">
          <Input id="nome" autoComplete="off" aria-invalid={inv("nome")} {...register("nome")} />
        </Campo>
        <Campo id="cpf" rotulo="CPF" erro={erro("cpf")} opcional dica="Pede só se for emitir nota ou recibo no nome dele.">
          <Input id="cpf" inputMode="numeric" placeholder="000.000.000-00" aria-invalid={inv("cpf")} {...comMascara("cpf", formatarCpf)} />
        </Campo>
        <Campo id="telefone" rotulo="Telefone / WhatsApp" erro={erro("telefone")} opcional>
          <Input id="telefone" type="tel" inputMode="tel" placeholder="(11) 91234-5678" aria-invalid={inv("telefone")} {...comMascara("telefone", formatarTelefone)} />
        </Campo>
        <Campo id="email" rotulo="E-mail" erro={erro("email")} opcional>
          <Input id="email" type="email" inputMode="email" autoCapitalize="none" aria-invalid={inv("email")} {...register("email")} />
        </Campo>
        <Campo id="data_nascimento" rotulo="Data de nascimento" erro={erro("data_nascimento")} opcional>
          <Input id="data_nascimento" type="date" aria-invalid={inv("data_nascimento")} {...register("data_nascimento")} />
        </Campo>
        {!compacto && (
          <Campo id="instagram" rotulo="Instagram" erro={erro("instagram")} opcional>
            <Input id="instagram" autoCapitalize="none" placeholder="@usuario" aria-invalid={inv("instagram")} {...register("instagram")} />
          </Campo>
        )}
      </div>

      {!compacto && (
        <>
          <fieldset className="grid gap-4 sm:grid-cols-2">
            <legend className="mb-3 text-sm font-semibold">Endereço</legend>
            <Campo id="cep" rotulo="CEP" erro={erro("cep")} dica="Digite o CEP e o resto é preenchido." opcional>
              <div className="relative">
                <Input id="cep" inputMode="numeric" placeholder="00000-000" aria-invalid={inv("cep")} {...comMascara("cep", formatarCep)} onBlur={(e) => { void register("cep").onBlur(e); void buscarCep(); }} />
                {buscandoCep && <LoaderCircle className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
              </div>
            </Campo>
            <Campo id="logradouro" rotulo="Rua / avenida" className="sm:col-span-2">
              <Input id="logradouro" {...register("logradouro")} />
            </Campo>
            <div className="grid grid-cols-[6rem_1fr] gap-4 sm:col-span-2 sm:grid-cols-[8rem_1fr]">
              <Campo id="numero" rotulo="Número">
                <Input id="numero" {...register("numero")} />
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
                  {UFS.map((u) => (
                    <option key={u}>{u}</option>
                  ))}
                </Selecao>
              </Campo>
            </div>
          </fieldset>


          <Campo id="observacoes" rotulo="Observações" opcional>
            <Textarea id="observacoes" rows={3} {...register("observacoes")} />
          </Campo>
        </>
      )}

      <Controller
        control={control}
        name="consentimento_lgpd"
        render={({ field }) => (
          <label htmlFor="consentimento" className="flex items-start gap-3 rounded-xl border border-border bg-card p-4 has-aria-invalid:border-destructive">
            <Switch id="consentimento" checked={field.value} onCheckedChange={field.onChange} aria-invalid={inv("consentimento_lgpd")} className="mt-0.5" />
            <span className="space-y-1 text-sm">
              <span className="block font-medium">O cliente autorizou o uso dos dados</span>
              <span className="block text-muted-foreground">Para orçamentos, recibos e avisos pelo WhatsApp (LGPD).</span>
              {erro("consentimento_lgpd") && <span role="alert" className="block text-destructive">{erro("consentimento_lgpd")}</span>}
            </span>
          </label>
        )}
      />

      <div className="flex flex-wrap justify-end gap-2">
        {aoCancelar && (
          <Button type="button" variant="outline" onClick={aoCancelar}>
            Cancelar
          </Button>
        )}
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? "Salvando…" : cliente ? "Salvar alterações" : "Cadastrar cliente"}
        </Button>
      </div>
    </form>
  );
}
