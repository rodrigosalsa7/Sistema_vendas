import { describe, expect, it } from "vitest";
import { cnpjValido, cpfValido, esquemaEmpresa, esquemaSenha } from "@/lib/validacao";

describe("CPF", () => {
  it("aceita CPFs válidos, com ou sem máscara", () => {
    expect(cpfValido("529.982.247-25")).toBe(true);
    expect(cpfValido("52998224725")).toBe(true);
  });
  it("recusa dígitos errados, repetidos e tamanho errado", () => {
    expect(cpfValido("529.982.247-26")).toBe(false);
    expect(cpfValido("111.111.111-11")).toBe(false);
    expect(cpfValido("1234567890")).toBe(false);
  });
});

describe("CNPJ", () => {
  it("aceita CNPJ válido", () => {
    expect(cnpjValido("11.222.333/0001-81")).toBe(true);
  });
  it("recusa CNPJ inválido", () => {
    expect(cnpjValido("11.222.333/0001-82")).toBe(false);
    expect(cnpjValido("00.000.000/0000-00")).toBe(false);
  });
});

describe("Senha", () => {
  it("exige 10 caracteres com letras e números", () => {
    expect(esquemaSenha.safeParse("curta1").success).toBe(false);
    expect(esquemaSenha.safeParse("somenteletras").success).toBe(false);
    expect(esquemaSenha.safeParse("1234567890").success).toBe(false);
    expect(esquemaSenha.safeParse("vendafacil2026").success).toBe(true);
  });
});

describe("Empresa", () => {
  const base = {
    nome_fantasia: "Loja Teste",
    razao_social: "Loja Teste LTDA",
    cnpj: "11.222.333/0001-81",
    telefone: "(11) 91234-5678",
    email: " Contato@Loja.com ",
    instagram: "https://instagram.com/lojateste/",
    cep: "01310-100",
    logradouro: "",
    numero: "",
    complemento: "",
    bairro: "",
    cidade: "São Paulo",
    uf: "sp",
    cor_primaria: "#8E3B1F",
    responsavel_nome: "",
    responsavel_cpf: "529.982.247-25",
    chave_pix: "",
    condicoes_orcamento: "",
    politica_troca: "",
    validade_orcamento_dias: "15",
    dias_produto_parado: "60",
    vender_sem_estoque: false,
  };

  it("normaliza máscaras para só números e campos vazios para null", () => {
    const r = esquemaEmpresa.parse(base);
    expect(r.cnpj).toBe("11222333000181");
    expect(r.telefone).toBe("11912345678");
    expect(r.cep).toBe("01310100");
    expect(r.email).toBe("contato@loja.com");
    expect(r.instagram).toBe("lojateste");
    expect(r.uf).toBe("SP");
    expect(r.logradouro).toBeNull();
    expect(r.responsavel_cpf).toBe("52998224725");
    expect(r.validade_orcamento_dias).toBe(15);
    expect(r.dias_produto_parado).toBe(60);
  });

  it("recusa CNPJ e CPF inválidos e prazo fora do limite", () => {
    const r = esquemaEmpresa.safeParse({ ...base, cnpj: "11.222.333/0001-82", responsavel_cpf: "111.111.111-11", dias_produto_parado: "2" });
    expect(r.success).toBe(false);
    const campos = r.error!.issues.map((i) => i.path[0]);
    expect(campos).toEqual(expect.arrayContaining(["cnpj", "responsavel_cpf", "dias_produto_parado"]));
  });
});
