/** Etiqueta de preço com o "visto" de venda feita: o símbolo do VendaFácil. */
export function SimboloApp({ className, fundo = "#2754c5", tag = "#ffffff" }: { className?: string; fundo?: string; tag?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={className}>
      <rect width="64" height="64" rx="16" fill={fundo} />
      <path d="M13 32 26.5 17.5a5 5 0 0 1 3.7-1.6H47a5 5 0 0 1 5 5v22.2a5 5 0 0 1-5 5H30.2a5 5 0 0 1-3.7-1.6Z" fill={tag} />
      <circle cx="25" cy="32" r="3.6" fill={fundo} />
      <path d="m33.5 32.5 4.6 4.8 8.4-10.1" fill="none" stroke={fundo} strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function MarcaApp({ compacta }: { compacta?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <SimboloApp className="size-9 shrink-0" />
      {!compacta && (
        <span className="font-display text-[1.32rem] leading-none font-bold tracking-tight">
          Venda<span className="text-[#8fb0ff]">Fácil</span>
        </span>
      )}
    </span>
  );
}
