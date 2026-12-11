"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { criarEmpresa } from "../acoes";
import { Campo } from "@/components/campo";
import { CORES_SUGERIDAS } from "@/components/empresa/cores";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatarCnpj } from "@/lib/formatacao";
import { cn } from "@/lib/utils";
import { esquemaNovaEmpresa } from "@/lib/validacao";

export function FormularioNovaEmpresa() {
  const router = useRouter();
  const form = useForm({
    resolver: zodResolver(esquemaNovaEmpresa),
    defaultValues: { nome_fantasia: "", razao_social: "", cnpj: "", cor_primaria: CORES_SUGERIDAS[0].valor },
  });
  const { register, formState, setValue, getValues, setError } = form;
  const cor = useWatch({ control: form.control, name: "cor_primaria" });
  const cnpj = register("cnpj");

  const enviar = form.handleSubmit(async () => {
    const r = await criarEmpresa(getValues());
    if (!r.ok) {
      Object.entries(r.campos ?? {}).forEach(([c, m]) => setError(c as "cnpj", { message: m }));
      return void toast.error(r.erro);
    }
    toast.success("Empresa criada. Agora complete os dados.");
    router.push(`/empresas/${r.dados!.id}`);
    router.refresh();
  });

  return (
    <form onSubmit={enviar} noValidate className="grid gap-5 rounded-xl border border-border bg-card p-4 md:p-6">
      <Campo id="nome_fantasia" rotulo="Nome da empresa" erro={formState.errors.nome_fantasia?.message} dica="Como aparece no app, nos orçamentos e nos recibos.">
        <Input id="nome_fantasia" autoFocus aria-invalid={Boolean(formState.errors.nome_fantasia) || undefined} {...register("nome_fantasia")} />
      </Campo>
      <Campo id="razao_social" rotulo="Razão social" erro={formState.errors.razao_social?.message}>
        <Input id="razao_social" aria-invalid={Boolean(formState.errors.razao_social) || undefined} {...register("razao_social")} />
      </Campo>
      <Campo id="cnpj" rotulo="CNPJ" erro={formState.errors.cnpj?.message} opcional>
        <Input id="cnpj" inputMode="numeric" placeholder="00.000.000/0000-00" {...cnpj} onChange={(e) => { e.target.value = formatarCnpj(e.target.value); void cnpj.onChange(e); }} />
      </Campo>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Cor</legend>
        <div className="flex flex-wrap gap-2.5">
          {CORES_SUGERIDAS.map((c) => (
            <button
              key={c.valor}
              type="button"
              aria-label={c.nome}
              aria-pressed={cor === c.valor}
              onClick={() => setValue("cor_primaria", c.valor)}
              className={cn("grid size-11 place-items-center rounded-full ring-offset-2 ring-offset-card", cor === c.valor && "ring-2 ring-foreground")}
              style={{ background: c.valor }}
            >
              {cor === c.valor && <Check className="size-5 text-white" />}
            </button>
          ))}
        </div>
      </fieldset>
      <Button type="submit" size="lg" disabled={formState.isSubmitting}>
        {formState.isSubmitting ? "Criando…" : "Criar empresa"}
      </Button>
    </form>
  );
}
