/** Converte o erro do banco numa mensagem clara em português. */
export function mensagemDoBanco(erro: { code?: string; message?: string } | null | undefined, padrao = "Não foi possível salvar. Tente de novo.") {
  if (!erro) return padrao;
  const m = erro.message ?? "";
  if (erro.code === "23505") {
    if (m.includes("cliente_cpf_unico")) return "Já existe um cliente com este CPF nesta empresa.";
    return "Este registro já existe.";
  }
  if (erro.code === "42501") return m && !m.startsWith("new row violates") && !m.startsWith("permission denied") ? m : "Seu perfil não tem permissão para isso.";
  if (erro.code === "P0001" || erro.code === "") return m || padrao;
  if (erro.code === "23514") return "Algum valor está fora do permitido. Confira os campos.";
  // Mensagens das regras do banco (raise exception) já vêm em português.
  if (/^[A-ZÁÉÍÓÚÇ][^\n]{5,160}[.!]$/.test(m) && !/violates|syntax|relation|column|function/i.test(m)) return m;
  return padrao;
}

export function falhaDoBanco(erro: { code?: string; message?: string } | null | undefined, padrao?: string): { ok: false; erro: string } {
  return { ok: false as const, erro: mensagemDoBanco(erro, padrao) };
}

export function errosPorCampo(issues: { path: PropertyKey[]; message: string }[]) {
  const campos: Record<string, string> = {};
  for (const i of issues) {
    const chave = String(i.path[0] ?? "");
    if (chave && !campos[chave]) campos[chave] = i.message;
  }
  return campos;
}

/** Remove caracteres que quebram o filtro .or() do PostgREST. */
export function termoBusca(q: string | undefined | null) {
  return (q ?? "").replace(/[,()*%\\:"']/g, " ").trim().slice(0, 60);
}
