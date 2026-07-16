/* Testes da matemática das metas. Roda sem navegador: npm test
   O cenário principal é o descrito pelo Hitaran: 12 milhões/ano, estando
   em julho -> trimestre Jul-Set = 2M (ago+set), trimestre Out-Dez = 3M. */

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  fmtValue, pct, monthsAheadInQuarter, suggestQuarterlyTarget, suggestMonthlyTarget,
  planningMonths, planQuarters, planMonths, lastDayOfMonth,
} from "./goalMath.js";
import { templateTasksFor } from "./taskTemplates.js";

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

/* ---------------- desdobramento automático ---------------- */

// A meta real do Hitaran: 2 milhões entre 16/jul e 31/dez de 2026.
const META_REAL = { start_date: "2026-07-16", end_date: "2026-12-31", target_value: 2_000_000, unit: "R$" };

test("ultimo dia do mes", () => {
  assert.equal(lastDayOfMonth(2026, 6), "2026-07-31");
  assert.equal(lastDayOfMonth(2026, 1), "2026-02-28"); // fevereiro
  assert.equal(lastDayOfMonth(2028, 1), "2028-02-29"); // bissexto
  assert.equal(lastDayOfMonth(2026, 11), "2026-12-31");
});

test("meses do periodo que ainda nao encerraram (o corrente entra)", () => {
  const m = planningMonths("2026-07-16", "2026-12-31", JULHO);
  assert.equal(m.length, 6); // jul a dez
  assert.deepEqual(m[0], { year: 2026, month: 6 });
  assert.deepEqual(m[5], { year: 2026, month: 11 });
});

test("meses ja encerrados ficam de fora", () => {
  const m = planningMonths("2026-01-01", "2026-12-31", JULHO);
  assert.equal(m.length, 6); // jan-jun ja passaram
  assert.deepEqual(m[0], { year: 2026, month: 6 });
});

test("meta de 2M em jul-dez desdobra em 2 trimestres que somam os 2M", () => {
  const qs = planQuarters(META_REAL, 0, JULHO);
  assert.equal(qs.length, 2);
  assert.equal(qs[0].label, "T3/2026");
  assert.equal(qs[0].months.length, 3); // jul, ago, set
  assert.equal(qs[1].label, "T4/2026");
  assert.equal(qs[1].months.length, 3); // out, nov, dez
  // 2M / 6 meses = 333.333/mes -> cada trimestre leva 3 meses = 1M
  assert.equal(qs[0].target, 1_000_000);
  assert.equal(qs[1].target, 1_000_000);
  assert.equal(qs[0].target + qs[1].target, 2_000_000); // nada se perde
});

test("prazo do trimestre nao passa do fim da meta anual", () => {
  const curta = { start_date: "2026-07-16", end_date: "2026-08-31", target_value: 100_000 };
  const qs = planQuarters(curta, 0, JULHO);
  assert.equal(qs.length, 1);
  assert.equal(qs[0].deadline, "2026-08-31"); // e nao 30/set
});

test("desconta o que ja foi realizado antes de distribuir", () => {
  const qs = planQuarters(META_REAL, 500_000, JULHO);
  assert.equal(qs[0].target + qs[1].target, 1_500_000); // falta 1,5M
});

test("trimestre de 1M em jul-set desdobra em 3 meses de ~333k", () => {
  const trimestral = { deadline: "2026-09-30", target_value: 1_000_000 };
  const ms = planMonths(trimestral, 0, JULHO);
  assert.equal(ms.length, 3);
  assert.equal(ms[0].label, "Julho/2026");
  assert.equal(ms[2].label, "Setembro/2026");
  assert.equal(ms[0].deadline, "2026-07-31");
  assert.equal(ms[0].target, 333_333);
});

test("trimestre ja encerrado nao gera meses", () => {
  const passado = { deadline: "2026-03-31", target_value: 1_000_000 };
  assert.deepEqual(planMonths(passado, 0, JULHO), []);
});

test("meta sem valor desdobra sem alvo, nao com zero", () => {
  const semValor = { start_date: "2026-07-16", end_date: "2026-12-31", target_value: null };
  const qs = planQuarters(semValor, 0, JULHO);
  assert.equal(qs.length, 2);
  assert.equal(qs[0].target, null);
});

/* ---------------- cascata completa ----------------
   Simula o que o app faz ao criar a meta anual: anual -> trimestres
   -> meses -> tarefas. Confere que nada se perde no caminho.        */

test("cascata da meta real: 2M vira 2 trimestres, 6 meses e 30 tarefas", () => {
  const trimestres = planQuarters(META_REAL, 0, JULHO).slice(0, 5); // 5 = teto
  assert.equal(trimestres.length, 2);

  const meses = trimestres.flatMap((t) =>
    planMonths({ deadline: t.deadline, target_value: t.target }, 0, JULHO).slice(0, 10) // 10 = teto
  );
  assert.equal(meses.length, 6); // jul..dez

  // A soma dos meses fecha com a meta anual (tolerancia de arredondamento).
  const somaMeses = meses.reduce((a, m) => a + m.target, 0);
  assert.ok(Math.abs(somaMeses - 2_000_000) <= 6, `soma dos meses: ${somaMeses}`);

  // 5 tarefas de esqueleto por meta mensal.
  const tarefas = meses.flatMap(() => templateTasksFor("Comercial", "R$ 333.333"));
  assert.equal(tarefas.length, 30);
});

test("teto de 5 trimestrais corta o excesso em meta plurianual", () => {
  const longa = { start_date: "2026-07-16", end_date: "2028-12-31", target_value: 10_000_000 };
  const qs = planQuarters(longa, 0, JULHO);
  assert.ok(qs.length > 5, `gerou ${qs.length} trimestres`);
  assert.equal(qs.slice(0, 5).length, 5); // o app corta em 5
});

test("tarefas de esqueleto trocam o alvo na descricao", () => {
  const ts = templateTasksFor("Comercial", "R$ 333.333");
  assert.equal(ts.length, 5);
  assert.ok(ts.some((t) => t.descricao.includes("R$ 333.333")));
  assert.ok(!ts.some((t) => t.descricao.includes("{alvo}")));
});

test("area desconhecida cai no Comercial em vez de quebrar", () => {
  const ts = templateTasksFor("Area Inexistente", "R$ 100");
  assert.equal(ts.length, 5);
});

test("meta sem valor nao escreve alvo vazio na tarefa", () => {
  const ts = templateTasksFor("Financeiro", null);
  assert.ok(ts.some((t) => t.descricao.includes("a meta do mês")));
  assert.ok(!ts.some((t) => t.descricao.includes("{alvo}")));
});
