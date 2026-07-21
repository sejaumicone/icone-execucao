/* ------------------------------------------------------------------ */
/* Núcleo da regra de negócio — pilares, alavancas, métricas e tarefas  */
/* ------------------------------------------------------------------ */

export const PILLARS = {
  comercial: {
    key: "comercial",
    label: "Comercial",
    question: "Quanto entra?",
    levers: ["Novos clientes", "Ticket médio", "Recorrência"],
  },
  financeiro: {
    key: "financeiro",
    label: "Financeiro",
    question: "Quanto sobra?",
    levers: ["Margem", "Caixa", "Inadimplência"],
  },
  operacoes: {
    key: "operacoes",
    label: "Operações",
    question: "Como entregamos e com quem?",
    levers: ["Processo", "Pessoas", "Produto"],
  },
};

export const PILLAR_ORDER = ["comercial", "financeiro", "operacoes"];

/* Modelos de meta anual — o gestor escolhe um card, nunca digita o tipo */
export const GOAL_TEMPLATES = {
  comercial: [
    { title: "Aumentar o faturamento", metric_type: "acumulo", unit: "brl", hint: "Some tudo que a empresa fatura no ano." },
    { title: "Conquistar novos clientes", metric_type: "acumulo", unit: "number", hint: "Quantidade de clientes novos no ano." },
    { title: "Aumentar o ticket médio", metric_type: "nivel", unit: "brl", hint: "Valor médio por venda." },
    { title: "Aumentar a taxa de conversão", metric_type: "nivel", unit: "percent", hint: "De cada 100 propostas, quantas fecham." },
  ],
  financeiro: [
    { title: "Aumentar a margem de lucro", metric_type: "nivel", unit: "percent", hint: "Quanto sobra de cada real faturado." },
    { title: "Reduzir custos operacionais", metric_type: "reducao", unit: "brl", hint: "Custo mensal fixo da operação." },
    { title: "Reduzir a inadimplência", metric_type: "reducao", unit: "percent", hint: "Percentual de recebíveis em atraso." },
    { title: "Formar reserva de caixa", metric_type: "acumulo", unit: "brl", hint: "Valor a acumular em caixa no ano." },
  ],
  operacoes: [
    { title: "Padronizar processos", metric_type: "marco", unit: "number", hint: "Processos documentados e implantados." },
    { title: "Desenvolver a equipe", metric_type: "marco", unit: "number", hint: "Treinamentos ou ciclos de desenvolvimento." },
    { title: "Reduzir retrabalho", metric_type: "reducao", unit: "percent", hint: "Percentual de entregas que voltam." },
    { title: "Melhorar a satisfação do cliente", metric_type: "nivel", unit: "percent", hint: "Nota média ou índice de satisfação." },
  ],
};

/* ------------------------------------------------------------------ */
/* Distribuição trimestral                                             */
/* acúmulo/marco → linear (25% cada), pedido do gestor                 */
/* nível/redução → progressiva, porque nível não se divide em fatias   */
/* ------------------------------------------------------------------ */

export const DISTRIBUTION = {
  acumulo: [0.25, 0.25, 0.25, 0.25],
  marco: [0.25, 0.25, 0.25, 0.25],
  nivel: [0.15, 0.22, 0.28, 0.35],
  reducao: [0.15, 0.22, 0.28, 0.35],
};

export const DISTRIBUTION_LABEL = {
  acumulo: "Linear — 25% do volume por trimestre",
  marco: "Linear — 1 entrega por trimestre",
  nivel: "Progressiva — 15% / 22% / 28% / 35% da evolução",
  reducao: "Progressiva — 15% / 22% / 28% / 35% da redução",
};

/** Alvo de cada trimestre a partir da meta anual. */
export function quarterTargets(goal) {
  const dist = DISTRIBUTION[goal.metric_type] || DISTRIBUTION.acumulo;
  const baseline = Number(goal.baseline) || 0;
  const target = Number(goal.target) || 0;

  if (goal.metric_type === "acumulo" || goal.metric_type === "marco") {
    // Volume próprio de cada trimestre
    return dist.map((p) => round2(target * p));
  }
  // Nível ou redução: alvo acumulado, um patamar por trimestre
  const delta = target - baseline;
  let acc = 0;
  return dist.map((p) => {
    acc += p;
    return round2(baseline + delta * acc);
  });
}

/** Alvo de cada mês dentro de um trimestre. */
export function monthTargets(goal, quarterIndex, quarterTargetValue, previousLevel) {
  if (goal.metric_type === "acumulo" || goal.metric_type === "marco") {
    const each = round2(quarterTargetValue / 3);
    return [each, each, round2(quarterTargetValue - each * 2)];
  }
  const from = previousLevel;
  const to = quarterTargetValue;
  const step = (to - from) / 3;
  return [round2(from + step), round2(from + step * 2), round2(to)];
}

/** Percentual de progresso conforme o tipo de métrica. */
export function progressOf(metricType, baseline, target, realized) {
  const b = Number(baseline) || 0;
  const t = Number(target) || 0;
  const r = Number(realized) || 0;
  let pct = 0;
  if (metricType === "acumulo" || metricType === "marco") {
    pct = t === 0 ? 0 : (r / t) * 100;
  } else if (metricType === "nivel") {
    pct = t - b === 0 ? 0 : ((r - b) / (t - b)) * 100;
  } else if (metricType === "reducao") {
    pct = b - t === 0 ? 0 : ((b - r) / (b - t)) * 100;
  }
  return clamp(Math.round(pct));
}

/* ------------------------------------------------------------------ */
/* Banco de tarefas por alavanca                                       */
/* ------------------------------------------------------------------ */

export const TASK_TEMPLATES = {
  "Novos clientes": [
    { title: "Listar 20 empresas para prospectar", priority: "Alta" },
    { title: "Fazer 10 primeiros contatos", priority: "Alta" },
    { title: "Enviar 5 propostas comerciais", priority: "Urgente" },
    { title: "Retomar propostas paradas há mais de 15 dias", priority: "Alta" },
    { title: "Pedir 3 indicações para clientes atuais", priority: "Média" },
    { title: "Revisar o discurso de abordagem inicial", priority: "Média" },
  ],
  "Ticket médio": [
    { title: "Revisar a tabela de preços", priority: "Alta" },
    { title: "Montar 1 combo ou pacote de serviços", priority: "Média" },
    { title: "Listar oportunidades de upsell na carteira", priority: "Alta" },
    { title: "Treinar a equipe em venda ampliada", priority: "Média" },
    { title: "Analisar os 10 maiores contratos", priority: "Média" },
    { title: "Definir desconto máximo permitido", priority: "Baixa" },
  ],
  Recorrência: [
    { title: "Ligar para 10 clientes inativos", priority: "Alta" },
    { title: "Agendar renovações que vencem no mês", priority: "Urgente" },
    { title: "Montar plano de fidelidade ou recorrência", priority: "Média" },
    { title: "Fazer 5 ligações de pós-venda", priority: "Média" },
    { title: "Mapear clientes em risco de sair", priority: "Alta" },
    { title: "Criar rotina de contato trimestral", priority: "Baixa" },
  ],
  Margem: [
    { title: "Revisar os 3 maiores custos do mês", priority: "Alta" },
    { title: "Renegociar 2 fornecedores", priority: "Alta" },
    { title: "Calcular a margem por serviço vendido", priority: "Urgente" },
    { title: "Identificar o serviço menos rentável", priority: "Média" },
    { title: "Revisar precificação com base no custo real", priority: "Alta" },
    { title: "Cortar 1 despesa não essencial", priority: "Média" },
  ],
  Caixa: [
    { title: "Conciliar as contas do mês", priority: "Urgente" },
    { title: "Projetar o fluxo de caixa dos próximos 60 dias", priority: "Alta" },
    { title: "Separar contas pessoa física e jurídica", priority: "Média" },
    { title: "Revisar prazos de pagamento a fornecedores", priority: "Média" },
    { title: "Definir valor mínimo de caixa de segurança", priority: "Média" },
    { title: "Antecipar recebíveis se necessário", priority: "Baixa" },
  ],
  Inadimplência: [
    { title: "Cobrar todos os títulos vencidos", priority: "Urgente" },
    { title: "Montar régua de cobrança automática", priority: "Alta" },
    { title: "Revisar a política de crédito", priority: "Média" },
    { title: "Negociar os 3 maiores devedores", priority: "Alta" },
    { title: "Enviar lembrete antes do vencimento", priority: "Média" },
    { title: "Bloquear novos serviços para inadimplentes", priority: "Baixa" },
  ],
  Processo: [
    { title: "Mapear 1 processo do início ao fim", priority: "Alta" },
    { title: "Escrever 1 checklist de entrega", priority: "Alta" },
    { title: "Eliminar 1 etapa que gera retrabalho", priority: "Média" },
    { title: "Padronizar 1 modelo de documento", priority: "Média" },
    { title: "Definir prazo padrão de cada entrega", priority: "Média" },
    { title: "Revisar o processo com quem executa", priority: "Baixa" },
  ],
  Pessoas: [
    { title: "Fazer 1 reunião individual com cada liderado", priority: "Alta" },
    { title: "Definir 1 indicador por pessoa", priority: "Alta" },
    { title: "Realizar 1 treinamento interno", priority: "Média" },
    { title: "Dar feedback estruturado a 3 pessoas", priority: "Média" },
    { title: "Revisar a divisão de tarefas do time", priority: "Média" },
    { title: "Mapear quem está sobrecarregado", priority: "Alta" },
  ],
  Produto: [
    { title: "Coletar 5 feedbacks de clientes", priority: "Alta" },
    { title: "Revisar a qualidade de 1 entrega recente", priority: "Média" },
    { title: "Padronizar 1 material de apresentação", priority: "Média" },
    { title: "Comparar a entrega com a de 1 concorrente", priority: "Baixa" },
    { title: "Listar as 3 reclamações mais frequentes", priority: "Alta" },
    { title: "Corrigir 1 falha recorrente de entrega", priority: "Urgente" },
  ],
};

/**
 * Sugere tarefas do mês, distribuídas entre as alavancas do pilar.
 * Prioriza a alavanca mais atrasada quando informada.
 */
export function suggestTasks({ pillar, year, month, count = 6, existingTitles = [] }) {
  const levers = PILLARS[pillar].levers;
  const out = [];
  const perLever = Math.ceil(count / levers.length);
  const used = new Set(existingTitles);

  levers.forEach((lever) => {
    const pool = (TASK_TEMPLATES[lever] || []).filter((t) => !used.has(t.title));
    pool.slice(0, perLever).forEach((t) => {
      if (out.length < count) {
        used.add(t.title);
        out.push({ lever, title: t.title, priority: t.priority });
      }
    });
  });

  // Espalha os prazos ao longo do mês, uma leva por semana
  const lastDay = new Date(year, month, 0).getDate();
  return out.map((t, i) => {
    const day = Math.min(lastDay, 7 * (Math.floor(i / 2) + 1));
    return { ...t, deadline: iso(year, month, day) };
  });
}

/* ------------------------------------------------------------------ */
/* Gamificação — derivada das tarefas, sem tabela extra                */
/* ------------------------------------------------------------------ */

export const LEVELS = [
  "Iniciando", "Aquecendo", "Em ritmo", "Constante", "Focado",
  "Disciplinado", "Consistente", "Avançado", "Referência", "Mestre",
];

export function computeGame(tasks) {
  const done = tasks.filter((t) => t.status === "Concluída" && t.completed_at);
  const onTime = done.filter((t) => t.completed_at <= t.deadline);
  const points = done.length * 10 + onTime.length * 5;
  const level = Math.min(10, Math.floor(points / 150) + 1);
  const nextLevelAt = level * 150;

  // Sequência de dias com pelo menos 1 tarefa concluída
  const days = new Set(done.map((t) => t.completed_at));
  let streak = 0;
  const cursor = new Date();
  if (!days.has(toISO(cursor))) cursor.setDate(cursor.getDate() - 1);
  while (days.has(toISO(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return {
    points,
    level,
    levelName: LEVELS[level - 1],
    nextLevelAt,
    pointsToNext: Math.max(0, nextLevelAt - points),
    streak,
    completed: done.length,
    onTime: onTime.length,
    onTimeRate: done.length ? Math.round((onTime.length / done.length) * 100) : 0,
  };
}

/* ------------------------------------------------------------------ */
/* Utilitários                                                         */
/* ------------------------------------------------------------------ */

export const clamp = (n) => Math.max(0, Math.min(100, n));
export const round2 = (n) => Math.round(n * 100) / 100;
export const pad = (n) => String(n).padStart(2, "0");
export const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
export const toISO = (date) => date.toISOString().slice(0, 10);
export const todayISO = () => toISO(new Date());
export const quarterOfMonth = (m) => Math.ceil(m / 3);
export const monthsOfQuarter = (q) => [q * 3 - 2, q * 3 - 1, q * 3];

export const MONTH_NAMES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

export function formatValue(value, unit) {
  const n = Number(value) || 0;
  if (unit === "brl") {
    return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
  }
  if (unit === "percent") return `${round2(n)}%`;
  return String(round2(n));
}

export function parseValue(text) {
  if (text === "" || text == null) return 0;
  const cleaned = String(text).replace(/\./g, "").replace(",", ".").replace(/[^\d.-]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

export function fmtDate(d) {
  if (!d) return "";
  return new Date(`${d}T00:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

export function daysBetween(a, b) {
  return Math.round((new Date(`${b}T00:00:00`) - new Date(`${a}T00:00:00`)) / 86400000);
}
