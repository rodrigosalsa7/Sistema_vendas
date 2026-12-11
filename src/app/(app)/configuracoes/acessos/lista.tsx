"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { EllipsisVertical, Mail, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { alterarContaUsuario, alterarPerfil, convidar, reenviarConvite, removerAcesso, suspenderAcesso } from "./acoes";
import { Campo } from "@/components/campo";
import { Confirmar } from "@/components/confirmar";
import { AvatarIniciais } from "@/components/marca";
import { Painel } from "@/components/painel";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { formatarData } from "@/lib/formatacao";
import { DESCRICAO_PERFIL, NOME_PERFIL, type Perfil, type Resultado } from "@/lib/tipos";
import { cn } from "@/lib/utils";
import { PERFIS, esquemaConvite } from "@/lib/validacao";

export interface LinhaAcesso {
  id: string;
  perfil: Perfil;
  ativo: boolean;
  concedido_em: string;
  usuario: { id: string; nome: string; email: string; telefone: string | null; ativo: boolean; ultimo_acesso_em: string | null } | null;
}

function Situacao({ l }: { l: LinhaAcesso }) {
  const u = l.usuario!;
  if (!u.ativo) return <span className="rounded-full bg-atraso-suave px-2 py-0.5 text-xs font-medium text-atraso">Conta desativada</span>;
  if (!l.ativo) return <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">Suspenso</span>;
  if (!u.ultimo_acesso_em) return <span className="rounded-full bg-parcial-suave px-2 py-0.5 text-xs font-medium text-parcial">Convite pendente</span>;
  return <span className="text-xs text-muted-foreground">Último acesso {formatarData(u.ultimo_acesso_em)}</span>;
}

function EscolhaPerfil({ valor, aoMudar }: { valor: Perfil; aoMudar: (p: Perfil) => void }) {
  return (
    <div role="radiogroup" aria-label="Perfil" className="grid gap-2">
      {PERFIS.map((p) => (
        <button
          key={p}
          type="button"
          role="radio"
          aria-checked={valor === p}
          onClick={() => aoMudar(p)}
          className={cn("rounded-lg border p-3 text-left transition-colors", valor === p ? "border-primary bg-marca-suave" : "border-border hover:bg-muted/50")}
        >
          <span className="flex items-center gap-2 font-medium">
            <span className={cn("size-4 rounded-full border-2", valor === p ? "border-primary bg-primary shadow-[inset_0_0_0_2px_var(--card)]" : "border-input")} />
            {NOME_PERFIL[p]}
          </span>
          <span className="mt-1 block pl-6 text-sm text-muted-foreground">{DESCRICAO_PERFIL[p]}</span>
        </button>
      ))}
    </div>
  );
}

function FormConvite({ aoConcluir }: { aoConcluir: () => void }) {
  const form = useForm({ resolver: zodResolver(esquemaConvite), defaultValues: { nome: "", email: "", perfil: "vendedor" as Perfil } });
  const perfil = useWatch({ control: form.control, name: "perfil" });
  const enviar = form.handleSubmit(async (v) => {
    const r = await convidar(v);
    if (!r.ok) return void toast.error(r.erro);
    toast.success(r.mensagem);
    aoConcluir();
  });
  return (
    <form id="form-convite" onSubmit={enviar} className="grid gap-4 py-1" noValidate>
      <Campo id="convite-nome" rotulo="Nome" erro={form.formState.errors.nome?.message}>
        <Input id="convite-nome" autoComplete="off" {...form.register("nome")} autoFocus />
      </Campo>
      <Campo id="convite-email" rotulo="E-mail" erro={form.formState.errors.email?.message} dica="A pessoa recebe um link para criar a própria senha.">
        <Input id="convite-email" type="email" inputMode="email" autoCapitalize="none" autoComplete="off" {...form.register("email")} />
      </Campo>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Perfil nesta empresa</legend>
        <EscolhaPerfil valor={perfil} aoMudar={(p) => form.setValue("perfil", p)} />
      </fieldset>
      <Button type="submit" size="lg" disabled={form.formState.isSubmitting} className="w-full">
        <Mail /> {form.formState.isSubmitting ? "Enviando…" : "Enviar convite"}
      </Button>
    </form>
  );
}

type Pendente = { tipo: "remover" | "suspender" | "desativar-conta"; linha: LinhaAcesso } | null;

export function ListaAcessos({ linhas, usuarioAtual, superAdmin, abrirConvite }: { linhas: LinhaAcesso[]; usuarioAtual: string; superAdmin: boolean; abrirConvite: boolean }) {
  const router = useRouter();
  const [conviteAberto, setConviteAberto] = useState(abrirConvite);
  const [editando, setEditando] = useState<LinhaAcesso | null>(null);
  const [novoPerfil, setNovoPerfil] = useState<Perfil>("vendedor");
  const [pendente, setPendente] = useState<Pendente>(null);
  const [ocupado, iniciar] = useTransition();

  // Veio do botão (+) "Convidar pessoa": limpa o ?convidar=1 da URL.
  useEffect(() => {
    if (abrirConvite) router.replace("/configuracoes/acessos", { scroll: false });
  }, [abrirConvite, router]);

  const executar = (acao: () => Promise<Resultado>) =>
    iniciar(async () => {
      const r = await acao();
      if (!r.ok) return void toast.error(r.erro);
      toast.success(r.mensagem);
      router.refresh();
    });

  const menu = (l: LinhaAcesso) => {
    const u = l.usuario!;
    if (u.id === usuarioAtual) return <span className="px-3 text-xs text-muted-foreground">você</span>;
    return (
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={`Ações para ${u.nome || u.email}`} disabled={ocupado} />}>
          <EllipsisVertical />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem className="h-10" onClick={() => (setNovoPerfil(l.perfil), setEditando(l))}>
            Mudar perfil
          </DropdownMenuItem>
          {!u.ultimo_acesso_em && (
            <DropdownMenuItem className="h-10" onClick={() => executar(() => reenviarConvite(u.id))}>
              Reenviar convite
            </DropdownMenuItem>
          )}
          {l.ativo ? (
            <DropdownMenuItem className="h-10" onClick={() => setPendente({ tipo: "suspender", linha: l })}>
              Suspender acesso
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem className="h-10" onClick={() => executar(() => suspenderAcesso(l.id, false))}>
              Reativar acesso
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem className="h-10 text-destructive" onClick={() => setPendente({ tipo: "remover", linha: l })}>
            Remover desta empresa
          </DropdownMenuItem>
          {superAdmin && (
            <DropdownMenuItem
              className="h-10 text-destructive"
              onClick={() => (u.ativo ? setPendente({ tipo: "desativar-conta", linha: l }) : executar(() => alterarContaUsuario(u.id, true)))}
            >
              {u.ativo ? "Desativar conta (todas as empresas)" : "Reativar conta"}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  const nomeDe = (l: LinhaAcesso) => l.usuario!.nome || l.usuario!.email;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground numeros">
          {linhas.length} {linhas.length === 1 ? "pessoa" : "pessoas"}
        </p>
        <Button onClick={() => setConviteAberto(true)}>
          <UserPlus /> Convidar
        </Button>
      </div>

      {linhas.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border px-6 py-12 text-center">
          <p className="font-medium">Ninguém da equipe ainda</p>
          <p className="mt-1 text-sm text-muted-foreground">Convide quem vende no balcão, cuida do estoque ou do financeiro.</p>
        </div>
      ) : (
        <>
          {/* Celular e tablet: cartões */}
          <ul className="grid gap-2 lg:hidden">
            {linhas.map((l) => (
              <li key={l.id} className={cn("flex items-center gap-3 rounded-xl border border-border bg-card p-3", !l.ativo && "opacity-70")}>
                <AvatarIniciais nome={nomeDe(l)} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{nomeDe(l)}</p>
                  <p className="truncate text-sm text-muted-foreground">{l.usuario!.email}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">{NOME_PERFIL[l.perfil]}</span>
                    <Situacao l={l} />
                  </div>
                </div>
                {menu(l)}
              </li>
            ))}
          </ul>

          {/* Computador: tabela */}
          <div className="hidden overflow-hidden rounded-xl border border-border bg-card lg:block">
            <table className="w-full text-sm">
              <thead className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Pessoa</th>
                  <th className="px-4 py-2.5 font-medium">Perfil</th>
                  <th className="px-4 py-2.5 font-medium">Situação</th>
                  <th className="px-4 py-2.5 font-medium">Acesso desde</th>
                  <th className="w-14" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {linhas.map((l) => (
                  <tr key={l.id} className={cn(!l.ativo && "opacity-70")}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <AvatarIniciais nome={nomeDe(l)} />
                        <div className="min-w-0">
                          <p className="truncate font-medium">{nomeDe(l)}</p>
                          <p className="truncate text-muted-foreground">{l.usuario!.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-medium">{NOME_PERFIL[l.perfil]}</td>
                    <td className="px-4 py-3">
                      <Situacao l={l} />
                    </td>
                    <td className="px-4 py-3 text-muted-foreground numeros">{formatarData(l.concedido_em)}</td>
                    <td className="px-2 py-3 text-right">{menu(l)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {superAdmin && <p className="text-xs text-muted-foreground">Super administradores acessam todas as empresas e não aparecem nesta lista.</p>}

      <Painel aberto={conviteAberto} aoMudar={setConviteAberto} titulo="Convidar pessoa">
        {conviteAberto && <FormConvite aoConcluir={() => (setConviteAberto(false), router.refresh())} />}
      </Painel>

      <Painel
        aberto={Boolean(editando)}
        aoMudar={(v) => !v && setEditando(null)}
        titulo={`Perfil de ${editando ? nomeDe(editando) : ""}`}
        descricao="Vale só para esta empresa."
        rodape={
          <>
            <Button variant="outline" onClick={() => setEditando(null)}>
              Cancelar
            </Button>
            <Button
              disabled={ocupado || novoPerfil === editando?.perfil}
              onClick={() => {
                const alvo = editando!;
                setEditando(null);
                executar(() => alterarPerfil(alvo.id, novoPerfil));
              }}
            >
              Salvar perfil
            </Button>
          </>
        }
      >
        <EscolhaPerfil valor={novoPerfil} aoMudar={setNovoPerfil} />
      </Painel>

      <Confirmar
        aberto={pendente?.tipo === "suspender"}
        aoMudar={(v) => !v && setPendente(null)}
        titulo="Suspender acesso?"
        descricao={pendente ? `${nomeDe(pendente.linha)} deixa de entrar nesta empresa até você reativar. Nada é apagado.` : ""}
        rotuloConfirmar="Suspender"
        aoConfirmar={() => executar(() => suspenderAcesso(pendente!.linha.id, true))}
      />
      <Confirmar
        aberto={pendente?.tipo === "remover"}
        aoMudar={(v) => !v && setPendente(null)}
        titulo="Remover desta empresa?"
        descricao={pendente ? `${nomeDe(pendente.linha)} perde o acesso a esta empresa. As outras empresas não mudam, e o histórico fica na auditoria.` : ""}
        rotuloConfirmar="Remover acesso"
        perigoso
        aoConfirmar={() => executar(() => removerAcesso(pendente!.linha.id))}
      />
      <Confirmar
        aberto={pendente?.tipo === "desativar-conta"}
        aoMudar={(v) => !v && setPendente(null)}
        titulo="Desativar a conta?"
        descricao={pendente ? `${nomeDe(pendente.linha)} não consegue mais entrar no sistema, em nenhuma empresa.` : ""}
        rotuloConfirmar="Desativar conta"
        perigoso
        aoConfirmar={() => executar(() => alterarContaUsuario(pendente!.linha.usuario!.id, false))}
      />
    </div>
  );
}
