import { describe, expect, it } from "vitest";
import { formatarCentavos, formatarCnpj, formatarCpf, formatarTelefone, iniciais, lerCentavos, mascararCpf, saudacao } from "@/lib/formatacao";

describe("Dinheiro em centavos", () => {
  it("formata centavos em reais no padrão brasileiro", () => {
    expect(formatarCentavos(1000000)).toBe("R$ 10.000,00");
    expect(formatarCentavos(10050)).toBe("R$ 100,50");
    expect(formatarCentavos(0)).toBe("R$ 0,00");
  });
  it("lê valores digitados sem perder centavos", () => {
    expect(lerCentavos("10.000,00")).toBe(1000000);
    expect(lerCentavos("R$ 0,10")).toBe(10);
    expect(lerCentavos("33,3")).toBe(3330);
    expect(lerCentavos("abc")).toBeNull();
  });
});

describe("Máscaras", () => {
  it("CPF completo e mascarado para listas (LGPD)", () => {
    expect(formatarCpf("52998224725")).toBe("529.982.247-25");
    expect(mascararCpf("52998224725")).toBe("***.982.247-**");
  });
  it("CNPJ e telefone", () => {
    expect(formatarCnpj("11222333000181")).toBe("11.222.333/0001-81");
    expect(formatarTelefone("11912345678")).toBe("(11) 91234-5678");
    expect(formatarTelefone("1132345678")).toBe("(11) 3234-5678");
  });
  it("iniciais", () => {
    expect(iniciais("Rodrigo Salsa Alves")).toBe("RA");
    expect(iniciais("")).toBe("?");
  });
});

describe("Saudação no fuso de São Paulo", () => {
  it("usa a hora de Brasília, não a do servidor", () => {
    expect(saudacao(new Date("2026-12-11T12:00:00Z"))).toBe("Bom dia"); // 09h em SP
    expect(saudacao(new Date("2026-12-11T18:00:00Z"))).toBe("Boa tarde"); // 15h
    expect(saudacao(new Date("2026-12-11T23:30:00Z"))).toBe("Boa noite"); // 20h30
  });
});
