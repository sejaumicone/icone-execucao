/* Testes da matemática das metas. Roda sem navegador: npm test
   O cenário principal é o descrito pelo Hitaran: 12 milhões/ano, estando
   em julho -> trimestre Jul-Set = 2M (ago+set), trimestre Out-Dez = 3M. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { fmtValue, pct, monthsAheadInQuarter, suggestQuarterlyTarget, suggestMonthlyTarget } from "./goalMath.js";

const JULHO = new Date(2026, 6, 16); // 16/jul/2026 (mês 6 = julho)
const META_ANUAL_12M = { target_value: 12_000_000 };

test("julho: trimestre Jul-Set tem 2 meses pela frente, Out-Dez tem 3", () => {
  assert.equal(monthsAheadInQuarter(2, 2026, JULHO), 2); // ago, set
  assert.equal(monthsAheadInQuarter(3, 2026, JULHO), 3); // out, nov, dez
  assert.equal(monthsAheadInQuarter(1, 2026, JULHO), 0); // abr-jun já passou
  assert.equal(monthsAheadInQuarter(0, 2027, JULHO), 3); // ano que vem: cheio
});

test("12M/ano em julho sugere 2M para Jul-Set e 3M para Out-Dez", () => {
  assert.equal(suggestQuarterlyTarget(META_ANUAL_12M, "2026-09-30", JULHO), 2_000_000);
  assert.equal(suggestQuarterlyTarget(META_ANUAL_12M, "2026-12-31", JULHO), 3_000_000);
});

test("trimestre encerrado cai para o trimestre cheio (3M), não para zero", () => {
  assert.equal(suggestQuarterlyTarget(META_ANUAL_12M, "2026-06-30", JULHO), 3_000_000);
});

test("mensal = trimestral dividido pelos meses restantes: 2M em ago+set = 1M/mes", () => {
  const trimestral = { target_value: 2_000_000, deadline: "2026-09-30" };
  assert.equal(suggestMonthlyTarget(trimestral, JULHO), 1_000_000);
});

test("mensal do trimestre cheio: 3M em out+nov+dez = 1M/mes", () => {
  const trimestral = { target_value: 3_000_000, deadline: "2026-12-31" };
  assert.equal(suggestMonthlyTarget(trimestral, JULHO), 1_000_000);
});

test("meta anual sem valor nao sugere nada", () => {
  assert.equal(suggestQuarterlyTarget({ target_value: null }, "2026-09-30", JULHO), "");
  assert.equal(suggestQuarterlyTarget(undefined, "2026-09-30", JULHO), "");
});

test("percentual do resultado", () => {
  assert.equal(pct(850_000, 1_000_000), 85);
  assert.equal(pct(0, 1_000_000), 0);
  assert.equal(pct(500, 0), 0); // sem alvo definido nao divide por zero
  assert.equal(pct(null, null), 0);
});

test("formata por unidade", () => {
  assert.match(fmtValue(12_000_000, "R$"), /^R\$\s?12\.000\.000$/);
  assert.equal(fmtValue(5000, "seguidores"), "5.000 seguidores");
  assert.equal(fmtValue(3, "lojas"), "3 lojas");
  assert.equal(fmtValue(85, "%"), "85%");
});
