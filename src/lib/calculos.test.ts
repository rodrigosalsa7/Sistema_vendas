import { describe, expect, it } from "vitest";
import { calcularVenda, dividirEmParcelas, statusFinanceiro, troco, valorLiquido, valorPorExtenso } from "@/lib/calculos";

describe("venda e orçamento (mesmos números do banco)", () => {
  it("2 anéis de R$ 250 + 1 de brinde, 10% de desconto e frete R$ 15 → R$ 465", () => {
    const r = calcularVenda({
      itens: [
        { quantidade: 2, precoUnitarioCentavos: 25_000 },
        { quantidade: 1, precoUnitarioCentavos: 25_000, brinde: true },
      ],
      descontoTipo: "pct",
      descontoPct: 10,
      freteCentavos: 1500,
    });
    expect(r).toEqual({ quantidade: 3, subtotal: 50_000, desconto: 5000, frete: 1500, total: 46_500 });
  });

  it("frete cortesia não é cobrado", () => {
    const r = calcularVenda({ itens: [{ quantidade: 1, precoUnitarioCentavos: 25_000 }], freteCentavos: 2000, freteCortesia: true });
    expect(r.total).toBe(25_000);
    expect(r.frete).toBe(0);
  });

  it("desconto em reais nunca passa do subtotal", () => {
    const r = calcularVenda({ itens: [{ quantidade: 1, precoUnitarioCentavos: 5000 }], descontoCentavos: 9000, freteCentavos: 1000 });
    expect(r.desconto).toBe(5000);
    expect(r.total).toBe(1000);
  });

  it("desconto em % arredonda meio centavo para cima", () => {
    expect(calcularVenda({ itens: [{ quantidade: 1, precoUnitarioCentavos: 999 }], descontoTipo: "pct", descontoPct: 12.5 }).desconto).toBe(125);
  });

  it("troco do dinheiro", () => {
    expect(troco(46_500, 50_000)).toBe(3500);
    expect(troco(46_500, 40_000)).toBe(0);
    expect(troco(46_500, null)).toBe(0);
  });
});

describe("saldo e status financeiro (critério de aceite da v0.3)", () => {
  const hoje = "2026-12-11";
  it("venda de R$ 10.000 com entrada de R$ 3.000 fica parcial com saldo R$ 7.000", () => {
    const r = statusFinanceiro({ valorTotalCentavos: 1_000_000, pagamentos: [{ valorCentavos: 300_000, estornado: false }], hoje });
    expect(r).toEqual({ pago: 300_000, saldo: 700_000, status: "parcial" });
  });

  it("dois pagamentos de R$ 3.500 deixam quitado", () => {
    const r = statusFinanceiro({
      valorTotalCentavos: 1_000_000,
      pagamentos: [
        { valorCentavos: 300_000, estornado: false },
        { valorCentavos: 350_000, estornado: false },
        { valorCentavos: 350_000, estornado: false },
      ],
      hoje,
    });
    expect(r).toEqual({ pago: 1_000_000, saldo: 0, status: "quitado" });
  });

  it("pagamento estornado não conta", () => {
    const r = statusFinanceiro({ valorTotalCentavos: 1_000_000, pagamentos: [{ valorCentavos: 1_000_000, estornado: true }], hoje });
    expect(r.status).toBe("aguardando");
    expect(r.saldo).toBe(1_000_000);
  });

  it("parcela prevista vencida e não paga marca em atraso", () => {
    const r = statusFinanceiro({
      valorTotalCentavos: 1_000_000,
      pagamentos: [{ valorCentavos: 300_000, estornado: false }],
      parcelas: [
        { vencimento: "2026-12-01", valorCentavos: 350_000 },
        { vencimento: "2027-01-01", valorCentavos: 350_000 },
      ],
      hoje,
    });
    expect(r.status).toBe("atraso");
  });

  it("quitação manual vale mesmo com saldo", () => {
    expect(statusFinanceiro({ valorTotalCentavos: 1000, pagamentos: [], quitadoManual: true, hoje }).status).toBe("quitado");
  });

  it("parcelas iguais com a diferença na última", () => {
    expect(dividirEmParcelas(1000, 3)).toEqual([333, 333, 334]);
    expect(dividirEmParcelas(700_000, 2)).toEqual([350_000, 350_000]);
  });

  it("valor líquido do cartão", () => {
    expect(valorLiquido(1_000_000, 3.49)).toBe(965_100);
  });
});

describe("valor por extenso", () => {
  it.each([
    [100, "um real"],
    [350_000, "três mil e quinhentos reais"],
    [1_000_000, "dez mil reais"],
    [123_456, "mil duzentos e trinta e quatro reais e cinquenta e seis centavos"],
    [120_000, "mil e duzentos reais"],
    [10_001, "cem reais e um centavo"],
    [100_000_000, "um milhão de reais"],
    [5, "cinco centavos"],
  ])("%i centavos → %s", (centavos, texto) => {
    expect(valorPorExtenso(centavos)).toBe(texto);
  });
});
