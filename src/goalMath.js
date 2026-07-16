/* Cálculos de valor e proporcionalidade das metas.
   Isolado do App.jsx para poder ser testado sem navegador (npm test). */

export const fmtValue = (v, unit) => {
  const n = Number(v) || 0;
  if (unit === "R$") {
    return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
  }
  if (unit === "%") return `${n.toLocaleString("pt-BR")}%`;
  return `${n.toLocaleString("pt-BR")} ${unit || ""}`.trim();
};

export const pct = (realized, target) => {
  const t = Number(target) || 0;
  if (t <= 0) return 0;
  return Math.round(((Number(realized) || 0) / t) * 100);
};

export const quarterOfDate = (d) => Math.floor(new Date(d + "T00:00:00").getMonth() / 3); // 0..3
export const yearOfDate = (d) => new Date(d + "T00:00:00").getFullYear();

/* Meses do trimestre que ainda vêm pela frente.
   O mês corrente NÃO conta: ele já está em andamento. Em julho, o trimestre
   Jul-Set tem 2 meses pela frente (agosto e setembro).
   `now` é injetável só para teste. */
export const monthsAheadInQuarter = (quarter, year, now = new Date()) => {
  const months = [quarter * 3, quarter * 3 + 1, quarter * 3 + 2];
  if (year > now.getFullYear()) return 3;
  if (year < now.getFullYear()) return 0;
  return months.filter((m) => m > now.getMonth()).length;
};

/* 12M/ano = 1M/mês. Julho -> trimestre Jul-Set sugere 2M (ago+set);
   trimestre Out-Dez sugere 3M. Trimestre já em curso ou encerrado
   (0 meses pela frente) cai para o trimestre cheio: proporcional não ajudaria. */
export const suggestQuarterlyTarget = (yearlyGoal, deadline, now = new Date()) => {
  if (!yearlyGoal?.target_value || !deadline) return "";
  const ahead = monthsAheadInQuarter(quarterOfDate(deadline), yearOfDate(deadline), now);
  const months = ahead === 0 ? 3 : ahead;
  return Math.round((Number(yearlyGoal.target_value) / 12) * months);
};

/* Alvo trimestral dividido pelos meses restantes daquele trimestre:
   2M em ago+set -> 1M por mês. */
export const suggestMonthlyTarget = (quarterlyGoal, now = new Date()) => {
  if (!quarterlyGoal?.target_value || !quarterlyGoal?.deadline) return "";
  const ahead = monthsAheadInQuarter(quarterOfDate(quarterlyGoal.deadline), yearOfDate(quarterlyGoal.deadline), now);
  const months = ahead === 0 ? 3 : ahead;
  return Math.round(Number(quarterlyGoal.target_value) / months);
};

/* ---------------- desdobramento automático ----------------
   Distribui o que falta da meta pelos meses que ela realmente cobre.
   Uma meta de 2M de 16/jul a 31/dez cobre 6 meses -> ~333k/mês, e os
   trimestres somam os 2M. Dividir por 12 perderia metade do alvo.     */

export const MONTHS_PT = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

export const lastDayOfMonth = (year, monthIdx) => {
  const dia = new Date(year, monthIdx + 1, 0).getDate();
  return `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
};

const monthKey = (year, month) => year * 12 + month;

/* Meses do período da meta que ainda não encerraram.
   O mês corrente entra: ele ainda tem dias pela frente. */
export const planningMonths = (startDate, endDate, now = new Date()) => {
  if (!startDate || !endDate) return [];
  const ini = new Date(startDate + "T00:00:00");
  const fim = new Date(endDate + "T00:00:00");
  const atual = monthKey(now.getFullYear(), now.getMonth());
  const ultimo = monthKey(fim.getFullYear(), fim.getMonth());
  const out = [];
  let y = ini.getFullYear();
  let m = ini.getMonth();
  while (monthKey(y, m) <= ultimo) {
    if (monthKey(y, m) >= atual) out.push({ year: y, month: m });
    m += 1;
    if (m > 11) { m = 0; y += 1; }
  }
  return out;
};

/* Trimestres a criar sob uma meta anual, com o alvo proporcional
   ao número de meses que cada trimestre contribui. */
export const planQuarters = (yearlyGoal, realized = 0, now = new Date()) => {
  const meses = planningMonths(yearlyGoal?.start_date, yearlyGoal?.end_date, now);
  if (meses.length === 0) return [];
  const falta = Math.max(0, (Number(yearlyGoal?.target_value) || 0) - (Number(realized) || 0));
  const porMes = falta / meses.length;

  const grupos = new Map();
  for (const { year, month } of meses) {
    const q = Math.floor(month / 3);
    const chave = `${year}-${q}`;
    if (!grupos.has(chave)) grupos.set(chave, { year, quarter: q, months: [] });
    grupos.get(chave).months.push(month);
  }

  return [...grupos.values()].map((g) => {
    const fimTrimestre = lastDayOfMonth(g.year, g.quarter * 3 + 2);
    return {
      ...g,
      label: `T${g.quarter + 1}/${g.year}`,
      monthsLabel: g.months.map((m) => MONTHS_PT[m].slice(0, 3)).join(", "),
      // Não passa do fim da meta anual.
      deadline: fimTrimestre > yearlyGoal.end_date ? yearlyGoal.end_date : fimTrimestre,
      target: porMes > 0 ? Math.round(porMes * g.months.length) : null,
    };
  });
};

/* Meses a criar sob uma meta trimestral. */
export const planMonths = (quarterlyGoal, realized = 0, now = new Date()) => {
  if (!quarterlyGoal?.deadline) return [];
  const year = yearOfDate(quarterlyGoal.deadline);
  const q = quarterOfDate(quarterlyGoal.deadline);
  const atual = monthKey(now.getFullYear(), now.getMonth());
  const meses = [q * 3, q * 3 + 1, q * 3 + 2].filter((m) => monthKey(year, m) >= atual);
  if (meses.length === 0) return [];
  const falta = Math.max(0, (Number(quarterlyGoal.target_value) || 0) - (Number(realized) || 0));
  const porMes = falta / meses.length;

  return meses.map((m) => {
    const fimMes = lastDayOfMonth(year, m);
    return {
      year,
      month: m,
      label: `${MONTHS_PT[m]}/${year}`,
      deadline: fimMes > quarterlyGoal.deadline ? quarterlyGoal.deadline : fimMes,
      target: porMes > 0 ? Math.round(porMes) : null,
    };
  });
};
