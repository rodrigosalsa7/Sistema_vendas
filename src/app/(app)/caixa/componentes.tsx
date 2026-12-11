"use client";

import { Lock, LockOpen, Minus, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { excluirLancamento, fecharMes, lancarNoCaixa, reabrirMes } from "./acoes";
import { Campo } from "@/components/campo";
import { CampoDinheiro } from "@/components/comum/campo-dinheiro";
import { EnviarFoto } from "@/components/comum/enviar-foto";
import { Confirmar } from "@/components/confirmar";
import { Painel } from "@/components/painel";
import { Selecao } from "@/components/selecao";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FORMAS_CAIXA, hojeSP } from "@/lib/dominio";
import { cn } from "@/lib/utils";

interface LancarProps {
  empresaId: string;
  categorias: { id: string; nome: string; tipo: string }[];
  vendas: { id: string; rotulo: string }[];
  abrirDespesa: boolean;
}

export function Lancar({ empresaId, categorias, vendas, abrirDespesa }: LancarProps) {
  const router = useRouter();
  const [aberto, setAberto] = useState(abrirDespesa);
  const [tipo, setTipo] = useState<"despesa" | "receita">("despesa");
  const [categoria, setCategoria] = useState("");
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState<number | null>(null);
  const [data, setData] = useState(hojeSP());
  const [forma, setForma] = useState("pix");
  const [venda, setVenda] = useState("");
  const [comprovante, setComprovante] = useState<string | null>(null);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState(false);
  const daVez = categorias.filter((c) => c.tipo === tipo);

  const abrir = (t: "despesa" | "receita") => {
    setTipo(t);
    setCategoria("");
    setErros({});
    setAberto(true);
  };

  const salvar = async () => {
    setOcupado(true);
    const r = await lancarNoCaixa({ tipo, categoria_id: categoria, descricao, valor_centavos: valor ?? 0, data, forma, venda_id: venda, comprovante_path: comprovante });
    setOcupado(false);
    if (!r.ok) {
      setErros(r.campos ?? {});
      return void toast.error(r.erro);
    }
    toast.success(r.mensagem);
    setDescricao("");
    setValor(null);
    setComprovante(null);
    setVenda("");
    setAberto(false);
    router.replace("/caixa" + window.location.search.replace(/([?&])despesa=1&?/, "$1"));
    router.refresh();
  };

  return (
    <>
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => abrir("receita")}>
          <Plus /> Receita
        </Button>
        <Button onClick={() => abrir("despesa")}>
          <Minus /> Despesa
        </Button>
      </div>
      <Painel
        aberto={aberto}
        aoMudar={setAberto}
        titulo={tipo === "despesa" ? "Lançar despesa" : "Lançar receita"}
        descricao={tipo === "receita" ? "Recebimentos das vendas entram sozinhos. Use aqui só para outras receitas." : undefined}
        rodape={
          <Button className="w-full sm:w-auto" disabled={ocupado} onClick={() => void salvar()}>
            {ocupado ? "Lançando…" : "Lançar"}
          </Button>
        }
      >
        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-3">
            <Campo id="cx-valor" rotulo="Valor" erro={erros.valor_centavos}>
              <CampoDinheiro id="cx-valor" valor={valor} aoMudar={setValor} />
            </Campo>
            <Campo id="cx-data" rotulo="Data" erro={erros.data}>
              <Input id="cx-data" type="date" value={data} onChange={(e) => setData(e.target.value)} />
            </Campo>
          </div>
          <Campo id="cx-cat" rotulo="Categoria" erro={erros.categoria_id}>
            <Selecao id="cx-cat" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
              <option value="">Escolha</option>
              {daVez.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </Selecao>
          </Campo>
          <Campo id="cx-desc" rotulo="Descrição" erro={erros.descricao}>
            <Input id="cx-desc" value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder={tipo === "despesa" ? "Ex.: Embalagens para presente" : "Ex.: Venda de mostruário antigo"} />
          </Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo id="cx-forma" rotulo="Forma" opcional>
              <Selecao id="cx-forma" value={forma} onChange={(e) => setForma(e.target.value)}>
                {Object.entries(FORMAS_CAIXA).map(([v, n]) => (
                  <option key={v} value={v}>
                    {n}
                  </option>
                ))}
              </Selecao>
            </Campo>
            <Campo id="cx-venda" rotulo="Venda" opcional dica="Ex.: frete pago numa entrega.">
              <Selecao id="cx-venda" value={venda} onChange={(e) => setVenda(e.target.value)}>
                <option value="">Nenhum</option>
                {vendas.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.rotulo}
                  </option>
                ))}
              </Selecao>
            </Campo>
          </div>
          <EnviarFoto bucket="comprovantes" pasta={empresaId} prefixo="caixa" previa={null} quadrado={false} aceitaPdf rotulo="Comprovante (opcional)" aoEnviar={(c) => setComprovante(c)} />
        </div>
      </Painel>
    </>
  );
}

export function ExcluirLancamento({ id, descricao }: { id: string; descricao: string }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" aria-label={`Excluir ${descricao}`} onClick={() => setAberto(true)} className="grid size-10 place-items-center text-muted-foreground hover:text-atraso">
        <Trash2 className="size-4" />
      </button>
      <Confirmar
        aberto={aberto}
        aoMudar={setAberto}
        titulo="Excluir lançamento?"
        descricao={descricao}
        rotuloConfirmar="Excluir"
        perigoso
        aoConfirmar={async () => {
          const r = await excluirLancamento(id);
          if (!r.ok) return void toast.error(r.erro);
          toast.success(r.mensagem);
          router.refresh();
        }}
      />
    </>
  );
}

export function FechamentoMes({ competencia, fechado, podeFechar, admin, rotulo }: { competencia: string; fechado: boolean; podeFechar: boolean; admin: boolean; rotulo: string }) {
  const router = useRouter();
  const [confirmar, setConfirmar] = useState(false);
  const [ocupado, iniciar] = useTransition();
  if (fechado) {
    return (
      <>
        <span className={cn("inline-flex h-9 items-center gap-1.5 rounded-full bg-muted px-3 text-sm text-muted-foreground")}>
          <Lock className="size-3.5" /> {rotulo} fechado
        </span>
        {admin && (
          <>
            <Button variant="ghost" size="sm" onClick={() => setConfirmar(true)}>
              <LockOpen /> Reabrir
            </Button>
            <Confirmar
              aberto={confirmar}
              aoMudar={setConfirmar}
              titulo={`Reabrir ${rotulo}?`}
              descricao="Os lançamentos do mês voltam a aceitar mudanças. Fica registrado na auditoria."
              rotuloConfirmar="Reabrir"
              pedirMotivo
              aoConfirmar={async (motivo) => {
                const r = await reabrirMes(competencia, motivo);
                if (!r.ok) return void toast.error(r.erro);
                toast.success(r.mensagem);
                router.refresh();
              }}
            />
          </>
        )}
      </>
    );
  }
  if (!podeFechar) return null;
  return (
    <>
      <Button variant="outline" size="sm" disabled={ocupado} onClick={() => setConfirmar(true)}>
        <Lock /> Fechar {rotulo}
      </Button>
      <Confirmar
        aberto={confirmar}
        aoMudar={setConfirmar}
        titulo={`Fechar ${rotulo}?`}
        descricao="Depois de fechado, ninguém lança nem altera nada neste mês. Só o Administrador pode reabrir."
        rotuloConfirmar="Fechar o mês"
        aoConfirmar={async () =>
          iniciar(async () => {
            const r = await fecharMes(competencia);
            if (!r.ok) return void toast.error(r.erro);
            toast.success(r.mensagem);
            router.refresh();
          })
        }
      />
    </>
  );
}
