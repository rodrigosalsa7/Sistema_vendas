/** Mantém a sessão ativa enquanto a pessoa usa a página. O proxy renova o carimbo de atividade. */
export function POST() {
  return new Response(null, { status: 204 });
}
