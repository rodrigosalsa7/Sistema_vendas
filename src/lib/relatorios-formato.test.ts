import { describe, expect, it } from "vitest";
import { atalhosPeriodo, diasEntre, formatarCelula, lerPeriodo, parcelasEmAberto, percentual, relatorioValido } from "./relatorios-formato";

describe("relatórios", () => {
  it("formata cada tipo de coluna", () => {
    expect(formatarCelula(123456, "dinheiro").replace(/\s/g, " ")).toBe("R$ 1.234,56");
    expect(formatarCelula(32.55, "pct")).toBe("32,6%");
    expect(formatarCelula(1.5, "numero")).toBe("1,5");
    expect(formatarCelula("2026-12-05", "data")).toBe("05/12/2026");
    expect(formatarCelula(null, "dinheiro")).toBe("—");
  });

  it("calcula percentual sem dividir por zero", () => {
    expect(percentual(1, 3)).toBe(33.3);
    expect(percentual(5, 0)).toBeNull();
  });

  it("o pagamento quita as parcelas na ordem do vencimento", () => {
    const parcelas = [
      { vencimento: "2026-12-20", valor_centavos: 50_000 },
      { vencimento: "2026-11-10", valor_centavos: 30_000 },
      { vencimento: "2027-01-05", valor_centavos: 20_000 },
    ];
    const abertas = parcelasEmAberto(parcelas, 40_000);
    expect(abertas.map((p) => [p.vencimento, p.aberto])).toEqual([
      ["2026-12-20", 40_000],
      ["2027-01-05", 20_000],
    ]);
    expect(parcelasEmAberto(parcelas, 100_000)).toEqual([]);
  });

  it("conta dias e só aceita relatórios conhecidos", () => {
    expect(diasEntre("2026-12-01", "2026-12-11")).toBe(10);
    expect(relatorioValido("margem")).toBe(true);
    expect(relatorioValido("senhas")).toBe(false);
  });
});

describe("período dos relatórios", () => {
  it("usa o mês atual quando a URL não traz datas", () => {
    expect(lerPeriodo({}, "2026-12-11")).toEqual({ inicio: "2026-12-01", fim: "2026-12-31" });
  });
  it("aceita datas válidas e troca as invertidas", () => {
    expect(lerPeriodo({ inicio: "2026-03-10", fim: "2026-01-05" }, "2026-12-11")).toEqual({ inicio: "2026-01-05", fim: "2026-03-10" });
    expect(lerPeriodo({ inicio: "2026-02-01" }, "2026-12-11")).toEqual({ inicio: "2026-02-01", fim: "2026-02-28" });
    expect(lerPeriodo({ inicio: "x'; drop", fim: "2026-02-30" }, "2026-12-11")).toEqual({ inicio: "2026-12-01", fim: "2026-12-31" });
  });
  it("calcula os atalhos", () => {
    const a = atalhosPeriodo("2026-01-20");
    expect(a.find((x) => x.id === "anterior")).toMatchObject({ inicio: "2025-12-01", fim: "2025-12-31" });
    expect(a.find((x) => x.id === "trimestre")).toMatchObject({ inicio: "2025-11-01", fim: "2026-01-31" });
  });
});
