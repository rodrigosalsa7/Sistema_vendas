import { BotaoTema } from "@/components/botao-tema";
import { MarcaApp } from "@/components/shell/marca-app";

/** Entrada: à esquerda (computador), a vitrine do app; à direita, o formulário. */
export default function LayoutAcesso({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-tinta p-12 text-tinta-texto lg:flex">
        <MarcaApp />
        <div className="relative z-10 max-w-md space-y-6">
          <p className="font-display text-[3.2rem] leading-[1.02] font-bold tracking-tight">
            Vendeu, <span className="text-[#8fb0ff]">tá anotado.</span>
          </p>
          <p className="text-tinta-suave">Balcão, orçamentos com envio pelo WhatsApp, estoque, recibos e caixa da sua loja, no celular e no computador.</p>
          <div className="w-72 rotate-[-2deg] rounded-xl bg-white p-4 text-[13px] text-[#14171c] shadow-2xl">
            <div className="flex justify-between codigo text-[11px] text-[#5f6670]">
              <span>VEN-2026-0042</span>
              <span>Pix</span>
            </div>
            <div className="mt-3 space-y-1.5">
              <div className="flex justify-between"><span>2× Brinco argola</span><span className="numeros">R$ 178,00</span></div>
              <div className="flex justify-between"><span>1× Colar ponto de luz</span><span className="numeros">R$ 129,90</span></div>
              <div className="flex justify-between text-[#5f6670]"><span>1× Saquinho presente</span><span>brinde</span></div>
            </div>
            <div className="my-3 border-t border-dashed border-[#d3d7cf]" />
            <div className="flex items-baseline justify-between font-semibold"><span>Total</span><span className="font-display text-xl numeros">R$ 307,90</span></div>
            <div className="mt-2 inline-flex rounded-full bg-[#e1f1e7] px-2 py-0.5 text-[11px] font-medium text-[#1f7a4d]">Quitada · recibo enviado</div>
          </div>
        </div>
        <p className="text-xs text-tinta-suave">Acesso restrito à equipe. Todas as ações ficam registradas.</p>
        <svg aria-hidden viewBox="0 0 400 400" className="pointer-events-none absolute -right-28 -bottom-28 size-[28rem] text-white/[.04]">
          <path d="M60 200 180 70a30 30 0 0 1 22-10h138a30 30 0 0 1 30 30v220a30 30 0 0 1-30 30H202a30 30 0 0 1-22-10Z" fill="none" stroke="currentColor" strokeWidth="3" />
          <circle cx="160" cy="200" r="22" fill="none" stroke="currentColor" strokeWidth="3" />
        </svg>
      </aside>
      <main className="flex flex-col px-5 pt-[max(env(safe-area-inset-top),1.5rem)] pb-8 md:px-10">
        <div className="flex items-center text-foreground">
          <span className="inline-flex rounded-xl bg-tinta p-1.5 pr-3 text-tinta-texto lg:hidden">
            <MarcaApp />
          </span>
          <BotaoTema className="ml-auto" />
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</div>
      </main>
    </div>
  );
}
