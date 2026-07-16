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
