import React, { useState, useEffect, useMemo } from "react";
import { supabase } from "./supabaseClient";
import { fmtValue, pct, suggestQuarterlyTarget, suggestMonthlyTarget, planQuarters, planMonths } from "./goalMath";
import { templateTasksFor } from "./taskTemplates";
import {
  LayoutDashboard, Target, Calendar, CalendarDays, Settings, CheckCircle2,
  Circle, AlertTriangle, ChevronRight, ChevronLeft, ChevronDown, Plus, X,
  TrendingUp, Flag, Users, Sparkles, Trash2, LogOut, Loader2, Focus,
} from "lucide-react";
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from "recharts";

/* ---------------------------------------------------------------------- */
/* Theme tokens                                                            */
/* ---------------------------------------------------------------------- */

const T = {
  page: "#0A0C13",
  sidebar: "#0D0F18",
  sidebarBorder: "#1C1F2C",
  panel: "#12141F",
  panelBorder: "#232636",
  textPrimary: "#F4F5F8",
  textSecondary: "#9BA0B4",
  textMuted: "#5F6377",
  accentFrom: "#4C7EFF",
  accentTo: "#8B5CF6",
  accentText: "#8FA6FF",
  accentBg: "rgba(76,126,255,0.14)",
  accentBorder: "rgba(76,126,255,0.35)",
  green: "#34D399",
  greenBg: "rgba(52,211,153,0.14)",
  amber: "#FBBF24",
  amberBg: "rgba(251,191,36,0.14)",
  red: "#F87171",
  redBg: "rgba(248,113,113,0.14)",
  gray: "#9BA0B4",
  grayBg: "rgba(155,160,180,0.12)",
};
const GRADIENT = `linear-gradient(135deg, ${T.accentFrom}, ${T.accentTo})`;

/* Uma cor por meta anual, para dar de relance a origem de qualquer
   trimestral ou mensal. São 8 — o mesmo teto de metas anuais — então
   nunca se repetem. Tons na família do azul/violeta da marca, com
   saturação contida: identificam sem competir com o gradiente. */
const GOAL_COLORS = [
  "#5B8DEF", // azul
  "#8B5CF6", // violeta
  "#2DD4BF", // turquesa
  "#E8A33D", // âmbar
  "#F1738C", // rosa
  "#34D399", // verde
  "#38BDF8", // ciano
  "#C084FC", // lavanda
];
const tint = (hex, alpha) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};

/* ---------------------------------------------------------------------- */
/* Constants                                                                */
/* ---------------------------------------------------------------------- */

const AREAS = ["Comercial", "Marketing", "Financeiro", "Operações", "Atendimento"];
const PRIORITIES = ["Baixa", "Média", "Alta", "Urgente"];
const TASK_STATUS = ["Não iniciada", "Em andamento", "Aguardando", "Concluída", "Cancelada"];
const GOAL_STATUS = ["Não iniciada", "Em andamento", "Em risco", "Concluída", "Cancelada"];
const UNITS = ["R$", "clientes", "seguidores", "lojas", "unidades", "%"];

const LIMITS = { yearly: 8, quarterly: 5, monthly: 10 };
const LIMIT_MSG = {
  yearly: `Limite de ${LIMITS.yearly} metas anuais atingido. Conclua ou exclua uma para criar outra.`,
  quarterly: `Limite de ${LIMITS.quarterly} metas trimestrais por meta anual atingido.`,
  monthly: `Limite de ${LIMITS.monthly} metas mensais por meta trimestral atingido.`,
};

const priorityColor = {
  Baixa: { bg: T.grayBg, text: T.gray },
  Média: { bg: T.accentBg, text: T.accentText },
  Alta: { bg: T.amberBg, text: T.amber },
  Urgente: { bg: T.redBg, text: T.red },
};
const statusColor = {
  "Não iniciada": { bg: T.grayBg, text: T.gray },
  "Em andamento": { bg: T.accentBg, text: T.accentText },
  "Aguardando": { bg: T.amberBg, text: T.amber },
  "Concluída": { bg: T.greenBg, text: T.green },
  "Cancelada": { bg: T.grayBg, text: T.textMuted },
  "Em risco": { bg: T.redBg, text: T.red },
};

const todayStr = () => new Date().toISOString().slice(0, 10);
const fmtDate = (d) =>
  d ? new Date(d + "T00:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }) : "";
const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);
const isSameDay = (a, b) => a === b;


/* ---------------------------------------------------------------------- */
/* UI primitives                                                           */
/* ---------------------------------------------------------------------- */

function ProgressBar({ value, tone = "accent", size = "md" }) {
  const solids = { accent: T.accentText, green: T.green, amber: T.amber, red: T.red, gray: T.gray };
  const h = size === "sm" ? 6 : 8;
  const isAccent = tone === "accent";
  return (
    <div style={{ height: h, background: "#1C1E2B", borderRadius: 999 }} className="w-full overflow-hidden">
      <div
        style={{
          width: `${Math.min(100, Math.max(0, value))}%`,
          background: isAccent ? GRADIENT : solids[tone],
          height: "100%",
          borderRadius: 999,
          transition: "width 400ms ease",
        }}
      />
    </div>
  );
}

function Pill({ label, tone }) {
  return (
    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap" style={{ background: tone.bg, color: tone.text }}>
      {label}
    </span>
  );
}

function Avatar({ name, size = 28 }) {
  const safe = name || "?";
  const initials = safe.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  const hues = [T.accentText, T.green, T.amber, "#C084FC", "#F472B6"];
  const hue = hues[safe.charCodeAt(0) % hues.length];
  return (
    <div title={safe} style={{ width: size, height: size, background: `${hue}26`, color: hue, fontSize: size * 0.4 }} className="rounded-full flex items-center justify-center font-semibold shrink-0">
      {initials}
    </div>
  );
}

function Panel({ children, className = "", stripe, style }) {
  return (
    <div
      className={`rounded-2xl ${className}`}
      style={{
        background: T.panel,
        border: `1px solid ${T.panelBorder}`,
        // Faixa lateral na cor da meta anual de origem.
        ...(stripe ? { borderLeft: `3px solid ${stripe}` } : {}),
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/* Ponto colorido + nome da meta anual de origem. É o que amarra
   uma trimestral ou mensal ao objetivo grande de onde ela saiu. */
function OriginBadge({ color, label, size = "md" }) {
  if (!label) return null;
  const dot = size === "sm" ? 6 : 7;
  return (
    <div className="flex items-center gap-1.5 min-w-0">
      <span className="rounded-full shrink-0" style={{ width: dot, height: dot, background: color }} />
      <span className={size === "sm" ? "text-[11px] truncate" : "text-[11.5px] truncate"} style={{ color: T.textMuted }}>
        {label}
      </span>
    </div>
  );
}

function IconButton({ icon: Icon, onClick, title }) {
  return (
    <button
      onClick={onClick}
      title={title}
      className="p-1.5 rounded-lg transition-colors"
      style={{ color: T.textMuted }}
      onMouseEnter={(e) => { e.currentTarget.style.color = T.textPrimary; e.currentTarget.style.background = "#1C1E2B"; }}
      onMouseLeave={(e) => { e.currentTarget.style.color = T.textMuted; e.currentTarget.style.background = "transparent"; }}
    >
      <Icon size={16} />
    </button>
  );
}

function EmptyState({ text }) {
  return <p className="text-sm py-6 text-center" style={{ color: T.textMuted }}>{text}</p>;
}

/* Faixa do foco ativo. Sem ela o usuário poderia achar que as outras
   metas sumiram — o foco persiste entre telas e recargas. */
function FocusBanner({ label, onClear }) {
  return (
    <div className="flex items-center justify-between gap-3 mb-4 rounded-xl px-3.5 py-2.5" style={{ background: T.accentBg, border: `1px solid ${T.accentBorder}` }}>
      <div className="flex items-center gap-2 min-w-0">
        <Focus size={14} className="shrink-0" style={{ color: T.accentText }} />
        <span className="text-[12.5px] truncate">
          <span style={{ color: T.textMuted }}>Focado em </span>
          <span className="font-medium">{label}</span>
        </span>
      </div>
      <button onClick={onClear} className="text-[12px] font-medium shrink-0" style={{ color: T.accentText }}>
        Mostrar tudo
      </button>
    </div>
  );
}

/* Botão "só este". Mesmo desenho no painel de trimestres e na lista mensal. */
function SoloButton({ ativo, onClick, title, size = 13 }) {
  return (
    <button
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      title={title}
      className="shrink-0 p-1 rounded-lg transition-colors"
      style={ativo ? { color: T.accentText, background: T.accentBg } : { color: T.textMuted }}
      onMouseEnter={(e) => { if (!ativo) { e.currentTarget.style.color = T.textPrimary; e.currentTarget.style.background = "#1C1E2B"; } }}
      onMouseLeave={(e) => { if (!ativo) { e.currentTarget.style.color = T.textMuted; e.currentTarget.style.background = "transparent"; } }}
    >
      <Focus size={size} />
    </button>
  );
}

/* O foco sobrevive a trocar de tela e a recarregar a página: é uma
   escolha de trabalho ("estou tocando agosto"), não estado de tela. */
const FOCO_KEY = "icone-execucao:foco";
const lerFoco = () => {
  try {
    const v = JSON.parse(localStorage.getItem(FOCO_KEY));
    return v && (v.nivel === "q" || v.nivel === "m") && typeof v.id === "string" ? v : null;
  } catch {
    return null; // localStorage bloqueado ou lixo gravado: segue sem foco.
  }
};
const gravarFoco = (foco) => {
  try {
    if (foco) localStorage.setItem(FOCO_KEY, JSON.stringify(foco));
    else localStorage.removeItem(FOCO_KEY);
  } catch { /* sem persistência é degradação aceitável */ }
};

function GradientButton({ children, onClick, disabled, className = "" }) {
  return (
    <button onClick={onClick} disabled={disabled} className={`text-sm font-medium transition-opacity hover:opacity-90 disabled:opacity-40 ${className}`} style={{ background: GRADIENT, color: "#fff" }}>
      {children}
    </button>
  );
}

const inputStyle = {
  width: "100%", background: "#0E1019", border: `1px solid ${T.panelBorder}`, borderRadius: 8,
  padding: "8px 12px", fontSize: 13.5, color: T.textPrimary, outline: "none",
};
const inputCls = "w-full rounded-lg px-3 py-2 text-[13.5px] focus:outline-none";

function FieldLabel({ children }) {
  return <label className="block text-[12px] font-medium mb-1.5" style={{ color: T.textSecondary }}>{children}</label>;
}

/* ---------------------------------------------------------------------- */
/* Auth Gate                                                                */
/* ---------------------------------------------------------------------- */

function AuthScreen() {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName } },
        });
        if (error) throw error;
        setNotice("Conta criada. Se a confirmação por e-mail estiver ativa, verifique sua caixa de entrada.");
      }
    } catch (err) {
      setError(err.message || "Algo deu errado.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full min-h-screen flex items-center justify-center px-4" style={{ background: T.page, color: T.textPrimary, fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, sans-serif" }}>
      <div className="w-full max-w-[380px]">
        <div className="flex items-center gap-2 mb-8 justify-center">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: GRADIENT }}>
            <Sparkles size={18} color="#fff" />
          </div>
          <span className="font-semibold text-[17px] tracking-tight">Execução</span>
        </div>
        <Panel className="p-6">
          <h1 className="text-[17px] font-semibold mb-1">{mode === "login" ? "Entrar" : "Criar conta"}</h1>
          <p className="text-[13px] mb-5" style={{ color: T.textMuted }}>
            {mode === "login" ? "Acesse o painel de execução da Ícone." : "Cadastre-se para acessar o painel."}
          </p>
          <form onSubmit={submit} className="flex flex-col gap-3">
            {mode === "signup" && (
              <div>
                <FieldLabel>Nome completo</FieldLabel>
                <input className={inputCls} style={inputStyle} value={fullName} onChange={(e) => setFullName(e.target.value)} required />
              </div>
            )}
            <div>
              <FieldLabel>E-mail</FieldLabel>
              <input type="email" className={inputCls} style={inputStyle} value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div>
              <FieldLabel>Senha</FieldLabel>
              <input type="password" className={inputCls} style={inputStyle} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
            </div>
            {error && <p className="text-[12.5px]" style={{ color: T.red }}>{error}</p>}
            {notice && <p className="text-[12.5px]" style={{ color: T.green }}>{notice}</p>}
            <GradientButton disabled={loading} className="w-full py-2.5 rounded-xl mt-1">
              {loading ? "Aguarde..." : mode === "login" ? "Entrar" : "Criar conta"}
            </GradientButton>
          </form>
          <button
            onClick={() => { setMode(mode === "login" ? "signup" : "login"); setError(""); setNotice(""); }}
            className="w-full mt-4 text-[12.5px] text-center"
            style={{ color: T.accentText }}
          >
            {mode === "login" ? "Não tem conta? Criar uma agora" : "Já tem conta? Entrar"}
          </button>
        </Panel>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Root App: session handling                                              */
/* ---------------------------------------------------------------------- */

export default function App() {
  const [session, setSession] = useState(undefined); // undefined = loading, null = logged out

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, sess) => setSession(sess));
    return () => listener.subscription.unsubscribe();
  }, []);

  if (session === undefined) {
    return (
      <div className="w-full min-h-screen flex items-center justify-center" style={{ background: T.page }}>
        <Loader2 className="animate-spin" size={22} style={{ color: T.accentText }} />
      </div>
    );
  }

  if (!session) return <AuthScreen />;

  return <Dashboard session={session} />;
}

/* ---------------------------------------------------------------------- */
/* Main Dashboard (data-connected)                                         */
/* ---------------------------------------------------------------------- */

function Dashboard({ session }) {
  const [loading, setLoading] = useState(true);
  const [profiles, setProfiles] = useState([]);
  const [yearlyGoals, setYearlyGoals] = useState([]);
  const [quarterlyGoals, setQuarterlyGoals] = useState([]);
  const [monthlyGoals, setMonthlyGoals] = useState([]);
  const [tasks, setTasks] = useState([]);

  const [view, setView] = useState("dashboard");
  const [detail, setDetail] = useState(null);
  const [modal, setModal] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [cascading, setCascading] = useState(false);
  const [foco, setFocoState] = useState(lerFoco); // { nivel: "q" | "m", id }

  const setFoco = (v) => { setFocoState(v); gravarFoco(v); };

  const nameOf = (id) => profiles.find((p) => p.id === id)?.full_name || "—";

  /* Cor de origem: toda meta herda a cor da meta anual de onde saiu.
     Índice na lista (ordenada por criação) em vez de hash — com 8 metas
     e 8 cores, o índice garante que nunca se repetem. */
  const colorOfYearly = (id) => {
    const i = yearlyGoals.findIndex((g) => g.id === id);
    return GOAL_COLORS[(i < 0 ? 0 : i) % GOAL_COLORS.length];
  };
  const yearlyOf = (quarterlyId) => {
    const q = quarterlyGoals.find((x) => x.id === quarterlyId);
    return yearlyGoals.find((y) => y.id === q?.yearly_goal_id);
  };
  const yearlyOfMonthly = (monthlyId) => {
    const m = monthlyGoals.find((x) => x.id === monthlyId);
    return yearlyOf(m?.quarterly_goal_id);
  };

  /* Foco salvo apontando para meta excluída esconderia tudo e o usuário
     não teria como sair — a faixa some junto. Limpa assim que detecta. */
  useEffect(() => {
    if (loading || !foco) return;
    const existe = foco.nivel === "q"
      ? quarterlyGoals.some((q) => q.id === foco.id)
      : monthlyGoals.some((m) => m.id === foco.id);
    if (!existe) setFoco(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, foco, quarterlyGoals, monthlyGoals]);

  const alvoDoFoco = foco?.nivel === "q"
    ? quarterlyGoals.find((q) => q.id === foco.id)
    : monthlyGoals.find((m) => m.id === foco?.id);

  // Alterna: clicar no que já está focado desfaz.
  const alternarFoco = (nivel, id) =>
    setFoco(foco?.nivel === nivel && foco?.id === id ? null : { nivel, id });

  // Metas mensais visíveis conforme o foco corrente.
  const mensaisVisiveis = foco?.nivel === "m"
    ? monthlyGoals.filter((m) => m.id === foco.id)
    : foco?.nivel === "q"
      ? monthlyGoals.filter((m) => m.quarterly_goal_id === foco.id)
      : monthlyGoals;

  const loadAll = async () => {
    setLoading(true);
    setErrorMsg("");
    const [p, y, q, m, t] = await Promise.all([
      supabase.from("profiles").select("*").order("full_name"),
      supabase.from("yearly_goals").select("*").order("created_at"),
      supabase.from("quarterly_goals").select("*").order("created_at"),
      supabase.from("monthly_goals").select("*").order("created_at"),
      supabase.from("tasks").select("*").order("deadline"),
    ]);
    const firstError = [p, y, q, m, t].find((r) => r.error);
    if (firstError) setErrorMsg(firstError.error.message);
    setProfiles(p.data || []);
    setYearlyGoals(y.data || []);
    setQuarterlyGoals(q.data || []);
    setMonthlyGoals(m.data || []);
    setTasks(t.data || []);
    setLoading(false);
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------------- derived progress ---------------- */

  /* Execução — quanto do checklist foi feito. Sobe por média. */

  const monthlyProgress = (id) => {
    const list = tasks.filter((t) => t.monthly_goal_id === id && t.status !== "Cancelada");
    if (list.length === 0) return 0;
    const done = list.filter((t) => t.status === "Concluída").length;
    return Math.round((done / list.length) * 100);
  };
  const quarterlyProgress = (id) => {
    const list = monthlyGoals.filter((m) => m.quarterly_goal_id === id);
    if (list.length === 0) return 0;
    return Math.round(list.reduce((acc, m) => acc + monthlyProgress(m.id), 0) / list.length);
  };
  const yearlyProgress = (id) => {
    const list = quarterlyGoals.filter((q) => q.yearly_goal_id === id);
    if (list.length === 0) return 0;
    return Math.round(list.reduce((acc, q) => acc + quarterlyProgress(q.id), 0) / list.length);
  };

  /* Resultado — quanto do valor foi atingido. Sobe por SOMA, não média:
     o realizado só é lançado na meta mensal; trimestral e anual somam. */

  const monthlyRealized = (id) => Number(monthlyGoals.find((m) => m.id === id)?.realized_value) || 0;
  const quarterlyRealized = (id) =>
    monthlyGoals.filter((m) => m.quarterly_goal_id === id).reduce((acc, m) => acc + (Number(m.realized_value) || 0), 0);
  const yearlyRealized = (id) =>
    quarterlyGoals.filter((q) => q.yearly_goal_id === id).reduce((acc, q) => acc + quarterlyRealized(q.id), 0);

  const monthlyResult = (id) => {
    const g = monthlyGoals.find((m) => m.id === id);
    return pct(g?.realized_value, g?.target_value);
  };
  const quarterlyResult = (id) => {
    const g = quarterlyGoals.find((q) => q.id === id);
    return pct(quarterlyRealized(id), g?.target_value);
  };
  const yearlyResult = (id) => {
    const g = yearlyGoals.find((y) => y.id === id);
    return pct(yearlyRealized(id), g?.target_value);
  };

  const overallYearly = useMemo(() => (yearlyGoals.length ? Math.round(yearlyGoals.reduce((a, g) => a + yearlyProgress(g.id), 0) / yearlyGoals.length) : 0), [yearlyGoals, quarterlyGoals, monthlyGoals, tasks]);
  const overallQuarterly = useMemo(() => (quarterlyGoals.length ? Math.round(quarterlyGoals.reduce((a, g) => a + quarterlyProgress(g.id), 0) / quarterlyGoals.length) : 0), [quarterlyGoals, monthlyGoals, tasks]);
  const overallMonthly = useMemo(() => (monthlyGoals.length ? Math.round(monthlyGoals.reduce((a, g) => a + monthlyProgress(g.id), 0) / monthlyGoals.length) : 0), [monthlyGoals, tasks]);

  /* Média dos percentuais de resultado. Só entram metas com valor definido —
     e são percentuais, não valores: somar R$ com seguidores não faria sentido. */
  const avgResult = (goals, resultFn) => {
    const withTarget = goals.filter((g) => Number(g.target_value) > 0);
    if (withTarget.length === 0) return null;
    return Math.round(withTarget.reduce((a, g) => a + resultFn(g.id), 0) / withTarget.length);
  };
  const overallYearlyResult = useMemo(() => avgResult(yearlyGoals, yearlyResult), [yearlyGoals, quarterlyGoals, monthlyGoals]);
  const overallQuarterlyResult = useMemo(() => avgResult(quarterlyGoals, quarterlyResult), [quarterlyGoals, monthlyGoals]);
  const overallMonthlyResult = useMemo(() => avgResult(monthlyGoals, monthlyResult), [monthlyGoals]);

  const today = todayStr();
  const activeTasks = tasks.filter((t) => t.status !== "Cancelada");
  const doneToday = tasks.filter((t) => t.status === "Concluída" && t.completed_at === today).length;
  const pending = activeTasks.filter((t) => t.status !== "Concluída").length;
  const overdue = activeTasks.filter((t) => t.status !== "Concluída" && t.deadline < today);
  const todayTasks = activeTasks.filter((t) => t.status !== "Concluída" && t.deadline === today);
  const upcoming = (days) =>
    activeTasks.filter((t) => {
      if (t.status === "Concluída") return false;
      const diff = daysBetween(today, t.deadline);
      return diff >= 0 && diff <= days;
    });

  const ownerLoad = useMemo(() => {
    const map = {};
    activeTasks.forEach((t) => {
      if (t.status === "Concluída") return;
      map[t.owner_id] = (map[t.owner_id] || 0) + 1;
    });
    return map;
  }, [tasks]);
  const overloaded = Object.entries(ownerLoad).filter(([, n]) => n >= 4);

  const history = useMemo(() => {
    const days = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const count = tasks.filter((t) => t.completed_at === key).length;
      days.push({ date: key, count });
    }
    return days;
  }, [tasks]);

  const goalsAtRisk = useMemo(() => {
    const risk = [];
    const check = (g, progress, start, end, level) => {
      const totalDays = Math.max(1, daysBetween(start, end));
      const elapsed = Math.min(totalDays, Math.max(0, daysBetween(start, today)));
      const expected = Math.round((elapsed / totalDays) * 100);
      if (progress < expected - 15 && progress < 100) risk.push({ id: g.id, title: g.title, level, progress, expected });
    };
    yearlyGoals.forEach((g) => check(g, yearlyProgress(g.id), g.start_date, g.end_date, "Anual"));
    quarterlyGoals.forEach((g) => {
      const parent = yearlyGoals.find((y) => y.id === g.yearly_goal_id);
      check(g, quarterlyProgress(g.id), parent?.start_date || today, g.deadline, "Trimestral");
    });
    monthlyGoals.forEach((g) => {
      const start = g.deadline.slice(0, 8) + "01";
      check(g, monthlyProgress(g.id), start, g.deadline, "Mensal");
    });
    return risk;
  }, [yearlyGoals, quarterlyGoals, monthlyGoals, tasks]);

  const nextActions = useMemo(
    () => monthlyGoals.filter((g) => g.next_action).map((g) => ({ ...g, goalTitle: g.title })).slice(0, 4),
    [monthlyGoals]
  );

  /* ---------------- mutations (Supabase) ---------------- */

  const toggleTask = async (t) => {
    const completing = t.status !== "Concluída";
    const patch = { status: completing ? "Concluída" : "Não iniciada", completed_at: completing ? today : null };
    setTasks((prev) => prev.map((x) => (x.id === t.id ? { ...x, ...patch } : x)));
    const { error } = await supabase.from("tasks").update(patch).eq("id", t.id);
    if (error) setErrorMsg(error.message);
  };

  const deleteTask = async (id) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
    const { error } = await supabase.from("tasks").delete().eq("id", id);
    if (error) setErrorMsg(error.message);
  };

  const deleteGoal = async (level, id) => {
    const table = { yearly: "yearly_goals", quarterly: "quarterly_goals", monthly: "monthly_goals" }[level];
    const { error } = await supabase.from(table).delete().eq("id", id);
    if (error) { setErrorMsg(error.message); return; }
    setDetail(null);
    await loadAll();
  };

  /* Limites: 8 metas anuais; 5 trimestrais por anual; 10 mensais por trimestral. */
  const countFor = (level, parentId) => {
    if (level === "yearly") return yearlyGoals.length;
    if (level === "quarterly") return quarterlyGoals.filter((q) => q.yearly_goal_id === parentId).length;
    return monthlyGoals.filter((m) => m.quarterly_goal_id === parentId).length;
  };
  const limitReached = (level, parentId) => countFor(level, parentId) >= LIMITS[level];

  const addGoal = async (level, data) => {
    const parentId = level === "quarterly" ? data.yearly_goal_id : level === "monthly" ? data.quarterly_goal_id : null;
    if (limitReached(level, parentId)) { setErrorMsg(LIMIT_MSG[level]); setModal(null); return; }
    const table = { yearly: "yearly_goals", quarterly: "quarterly_goals", monthly: "monthly_goals" }[level];
    const { data: inserted, error } = await supabase.from(table).insert(data).select().single();
    if (error) { setErrorMsg(error.message); return; }
    setModal(null);

    // Meta anual monta o plano inteiro sozinha: trimestres, meses e tarefas.
    if (level === "yearly") { await cascadeFromYearly(inserted); return; }
    // Trimestral criada na mão ainda desdobra os meses dela.
    if (level === "quarterly") { await cascadeFromQuarterly(inserted); return; }
    setMonthlyGoals((p) => [...p, inserted]);
  };

  /* ---------------- desdobramento em cascata ----------------
     Uma meta anual deriva trimestres, que derivam meses, que derivam
     tarefas. Tudo proporcional, sem clique intermediário.         */

  const buildMonthRows = (quarterly) =>
    planMonths(quarterly, 0)
      .slice(0, LIMITS.monthly)
      .map((m) => ({
        quarterly_goal_id: quarterly.id,
        title: `${m.label} — ${quarterly.title.replace(/^T\d\/\d{4} — /, "")}`,
        area: quarterly.area,
        owner_id: quarterly.owner_id,
        deadline: m.deadline,
        target_value: m.target,
        unit: quarterly.unit,
        status: "Não iniciada",
      }));

  const buildTaskRows = (monthly) =>
    templateTasksFor(monthly.area, Number(monthly.target_value) > 0 ? fmtValue(monthly.target_value, monthly.unit) : null)
      .map((t) => ({
        monthly_goal_id: monthly.id,
        name: t.nome,
        description: t.descricao,
        owner_id: monthly.owner_id || session.user.id,
        priority: t.prioridade,
        category: monthly.area,
        task_date: todayStr(),
        deadline: monthly.deadline,
        status: "Não iniciada",
      }));

  // Cria os meses de um trimestre e as tarefas de cada mês.
  const cascadeFromQuarterly = async (quarterly) => {
    const monthRows = buildMonthRows(quarterly);
    if (monthRows.length === 0) { await loadAll(); return; }
    const { data: months, error } = await supabase.from("monthly_goals").insert(monthRows).select();
    if (error) { setErrorMsg(error.message); await loadAll(); return; }

    const taskRows = (months || []).flatMap(buildTaskRows);
    if (taskRows.length > 0) {
      const { error: tErr } = await supabase.from("tasks").insert(taskRows);
      if (tErr) setErrorMsg(`Metas criadas, mas as tarefas falharam: ${tErr.message}`);
    }
    await loadAll();
  };

  const cascadeFromYearly = async (yearly) => {
    setCascading(true);
    try {
      const quarterRows = planQuarters(yearly, 0)
        .slice(0, LIMITS.quarterly)
        .map((q) => ({
          yearly_goal_id: yearly.id,
          title: `${q.label} — ${yearly.title}`,
          area: yearly.area,
          owner_id: yearly.owner_id,
          deadline: q.deadline,
          target_value: q.target,
          unit: yearly.unit,
          status: "Não iniciada",
        }));
      if (quarterRows.length === 0) { await loadAll(); return; }

      const { data: quarters, error } = await supabase.from("quarterly_goals").insert(quarterRows).select();
      if (error) { setErrorMsg(error.message); await loadAll(); return; }

      const monthRows = (quarters || []).flatMap(buildMonthRows);
      if (monthRows.length === 0) { await loadAll(); return; }

      const { data: months, error: mErr } = await supabase.from("monthly_goals").insert(monthRows).select();
      if (mErr) { setErrorMsg(mErr.message); await loadAll(); return; }

      const taskRows = (months || []).flatMap(buildTaskRows);
      if (taskRows.length > 0) {
        const { error: tErr } = await supabase.from("tasks").insert(taskRows);
        if (tErr) setErrorMsg(`Metas criadas, mas as tarefas falharam: ${tErr.message}`);
      }
      await loadAll();
      // Abre a meta já desdobrada, para o resultado do clique ficar visível.
      setView("yearly");
      setDetail({ level: "yearly", id: yearly.id });
    } finally {
      setCascading(false);
    }
  };

  const addGoalsBulk = async (level, rows) => {
    const table = { yearly: "yearly_goals", quarterly: "quarterly_goals", monthly: "monthly_goals" }[level];
    const { data: inserted, error } = await supabase.from(table).insert(rows).select();
    if (error) { setErrorMsg(error.message); return; }
    const setter = { yearly: setYearlyGoals, quarterly: setQuarterlyGoals, monthly: setMonthlyGoals }[level];
    setter((p) => [...p, ...(inserted || [])]);
    setModal(null);
  };

  const updateGoal = async (level, id, patch) => {
    const table = { yearly: "yearly_goals", quarterly: "quarterly_goals", monthly: "monthly_goals" }[level];
    const setter = { yearly: setYearlyGoals, quarterly: setQuarterlyGoals, monthly: setMonthlyGoals }[level];
    setter((prev) => prev.map((g) => (g.id === id ? { ...g, ...patch } : g)));
    const { error } = await supabase.from(table).update(patch).eq("id", id);
    if (error) setErrorMsg(error.message);
  };

  const addTask = async (data) => {
    const { data: inserted, error } = await supabase.from("tasks").insert(data).select().single();
    if (error) { setErrorMsg(error.message); return; }
    setTasks((p) => [...p, inserted]);
    setModal(null);
  };

  const addTasksBulk = async (rows) => {
    const { data: inserted, error } = await supabase.from("tasks").insert(rows).select();
    if (error) { setErrorMsg(error.message); return; }
    setTasks((p) => [...p, ...(inserted || [])]);
    setModal(null);
  };

  const updateTask = async (id, data) => {
    const { error } = await supabase.from("tasks").update(data).eq("id", id);
    if (error) { setErrorMsg(error.message); return; }
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...data } : t)));
    setModal(null);
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  const navItems = [
    { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { key: "yearly", label: "Metas Anuais", icon: Target },
    { key: "quarterly", label: "Metas Trimestrais", icon: CalendarDays },
    { key: "monthly", label: "Metas Mensais", icon: Calendar },
    { key: "settings", label: "Configurações", icon: Settings },
  ];
  const goTo = (v) => { setDetail(null); setView(v); };
  const myName = profiles.find((p) => p.id === session.user.id)?.full_name || session.user.email;

  if (loading) {
    return (
      <div className="w-full min-h-screen flex items-center justify-center" style={{ background: T.page }}>
        <Loader2 className="animate-spin" size={22} style={{ color: T.accentText }} />
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen flex" style={{ background: T.page, color: T.textPrimary, fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, sans-serif" }}>
      <aside className="w-[220px] shrink-0 flex flex-col py-5 px-3 relative overflow-hidden" style={{ background: T.sidebar, borderRight: `1px solid ${T.sidebarBorder}` }}>
        <div className="absolute -top-16 -left-16 w-56 h-56 rounded-full pointer-events-none" style={{ border: "1px solid rgba(139,92,246,0.18)" }} />
        <div className="absolute -top-10 -left-10 w-44 h-44 rounded-full pointer-events-none" style={{ border: "1px solid rgba(76,126,255,0.18)" }} />
        <div className="flex items-center gap-2 px-2 mb-8 relative">
          <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0" style={{ background: GRADIENT }}>
            <Sparkles size={16} color="#fff" />
          </div>
          <span className="font-semibold text-[15px] tracking-tight">Execução</span>
        </div>
        <nav className="flex flex-col gap-1 relative">
          {navItems.map((item) => {
            const active = view === item.key;
            return (
              <button key={item.key} onClick={() => goTo(item.key)} className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-colors text-left"
                style={active ? { background: "rgba(76,126,255,0.12)", color: T.accentText, border: `1px solid ${T.accentBorder}` } : { color: T.textSecondary, border: "1px solid transparent" }}>
                <item.icon size={17} />{item.label}
              </button>
            );
          })}
        </nav>
        <div className="mt-auto px-3 pt-4 relative" style={{ borderTop: `1px solid ${T.sidebarBorder}` }}>
          <div className="flex items-center gap-2 pt-3">
            <Avatar name={myName} size={30} />
            <div className="leading-tight flex-1 min-w-0">
              <p className="text-[13px] font-medium truncate">{myName}</p>
              <p className="text-[11px]" style={{ color: T.textMuted }}>Ícone Assessoria</p>
            </div>
            <IconButton icon={LogOut} onClick={signOut} title="Sair" />
          </div>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto px-8 py-7 max-w-[1100px]">
        {cascading && (
          <div className="mb-5 rounded-xl p-3 text-[13px] flex items-center gap-2" style={{ background: T.accentBg, color: T.accentText, border: `1px solid ${T.accentBorder}` }}>
            <Loader2 className="animate-spin" size={15} />
            Montando o desdobramento: trimestres, meses e tarefas...
          </div>
        )}
        {errorMsg && (
          <div className="mb-5 rounded-xl p-3 text-[13px]" style={{ background: T.redBg, color: T.red, border: `1px solid ${T.redBg}` }}>
            {errorMsg}
          </div>
        )}

        {view === "dashboard" && (
          <DashboardView
            overallYearly={overallYearly} overallQuarterly={overallQuarterly} overallMonthly={overallMonthly}
            overallYearlyResult={overallYearlyResult} overallQuarterlyResult={overallQuarterlyResult} overallMonthlyResult={overallMonthlyResult}
            doneToday={doneToday} pending={pending} overdue={overdue} todayTasks={todayTasks} upcoming={upcoming}
            goalsAtRisk={goalsAtRisk} overloaded={overloaded} history={history} nextActions={nextActions}
            nameOf={nameOf} toggleTask={toggleTask} openTask={(t) => setModal({ type: "editTask", task: t })}
          />
        )}

        {view === "yearly" && !detail && (
          <GoalListView title="Metas Anuais" subtitle="Objetivos macro da empresa para o ano." items={yearlyGoals}
            progressFn={yearlyProgress} resultFn={yearlyResult} realizedFn={yearlyRealized}
            nameOf={nameOf} onOpen={(id) => setDetail({ level: "yearly", id })} onAdd={() => setModal({ type: "yearly" })}
            colorFn={(g) => colorOfYearly(g.id)}
            limit={LIMITS.yearly} limitReached={limitReached("yearly")} limitMsg={LIMIT_MSG.yearly} />
        )}
        {view === "quarterly" && !detail && (
          <div>
            <div className="flex items-center justify-between mb-6">
              <div>
                <h1 className="text-[22px] font-semibold tracking-tight">Metas Trimestrais</h1>
                <p className="text-sm mt-1" style={{ color: T.textMuted }}>
                  Agrupadas pela meta anual de origem. Abra um trimestre para ver as metas do mês.
                </p>
              </div>
              <GradientButton onClick={() => setModal({ type: "quarterly" })} className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl">
                <Plus size={16} /> Nova meta
              </GradientButton>
            </div>
            <QuarterlyBoard
              yearlyGoals={yearlyGoals} quarterlyGoals={quarterlyGoals} monthlyGoals={monthlyGoals} tasks={tasks}
              colorOfYearly={colorOfYearly}
              quarterlyProgress={quarterlyProgress} quarterlyResult={quarterlyResult} quarterlyRealized={quarterlyRealized}
              monthlyProgress={monthlyProgress} monthlyResult={monthlyResult}
              onOpenQuarterly={(id) => setDetail({ level: "quarterly", id })}
              onOpenMonthly={(id) => { setView("monthly"); setDetail({ level: "monthly", id }); }}
              toggleTask={toggleTask} onOpenTask={(t) => setModal({ type: "editTask", task: t })}
              foco={foco} alternarFoco={alternarFoco} limparFoco={() => setFoco(null)} rotuloFoco={alvoDoFoco?.title}
            />
          </div>
        )}
        {view === "monthly" && !detail && (
          <GoalListView title="Metas Mensais" subtitle="O que precisa avançar este mês." items={mensaisVisiveis}
            progressFn={monthlyProgress} resultFn={monthlyResult} realizedFn={monthlyRealized}
            nameOf={nameOf} onOpen={(id) => setDetail({ level: "monthly", id })} onAdd={() => setModal({ type: "monthly" })}
            colorFn={(g) => colorOfYearly(yearlyOf(g.quarterly_goal_id)?.id)}
            originLabel={(g) => yearlyOfMonthly(g.id)?.title}
            parentLabel={(g) => quarterlyGoals.find((q) => q.id === g.quarterly_goal_id)?.title}
            foco={foco} rotuloFoco={alvoDoFoco?.title} limparFoco={() => setFoco(null)}
            onFocus={(id) => alternarFoco("m", id)}
            focoAtivoEm={(g) => foco?.nivel === "m" && foco.id === g.id} />
        )}

        {view === "yearly" && detail?.level === "yearly" && (
          <YearlyDetail goal={yearlyGoals.find((g) => g.id === detail.id)} quarterlyGoals={quarterlyGoals.filter((q) => q.yearly_goal_id === detail.id)}
            progressFn={quarterlyProgress} resultFn={quarterlyResult} realizedFn={quarterlyRealized}
            overallProgress={yearlyProgress(detail.id)} overallResult={yearlyResult(detail.id)} realized={yearlyRealized(detail.id)} nameOf={nameOf}
            onBack={() => setDetail(null)} onDelete={() => deleteGoal("yearly", detail.id)}
            onAddChild={() => setModal({ type: "quarterly", parentId: detail.id })}
            onBreakdown={() => setModal({ type: "breakdownQuarters", goal: yearlyGoals.find((g) => g.id === detail.id) })}
            limit={LIMITS.quarterly} limitReached={limitReached("quarterly", detail.id)} limitMsg={LIMIT_MSG.quarterly}
            color={colorOfYearly(detail.id)}
            onOpenChild={(id) => { setView("quarterly"); setDetail({ level: "quarterly", id }); }} />
        )}
        {view === "quarterly" && detail?.level === "quarterly" && (
          <QuarterlyDetail goal={quarterlyGoals.find((g) => g.id === detail.id)}
            parent={yearlyGoals.find((y) => y.id === quarterlyGoals.find((g) => g.id === detail.id)?.yearly_goal_id)}
            monthlyGoals={monthlyGoals.filter((m) => m.quarterly_goal_id === detail.id)}
            progressFn={monthlyProgress} resultFn={monthlyResult} realizedFn={monthlyRealized}
            overallProgress={quarterlyProgress(detail.id)} overallResult={quarterlyResult(detail.id)} realized={quarterlyRealized(detail.id)} nameOf={nameOf}
            onBack={() => setDetail(null)} onDelete={() => deleteGoal("quarterly", detail.id)}
            onAddChild={() => setModal({ type: "monthly", parentId: detail.id })}
            onBreakdown={() => setModal({ type: "breakdownMonths", goal: quarterlyGoals.find((g) => g.id === detail.id) })}
            limit={LIMITS.monthly} limitReached={limitReached("monthly", detail.id)} limitMsg={LIMIT_MSG.monthly}
            color={colorOfYearly(yearlyOf(detail.id)?.id)}
            onOpenChild={(id) => { setView("monthly"); setDetail({ level: "monthly", id }); }} />
        )}
        {view === "monthly" && detail?.level === "monthly" && (
          <MonthlyDetail goal={monthlyGoals.find((g) => g.id === detail.id)}
            parent={quarterlyGoals.find((q) => q.id === monthlyGoals.find((g) => g.id === detail.id)?.quarterly_goal_id)}
            root={yearlyOfMonthly(detail.id)}
            color={colorOfYearly(yearlyOfMonthly(detail.id)?.id)}
            tasks={tasks.filter((t) => t.monthly_goal_id === detail.id)}
            overallProgress={monthlyProgress(detail.id)} overallResult={monthlyResult(detail.id)} nameOf={nameOf}
            onBack={() => setDetail(null)} onDelete={() => deleteGoal("monthly", detail.id)}
            onAddTask={() => setModal({ type: "task", parentId: detail.id })}
            onSuggest={() => setModal({ type: "suggest", goal: monthlyGoals.find((g) => g.id === detail.id) })}
            onSaveRealized={(v) => updateGoal("monthly", detail.id, { realized_value: v })}
            toggleTask={toggleTask} deleteTask={deleteTask} openTask={(t) => setModal({ type: "editTask", task: t })} />
        )}

        {view === "settings" && <SettingsView profiles={profiles} />}
      </main>

      {modal && (
        <Modal onClose={() => setModal(null)}>
          {modal.type === "yearly" && (
            <GoalForm title="Nova meta anual" fields={["title", "description", "area", "owner_id", "target_value", "start_date", "end_date", "notes"]}
              profiles={profiles} onSubmit={(data) => addGoal("yearly", data)} onClose={() => setModal(null)} />
          )}
          {modal.type === "quarterly" && (
            <GoalForm title="Nova meta trimestral" fields={["title", "yearly_goal_id", "area", "owner_id", "target_value", "deadline", "next_action", "notes"]}
              profiles={profiles} parentOptions={yearlyGoals} parentKey="yearly_goal_id" defaultParent={modal.parentId}
              suggestFn={(d) => suggestQuarterlyTarget(yearlyGoals.find((y) => y.id === d.yearly_goal_id), d.deadline)}
              unitFrom={(d) => yearlyGoals.find((y) => y.id === d.yearly_goal_id)?.unit}
              onSubmit={(data) => addGoal("quarterly", data)} onClose={() => setModal(null)} />
          )}
          {modal.type === "monthly" && (
            <GoalForm title="Nova meta mensal" fields={["title", "quarterly_goal_id", "area", "owner_id", "target_value", "deadline", "next_action", "notes"]}
              profiles={profiles} parentOptions={quarterlyGoals} parentKey="quarterly_goal_id" defaultParent={modal.parentId}
              suggestFn={(d) => suggestMonthlyTarget(quarterlyGoals.find((q) => q.id === d.quarterly_goal_id))}
              unitFrom={(d) => quarterlyGoals.find((q) => q.id === d.quarterly_goal_id)?.unit}
              onSubmit={(data) => addGoal("monthly", data)} onClose={() => setModal(null)} />
          )}
          {modal.type === "task" && (
            <TaskForm title="Nova tarefa" profiles={profiles}
              onSubmit={(data) => addTask({ ...data, monthly_goal_id: modal.parentId })} onClose={() => setModal(null)} />
          )}
          {modal.type === "suggest" && (
            <SuggestTasksModal goal={modal.goal}
              parent={quarterlyGoals.find((q) => q.id === modal.goal?.quarterly_goal_id)}
              profiles={profiles} defaultOwner={session.user.id}
              onAdd={(rows) => addTasksBulk(rows)} onClose={() => setModal(null)} />
          )}
          {modal.type === "breakdownQuarters" && (
            <BreakdownModal level="quarterly" goal={modal.goal}
              plan={planQuarters(modal.goal, yearlyRealized(modal.goal.id))}
              limitLeft={LIMITS.quarterly - countFor("quarterly", modal.goal.id)}
              onClose={() => setModal(null)}
              onConfirm={(rows) => addGoalsBulk("quarterly", rows.map((r) => ({
                yearly_goal_id: modal.goal.id,
                title: `${r.label} — ${modal.goal.title}`,
                area: modal.goal.area,
                owner_id: modal.goal.owner_id,
                deadline: r.deadline,
                target_value: r.target === "" ? null : Number(r.target),
                unit: modal.goal.unit,
                status: "Não iniciada",
              })))} />
          )}
          {modal.type === "breakdownMonths" && (
            <BreakdownModal level="monthly" goal={modal.goal}
              plan={planMonths(modal.goal, quarterlyRealized(modal.goal.id))}
              limitLeft={LIMITS.monthly - countFor("monthly", modal.goal.id)}
              onClose={() => setModal(null)}
              onConfirm={(rows) => addGoalsBulk("monthly", rows.map((r) => ({
                quarterly_goal_id: modal.goal.id,
                // Tira o "T3/2026 — " herdado do trimestre para o título não virar uma fila de prefixos.
                title: `${r.label} — ${modal.goal.title.replace(/^T\d\/\d{4} — /, "")}`,
                area: modal.goal.area,
                owner_id: modal.goal.owner_id,
                deadline: r.deadline,
                target_value: r.target === "" ? null : Number(r.target),
                unit: modal.goal.unit,
                status: "Não iniciada",
              })))} />
          )}
          {modal.type === "editTask" && (
            <TaskForm title="Editar tarefa" initial={modal.task} profiles={profiles}
              onSubmit={(data) => updateTask(modal.task.id, data)}
              onDelete={() => { deleteTask(modal.task.id); setModal(null); }}
              onClose={() => setModal(null)} />
          )}
        </Modal>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Dashboard view                                                           */
/* ---------------------------------------------------------------------- */

function DashboardView({ overallYearly, overallQuarterly, overallMonthly, overallYearlyResult, overallQuarterlyResult, overallMonthlyResult, doneToday, pending, overdue, todayTasks, upcoming, goalsAtRisk, overloaded, history, nextActions, nameOf, toggleTask, openTask }) {
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  const totalTasks = doneToday + pending;

  return (
    <div>
      <div className="mb-7">
        <h1 className="text-[26px] font-semibold tracking-tight">{greeting}!</h1>
        <p className="text-sm mt-1" style={{ color: T.textMuted }}>
          {new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })}
        </p>
      </div>

      <p className="text-[11px] uppercase tracking-wide mb-2" style={{ color: T.textMuted }}>
        Execução — quanto do checklist foi feito
      </p>
      <div className="grid grid-cols-3 gap-3 mb-4">
        <MetricCard label="Meta anual" value={`${overallYearly}%`} tone="accent" />
        <MetricCard label="Meta trimestral" value={`${overallQuarterly}%`} tone="accent" />
        <MetricCard label="Meta mensal" value={`${overallMonthly}%`} tone="accent" />
      </div>

      <p className="text-[11px] uppercase tracking-wide mb-2" style={{ color: T.textMuted }}>
        Resultado — quanto do valor foi atingido
      </p>
      <div className="grid grid-cols-3 gap-3 mb-4">
        <MetricCard label="Meta anual" value={overallYearlyResult === null ? "—" : `${overallYearlyResult}%`} tone="green" />
        <MetricCard label="Meta trimestral" value={overallQuarterlyResult === null ? "—" : `${overallQuarterlyResult}%`} tone="green" />
        <MetricCard label="Meta mensal" value={overallMonthlyResult === null ? "—" : `${overallMonthlyResult}%`} tone="green" />
      </div>
      <div className="grid grid-cols-3 gap-3 mb-7">
        <MetricCard label="Concluídas hoje" value={doneToday} tone="green" />
        <MetricCard label="Pendentes" value={pending} tone="gray" />
        <MetricCard label="Atrasadas" value={overdue.length} tone="red" />
      </div>

      {nextActions.length > 0 && (
        <Panel className="p-5 mb-6">
          <div className="flex items-center gap-2 mb-3">
            <Flag size={15} style={{ color: T.accentText }} />
            <h3 className="font-semibold text-[14px]">Próximas ações</h3>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {nextActions.map((a) => (
              <div key={a.id} className="rounded-xl p-3" style={{ border: `1px solid ${T.panelBorder}`, background: "#0E1019" }}>
                <p className="text-[11px] mb-1" style={{ color: T.textMuted }}>{a.goalTitle}</p>
                <p className="text-[13.5px] font-medium leading-snug">{a.next_action}</p>
              </div>
            ))}
          </div>
        </Panel>
      )}

      <div className="grid grid-cols-3 gap-5">
        <div className="col-span-2 flex flex-col gap-5">
          <Panel className="p-5">
            <h3 className="font-semibold text-[14px] mb-3">O que preciso fazer hoje</h3>
            {todayTasks.length === 0 ? <EmptyState text="Nenhuma tarefa para hoje. Bom trabalho!" /> : (
              <div className="flex flex-col">
                {todayTasks.map((t, i) => (
                  <div key={t.id} style={{ borderTop: i === 0 ? "none" : `1px solid ${T.panelBorder}` }}>
                    <TaskRow task={t} nameOf={nameOf} onToggle={() => toggleTask(t)} onOpen={() => openTask(t)} />
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel className="p-5">
            <div className="flex items-center gap-2 mb-3">
              <AlertTriangle size={14} style={{ color: T.red }} />
              <h3 className="font-semibold text-[14px]">Tarefas atrasadas</h3>
            </div>
            {overdue.length === 0 ? <EmptyState text="Nada atrasado no momento." /> : (
              <div className="flex flex-col">
                {[...overdue].sort((a, b) => a.deadline.localeCompare(b.deadline)).map((t, i) => (
                  <div key={t.id} style={{ borderTop: i === 0 ? "none" : `1px solid ${T.panelBorder}` }}>
                    <TaskRow task={t} nameOf={nameOf} onToggle={() => toggleTask(t)} onOpen={() => openTask(t)} showDate />
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel className="p-5">
            <h3 className="font-semibold text-[14px] mb-3">Evolução — últimos 30 dias</h3>
            <div style={{ width: "100%", height: 180 }}>
              <ResponsiveContainer>
                <LineChart data={history} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="lineGradient" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor={T.accentFrom} />
                      <stop offset="100%" stopColor={T.accentTo} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="#1C1E2B" />
                  <XAxis dataKey="date" tickFormatter={(d) => fmtDate(d)} interval={5} tick={{ fontSize: 11, fill: T.textMuted }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: T.textMuted }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip labelFormatter={(d) => fmtDate(d)} formatter={(v) => [v, "Concluídas"]} contentStyle={{ fontSize: 12, borderRadius: 8, border: `1px solid ${T.panelBorder}`, background: T.panel, color: T.textPrimary }} itemStyle={{ color: T.textPrimary }} labelStyle={{ color: T.textMuted }} />
                  <Line type="monotone" dataKey="count" stroke="url(#lineGradient)" strokeWidth={2.5} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        </div>

        <div className="flex flex-col gap-5">
          <Panel className="p-5">
            <h3 className="font-semibold text-[14px] mb-3">Próximos vencimentos</h3>
            <VencimentoGroup label="Hoje" tasks={upcoming(0)} nameOf={nameOf} />
            <VencimentoGroup label="Amanhã" tasks={upcoming(1).filter((t) => daysBetween(todayStr(), t.deadline) === 1)} nameOf={nameOf} />
            <VencimentoGroup label="Próximos 7 dias" tasks={upcoming(7).filter((t) => daysBetween(todayStr(), t.deadline) > 1)} nameOf={nameOf} />
          </Panel>

          <Panel className="p-5">
            <div className="flex items-center gap-2 mb-3">
              <TrendingUp size={14} style={{ color: T.red }} />
              <h3 className="font-semibold text-[14px]">Metas em risco</h3>
            </div>
            {goalsAtRisk.length === 0 ? <EmptyState text="Nenhuma meta em risco." /> : (
              <div className="flex flex-col gap-3">
                {goalsAtRisk.map((g) => (
                  <div key={g.id + g.level} className="rounded-xl p-3" style={{ border: `1px solid ${T.panelBorder}`, background: "#0E1019" }}>
                    <div className="flex items-center justify-between mb-1.5">
                      <p className="text-[13px] font-medium leading-tight pr-2">{g.title}</p>
                      <span className="text-[10px] shrink-0" style={{ color: T.textMuted }}>{g.level}</span>
                    </div>
                    <ProgressBar value={g.progress} tone="red" size="sm" />
                    <div className="flex items-center justify-between mt-1.5">
                      <span className="text-[11px]" style={{ color: T.textMuted }}>{g.progress}% concluído</span>
                      <span className="text-[11px]" style={{ color: T.textMuted }}>esperado {g.expected}%</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel className="p-5">
            <div className="flex items-center gap-2 mb-3">
              <Users size={14} style={{ color: T.textSecondary }} />
              <h3 className="font-semibold text-[14px]">Sobrecarga</h3>
            </div>
            {overloaded.length === 0 ? <EmptyState text="Carga de trabalho equilibrada." /> : (
              <div className="flex flex-col gap-2">
                {overloaded.map(([id, n]) => (
                  <div key={id} className="flex items-center gap-2.5">
                    <Avatar name={nameOf(id)} size={26} />
                    <span className="text-[13px] flex-1">{nameOf(id)}</span>
                    <span className="text-[12px] font-medium" style={{ color: T.amber }}>{n} tarefas ativas</span>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel className="p-5">
            <h3 className="font-semibold text-[14px] mb-3">Indicadores rápidos</h3>
            <div className="grid grid-cols-2 gap-y-2 text-[13px]">
              <span style={{ color: T.textMuted }}>Total de tarefas</span><span className="text-right font-medium">{totalTasks}</span>
              <span style={{ color: T.textMuted }}>Concluídas</span><span className="text-right font-medium">{doneToday}</span>
              <span style={{ color: T.textMuted }}>Em andamento</span><span className="text-right font-medium">{pending - overdue.length}</span>
              <span style={{ color: T.textMuted }}>Atrasadas</span><span className="text-right font-medium">{overdue.length}</span>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function VencimentoGroup({ label, tasks, nameOf }) {
  if (tasks.length === 0) return null;
  return (
    <div className="mb-3 last:mb-0">
      <p className="text-[11px] uppercase tracking-wide mb-1.5" style={{ color: T.textMuted }}>{label}</p>
      <div className="flex flex-col gap-1.5">
        {tasks.map((t) => (
          <div key={t.id} className="flex items-center gap-2 text-[13px]">
            <Circle size={7} style={{ color: T.textMuted }} fill="currentColor" />
            <span className="truncate flex-1">{t.name}</span>
            <span className="text-[11px] shrink-0" style={{ color: T.textMuted }}>{nameOf(t.owner_id)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function MetricCard({ label, value, tone }) {
  const isAccent = tone === "accent";
  const solids = { green: T.green, red: T.red, gray: T.textSecondary };
  return (
    <Panel className="p-4">
      <p className="text-[12px] mb-1.5" style={{ color: T.textMuted }}>{label}</p>
      {isAccent ? (
        <p className="text-[24px] font-semibold" style={{ background: GRADIENT, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>{value}</p>
      ) : (
        <p className="text-[24px] font-semibold" style={{ color: solids[tone] }}>{value}</p>
      )}
    </Panel>
  );
}

function TaskRow({ task, nameOf, onToggle, onOpen, showDate }) {
  const pr = priorityColor[task.priority];
  return (
    <div className="flex items-center gap-3 py-2.5 group">
      <button onClick={onToggle} className="shrink-0">
        {task.status === "Concluída" ? <CheckCircle2 size={19} style={{ color: T.green }} /> : <Circle size={19} style={{ color: T.textMuted }} />}
      </button>
      <button onClick={onOpen} className="flex-1 text-left min-w-0">
        <p className="text-[13.5px] truncate" style={{ color: task.status === "Concluída" ? T.textMuted : T.textPrimary, textDecoration: task.status === "Concluída" ? "line-through" : "none" }}>{task.name}</p>
      </button>
      <span className="text-[12px] shrink-0 w-16 truncate" style={{ color: T.textMuted }}>{nameOf(task.owner_id)}</span>
      <Pill label={task.priority} tone={pr} />
      {showDate && <span className="text-[11px] shrink-0 w-14 text-right" style={{ color: T.red }}>{fmtDate(task.deadline)}</span>}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Goal list & detail views                                                */
/* ---------------------------------------------------------------------- */

function GoalListView({ title, subtitle, items, progressFn, resultFn, realizedFn, nameOf, onOpen, onAdd, parentLabel, originLabel, colorFn, limit, limitReached, limitMsg, foco, rotuloFoco, limparFoco, onFocus, focoAtivoEm }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">{title}</h1>
          <p className="text-sm mt-1" style={{ color: T.textMuted }}>
            {subtitle}{limit ? ` ${items.length} de ${limit}.` : ""}
          </p>
        </div>
        {limitReached ? (
          <span className="text-[12px] px-3 py-2 rounded-xl" style={{ background: T.amberBg, color: T.amber }} title={limitMsg}>
            Limite de {limit} atingido
          </span>
        ) : (
          <GradientButton onClick={onAdd} className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl"><Plus size={16} /> Nova meta</GradientButton>
        )}
      </div>
      {foco && rotuloFoco && <FocusBanner label={rotuloFoco} onClear={limparFoco} />}
      {items.length === 0 ? (
        <Panel className="p-10"><EmptyState text="Nenhuma meta cadastrada ainda." /></Panel>
      ) : (
        <div className="grid grid-cols-2 gap-4">
          {items.map((g) => {
            const progress = progressFn(g.id);
            const result = resultFn ? resultFn(g.id) : 0;
            const hasTarget = Number(g.target_value) > 0;
            const cor = colorFn ? colorFn(g) : T.accentText;
            const st = statusColor[g.status] || statusColor["Não iniciada"];
            return (
              <Panel key={g.id} stripe={cor} className="p-5 cursor-pointer transition-colors">
                <div onClick={() => onOpen(g.id)}>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <p className="font-semibold text-[15px] leading-snug flex-1">{g.title}</p>
                    {onFocus && (
                      <SoloButton ativo={focoAtivoEm?.(g)} onClick={() => onFocus(g.id)} size={14}
                        title={focoAtivoEm?.(g) ? "Mostrar todas as metas do mês" : "Só esta — esconde as outras"} />
                    )}
                    <ChevronRight size={16} className="shrink-0 mt-1" style={{ color: T.textMuted }} />
                  </div>
                  {originLabel && originLabel(g) && <div className="mb-1"><OriginBadge color={cor} label={originLabel(g)} /></div>}
                  {parentLabel && parentLabel(g) && (
                    <p className="text-[11px] mb-2 truncate pl-[13px]" style={{ color: T.textMuted }}>via {parentLabel(g)}</p>
                  )}
                  {hasTarget && (
                    <p className="text-[12.5px] mb-3 font-medium" style={{ color: cor }}>
                      {realizedFn ? `${fmtValue(realizedFn(g.id), g.unit)} de ` : "Meta: "}{fmtValue(g.target_value, g.unit)}
                    </p>
                  )}
                  <DualBars progress={progress} result={result} hasTarget={hasTarget} />
                  <div className="flex items-center justify-between mt-3">
                    <div className="flex items-center gap-2">
                      <Avatar name={nameOf(g.owner_id)} size={22} />
                      <span className="text-[12px]" style={{ color: T.textMuted }}>{g.area}</span>
                    </div>
                    <Pill label={g.status} tone={st} />
                  </div>
                </div>
              </Panel>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* Duas barrinhas lado a lado: execução (checklist) e resultado (valor). */
function DualBars({ progress, result, hasTarget, labelWidth = 62, showPct = true }) {
  const tone = (v) => (v >= 70 ? "green" : v >= 40 ? "accent" : "amber");
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] shrink-0" style={{ color: T.textMuted, width: labelWidth }}>Execução</span>
        <div className="flex-1"><ProgressBar value={progress} size="sm" tone={tone(progress)} /></div>
        {showPct && <span className="text-[10px] w-8 text-right shrink-0" style={{ color: T.textMuted }}>{progress}%</span>}
      </div>
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] shrink-0" style={{ color: T.textMuted, width: labelWidth }}>Resultado</span>
        <div className="flex-1"><ProgressBar value={hasTarget ? result : 0} size="sm" tone={hasTarget ? tone(result) : "gray"} /></div>
        {showPct && <span className="text-[10px] w-8 text-right shrink-0" style={{ color: T.textMuted }}>{hasTarget ? `${result}%` : "—"}</span>}
      </div>
    </div>
  );
}

/* Painel das trimestrais: agrupado pela meta anual de origem, e com as
   metas do mês recolhidas dentro de cada trimestre até o usuário abrir.
   A tela responde "o que cada trimestre precisa entregar" — o detalhe
   do mês só aparece quando pedido. */
/* Setinha de recolher/expandir. Desabilita quando não há nada dentro,
   em vez de abrir um vazio. */
function Caret({ open, empty, onClick, color, size = 15, title }) {
  return (
    <button
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      disabled={empty}
      title={title}
      className="shrink-0 p-1 rounded-lg disabled:opacity-25"
      style={{ color: open ? color : T.textMuted }}
    >
      {open ? <ChevronDown size={size} /> : <ChevronRight size={size} />}
    </button>
  );
}

function QuarterlyBoard({
  yearlyGoals, quarterlyGoals, monthlyGoals, tasks, colorOfYearly,
  quarterlyProgress, quarterlyResult, quarterlyRealized,
  monthlyProgress, monthlyResult, onOpenQuarterly, onOpenMonthly, toggleTask, onOpenTask,
  foco, alternarFoco, limparFoco, rotuloFoco,
}) {
  // Um único mapa para os três níveis — os ids são UUIDs, não colidem.
  const [open, setOpen] = useState({});
  const toggle = (id) => setOpen((p) => ({ ...p, [id]: !abertoDe(id) }));

  const grupos = yearlyGoals
    .map((y) => ({ yearly: y, items: quarterlyGoals.filter((q) => q.yearly_goal_id === y.id) }))
    .filter((g) => g.items.length > 0);

  // Trimestral cuja meta anual sumiu não pode simplesmente desaparecer da tela.
  const orfas = quarterlyGoals.filter((q) => !yearlyGoals.some((y) => y.id === q.yearly_goal_id));

  const gruposIds = [...yearlyGoals.map((y) => y.id), "orfas"];
  const todosIds = [...gruposIds, ...quarterlyGoals.map((q) => q.id), ...monthlyGoals.map((m) => m.id)];

  /* Grupo anual abre por padrão: a tela precisa mostrar algo ao abrir.
     Trimestre e mês começam fechados — é o detalhe que se pede. */
  const abertoDe = (id) => open[id] ?? gruposIds.includes(id);
  const algumAberto = todosIds.some(abertoDe);
  const setTodos = (v) => setOpen(Object.fromEntries(todosIds.map((id) => [id, v])));

  /* Foco esconde os irmãos de verdade, removendo-os da tela. Recolher
     (open) só esconde os FILHOS de um card — o card em si continua ali.
     Sumir com os outros trimestres exige filtrar o que é renderizado. */
  const trimestreDoFoco =
    foco?.nivel === "q" ? foco.id
      : foco?.nivel === "m" ? monthlyGoals.find((m) => m.id === foco.id)?.quarterly_goal_id
        : null;
  const grupoDoFoco = trimestreDoFoco
    ? quarterlyGoals.find((q) => q.id === trimestreDoFoco)?.yearly_goal_id || "orfas"
    : null;

  // Abre o caminho até o alvo, senão o foco cairia num card fechado.
  useEffect(() => {
    if (!foco) return;
    const trimestre = foco.nivel === "q" ? foco.id : monthlyGoals.find((m) => m.id === foco.id)?.quarterly_goal_id;
    if (!trimestre) return;
    const grupo = quarterlyGoals.find((q) => q.id === trimestre)?.yearly_goal_id || "orfas";
    setOpen((p) => ({ ...p, [grupo]: true, [trimestre]: true, ...(foco.nivel === "m" ? { [foco.id]: true } : {}) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foco]);

  if (quarterlyGoals.length === 0) {
    return (
      <Panel className="p-10">
        <EmptyState text="Nenhuma meta trimestral ainda. Crie uma meta anual — o desdobramento acontece sozinho." />
      </Panel>
    );
  }

  const linhaTarefa = (t, cor) => (
    <div key={t.id} className="flex items-center gap-2.5 py-1.5">
      <button onClick={() => toggleTask(t)} className="shrink-0" title={t.status === "Concluída" ? "Desmarcar" : "Marcar como concluída"}>
        {t.status === "Concluída"
          ? <CheckCircle2 size={16} style={{ color: T.green }} />
          : <Circle size={16} style={{ color: T.textMuted }} />}
      </button>
      <button onClick={() => onOpenTask(t)} className="flex-1 text-left min-w-0">
        <p className="text-[12.5px] truncate" style={{
          color: t.status === "Concluída" ? T.textMuted : T.textPrimary,
          textDecoration: t.status === "Concluída" ? "line-through" : "none",
        }}>{t.name}</p>
      </button>
      <Pill label={t.priority} tone={priorityColor[t.priority] || priorityColor["Média"]} />
      <span className="text-[10.5px] w-12 text-right shrink-0" style={{ color: T.textMuted }}>{fmtDate(t.deadline)}</span>
    </div>
  );

  const bloco = (yearly, items, cor) => {
    const chave = yearly?.id || "orfas";
    const grupoAberto = abertoDe(chave);
    return (
      <div key={chave}>
        <div
          className="flex items-center gap-1.5 mb-3 pb-2 cursor-pointer"
          style={{ borderBottom: `1px solid ${T.panelBorder}` }}
          onClick={() => toggle(chave)}
        >
          <Caret open={grupoAberto} onClick={() => toggle(chave)} color={cor} size={16}
            title={grupoAberto ? "Recolher esta meta anual" : "Ver os trimestres"} />
          <span className="rounded-full shrink-0" style={{ width: 9, height: 9, background: cor }} />
          <h3 className="text-[13.5px] font-semibold truncate ml-1">{yearly ? yearly.title : "Sem meta anual"}</h3>
          <span className="text-[11.5px] shrink-0" style={{ color: T.textMuted }}>
            {yearly && Number(yearly.target_value) > 0 ? `${fmtValue(yearly.target_value, yearly.unit)} · ` : ""}
            {items.length} {items.length === 1 ? "trimestre" : "trimestres"}
          </span>
        </div>

        {grupoAberto && (
          <div className="flex flex-col gap-2.5">
            {(foco ? items.filter((q) => q.id === trimestreDoFoco) : items).map((q) => {
              const todasFilhas = monthlyGoals.filter((m) => m.quarterly_goal_id === q.id);
              const filhas = foco?.nivel === "m" ? todasFilhas.filter((m) => m.id === foco.id) : todasFilhas;
              const aberto = abertoDe(q.id);
              const temAlvo = Number(q.target_value) > 0;
              const st = statusColor[q.status] || statusColor["Não iniciada"];
              return (
                <div key={q.id}>
                  <Panel stripe={cor} className="p-4">
                    <div className="flex items-start gap-2.5">
                      <Caret open={aberto} empty={todasFilhas.length === 0} onClick={() => toggle(q.id)} color={cor}
                        title={todasFilhas.length === 0 ? "Sem metas do mês" : aberto ? "Recolher" : "Ver metas do mês"} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2 mb-1">
                          <button onClick={() => onOpenQuarterly(q.id)} className="text-left min-w-0 flex-1">
                            <p className="text-[14px] font-semibold leading-snug truncate">{q.title}</p>
                          </button>
                          <SoloButton ativo={foco?.nivel === "q" && foco.id === q.id} onClick={() => alternarFoco("q", q.id)}
                            title={foco?.nivel === "q" && foco.id === q.id ? "Mostrar todos os trimestres" : "Só este trimestre — esconde os outros"} />
                          <Pill label={q.status} tone={st} />
                        </div>
                        <div className="flex items-center gap-2 mb-2.5 text-[11.5px]" style={{ color: T.textMuted }}>
                          {temAlvo && (
                            <span className="font-medium" style={{ color: cor }}>
                              {fmtValue(quarterlyRealized(q.id), q.unit)} de {fmtValue(q.target_value, q.unit)}
                            </span>
                          )}
                          <span>até {fmtDate(q.deadline)}</span>
                          <span>·</span>
                          <button onClick={() => toggle(q.id)} disabled={todasFilhas.length === 0} className="disabled:cursor-default" style={{ color: todasFilhas.length ? cor : T.textMuted }}>
                            {todasFilhas.length} {todasFilhas.length === 1 ? "meta do mês" : "metas do mês"}
                          </button>
                        </div>
                        <DualBars progress={quarterlyProgress(q.id)} result={quarterlyResult(q.id)} hasTarget={temAlvo} />
                      </div>
                    </div>
                  </Panel>

                  {aberto && filhas.length > 0 && (
                    <div className="mt-1.5 ml-7 flex flex-col gap-1.5">
                      {filhas.map((m) => {
                        const mAlvo = Number(m.target_value) > 0;
                        const mAberto = abertoDe(m.id);
                        const suasTarefas = tasks.filter((t) => t.monthly_goal_id === m.id);
                        const feitas = suasTarefas.filter((t) => t.status === "Concluída").length;
                        return (
                          <div key={m.id} className="rounded-xl overflow-hidden"
                            style={{ background: "#0E1019", border: `1px solid ${T.panelBorder}`, borderLeft: `2px solid ${tint(cor, 0.5)}` }}>
                            <div className="px-2.5 py-2.5 flex items-center gap-2">
                              <Caret open={mAberto} empty={suasTarefas.length === 0} onClick={() => toggle(m.id)} color={cor} size={13}
                                title={suasTarefas.length === 0 ? "Sem tarefas" : mAberto ? "Recolher tarefas" : "Ver tarefas"} />
                              <div className="min-w-0 flex-1">
                                <p className="text-[12.5px] font-medium truncate">{m.title}</p>
                                <p className="text-[11px]" style={{ color: T.textMuted }}>
                                  {mAlvo ? `${fmtValue(m.realized_value, m.unit)} de ${fmtValue(m.target_value, m.unit)}` : "sem valor"}
                                  {" · "}até {fmtDate(m.deadline)}
                                  {suasTarefas.length > 0 && ` · ${feitas}/${suasTarefas.length} tarefas`}
                                </p>
                              </div>
                              <div className="w-[150px] shrink-0">
                                <DualBars progress={monthlyProgress(m.id)} result={monthlyResult(m.id)} hasTarget={mAlvo} labelWidth={48} showPct={false} />
                              </div>
                              <SoloButton ativo={foco?.nivel === "m" && foco.id === m.id} onClick={() => alternarFoco("m", m.id)}
                                title={foco?.nivel === "m" && foco.id === m.id ? "Mostrar todos os meses" : "Só este mês — esconde os outros"} />
                              <button onClick={() => onOpenMonthly(m.id)} className="shrink-0 p-1 rounded-lg" title="Abrir a meta do mês" style={{ color: T.textMuted }}>
                                <ChevronRight size={13} />
                              </button>
                            </div>

                            {mAberto && suasTarefas.length > 0 && (
                              <div className="px-3 pb-2.5 pl-9" style={{ borderTop: `1px solid ${T.panelBorder}` }}>
                                <div className="pt-1.5 flex flex-col">{suasTarefas.map((t) => linhaTarefa(t, cor))}</div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  // Sob foco, só o ramo que leva até o alvo continua na tela.
  const gruposVisiveis = foco ? grupos.filter((g) => g.yearly.id === grupoDoFoco) : grupos;
  const orfasVisiveis = foco ? (grupoDoFoco === "orfas" ? orfas : []) : orfas;

  return (
    <div>
      {foco ? (
        <FocusBanner label={rotuloFoco} onClear={limparFoco} />
      ) : (
        <div className="flex justify-end mb-3">
          <button onClick={() => setTodos(!algumAberto)} className="text-[12px] font-medium" style={{ color: T.accentText }}>
            {algumAberto ? "Recolher tudo" : "Expandir tudo"}
          </button>
        </div>
      )}
      <div className="flex flex-col gap-7">
        {gruposVisiveis.map(({ yearly, items }) => bloco(yearly, items, colorOfYearly(yearly.id)))}
        {orfasVisiveis.length > 0 && bloco(null, orfasVisiveis, T.textMuted)}
      </div>
    </div>
  );
}

function DetailHeader({ label, title, description, owner, area, status, deadlineText, onBack, onDelete, progress, result, valueText, color, origin }) {
  const st = statusColor[status] || statusColor["Não iniciada"];
  return (
    <div className="mb-6">
      <button onClick={onBack} className="flex items-center gap-1 text-sm mb-4" style={{ color: T.textMuted }}><ChevronLeft size={16} /> {label}</button>
      <div className="flex items-start justify-between">
        <div className="max-w-[600px]" style={color ? { borderLeft: `3px solid ${color}`, paddingLeft: 14 } : undefined}>
          {origin && (
            <div className="mb-1.5">
              <span className="text-[11px]" style={{ color: T.textMuted }}>Deriva de </span>
              <span className="text-[11px] font-medium" style={{ color }}>{origin}</span>
            </div>
          )}
          <h1 className="text-[22px] font-semibold tracking-tight mb-1.5">{title}</h1>
          {description && <p className="text-sm mb-3" style={{ color: T.textMuted }}>{description}</p>}
          <div className="flex items-center gap-3 flex-wrap">
            <Pill label={status} tone={st} />
            <div className="flex items-center gap-1.5 text-[12px]" style={{ color: T.textMuted }}><Avatar name={owner} size={20} /> {owner}</div>
            <span className="text-[12px]" style={{ color: T.textMuted }}>{area}</span>
            <span className="text-[12px]" style={{ color: T.textMuted }}>{deadlineText}</span>
          </div>
        </div>
        <IconButton icon={Trash2} onClick={onDelete} title="Excluir" />
      </div>
      <div className="mt-4 max-w-[420px] flex flex-col gap-3">
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[12px]" style={{ color: T.textMuted }}>Execução — checklist concluído</span>
            <span className="text-[12px] font-medium">{progress}%</span>
          </div>
          <ProgressBar value={progress} tone={progress >= 70 ? "green" : progress >= 40 ? "accent" : "amber"} />
        </div>
        {valueText && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[12px]" style={{ color: T.textMuted }}>Resultado — {valueText}</span>
              <span className="text-[12px] font-medium">{result}%</span>
            </div>
            <ProgressBar value={result} tone={result >= 70 ? "green" : result >= 40 ? "accent" : "amber"} />
          </div>
        )}
      </div>
    </div>
  );
}

function ChildHeader({ label, count, limit, limitReached, limitMsg, onAdd, onBreakdown }) {
  return (
    <div className="flex items-center justify-between mb-3">
      <h3 className="font-semibold text-[14px]">
        {label} <span className="font-normal text-[12px]" style={{ color: T.textMuted }}>({count} de {limit})</span>
      </h3>
      {limitReached ? (
        <span className="text-[12px]" style={{ color: T.amber }} title={limitMsg}>Limite de {limit} atingido</span>
      ) : (
        <div className="flex items-center gap-4">
          {onBreakdown && (
            <button onClick={onBreakdown} className="flex items-center gap-1 text-[13px] font-medium" style={{ color: T.accentText }}>
              <Sparkles size={14} /> Desdobrar
            </button>
          )}
          <button onClick={onAdd} className="flex items-center gap-1 text-[13px] font-medium" style={{ color: T.accentText }}><Plus size={14} /> Adicionar</button>
        </div>
      )}
    </div>
  );
}

/* Convite ao desdobramento: aparece quando a meta ainda não tem filhas.
   É o caminho principal — criar uma a uma é a exceção. */
function BreakdownInvite({ level, onBreakdown }) {
  const alvo = level === "quarterly" ? "trimestres" : "meses";
  return (
    <Panel className="p-6 text-center">
      <div className="w-10 h-10 rounded-xl flex items-center justify-center mx-auto mb-3" style={{ background: GRADIENT }}>
        <Sparkles size={18} color="#fff" />
      </div>
      <p className="text-[14px] font-medium mb-1">Desdobrar automaticamente em {alvo}</p>
      <p className="text-[12.5px] mb-4 max-w-[380px] mx-auto" style={{ color: T.textMuted }}>
        O valor da meta é dividido pelos {alvo} que ela cobre. Você confere e ajusta antes de criar.
      </p>
      <GradientButton onClick={onBreakdown} className="px-4 py-2.5 rounded-xl">Desdobrar em {alvo}</GradientButton>
    </Panel>
  );
}

function YearlyDetail({ goal, quarterlyGoals, progressFn, resultFn, realizedFn, overallProgress, overallResult, realized, nameOf, onBack, onDelete, onAddChild, onBreakdown, onOpenChild, limit, limitReached, limitMsg, color }) {
  if (!goal) return null;
  const hasTarget = Number(goal.target_value) > 0;
  return (
    <div>
      <DetailHeader label="Metas Anuais" title={goal.title} description={goal.description} owner={nameOf(goal.owner_id)} area={goal.area} status={goal.status}
        deadlineText={`${fmtDate(goal.start_date)} — ${fmtDate(goal.end_date)}`} onBack={onBack} onDelete={onDelete}
        progress={overallProgress} result={overallResult} color={color}
        valueText={hasTarget ? `${fmtValue(realized, goal.unit)} de ${fmtValue(goal.target_value, goal.unit)}` : ""} />
      <ChildHeader label="Metas trimestrais relacionadas" count={quarterlyGoals.length} limit={limit} limitReached={limitReached} limitMsg={limitMsg}
        onAdd={onAddChild} onBreakdown={quarterlyGoals.length > 0 ? onBreakdown : null} />
      {quarterlyGoals.length === 0 ? (
        <BreakdownInvite level="quarterly" onBreakdown={onBreakdown} />
      ) : (
        <ChildGoalList items={quarterlyGoals} progressFn={progressFn} resultFn={resultFn} realizedFn={realizedFn} nameOf={nameOf} onOpen={onOpenChild} color={color} />
      )}
    </div>
  );
}

function QuarterlyDetail({ goal, parent, monthlyGoals, progressFn, resultFn, realizedFn, overallProgress, overallResult, realized, nameOf, onBack, onDelete, onAddChild, onBreakdown, onOpenChild, limit, limitReached, limitMsg, color }) {
  if (!goal) return null;
  const hasTarget = Number(goal.target_value) > 0;
  return (
    <div>
      <DetailHeader label="Metas Trimestrais" title={goal.title} owner={nameOf(goal.owner_id)} area={goal.area} status={goal.status}
        deadlineText={`até ${fmtDate(goal.deadline)}`} onBack={onBack} onDelete={onDelete}
        progress={overallProgress} result={overallResult} color={color} origin={parent?.title}
        valueText={hasTarget ? `${fmtValue(realized, goal.unit)} de ${fmtValue(goal.target_value, goal.unit)}` : ""} />
      {goal.next_action && (
        <div className="mb-6 rounded-xl p-3.5 flex items-center gap-2.5 max-w-[500px]" style={{ border: `1px solid ${T.accentBorder}`, background: T.accentBg }}>
          <Flag size={14} className="shrink-0" style={{ color: T.accentText }} />
          <div><p className="text-[11px] font-medium" style={{ color: T.accentText }}>Próxima ação</p><p className="text-[13.5px]">{goal.next_action}</p></div>
        </div>
      )}
      <ChildHeader label="Metas mensais relacionadas" count={monthlyGoals.length} limit={limit} limitReached={limitReached} limitMsg={limitMsg}
        onAdd={onAddChild} onBreakdown={monthlyGoals.length > 0 ? onBreakdown : null} />
      {monthlyGoals.length === 0 ? (
        <BreakdownInvite level="monthly" onBreakdown={onBreakdown} />
      ) : (
        <ChildGoalList items={monthlyGoals} progressFn={progressFn} resultFn={resultFn} realizedFn={realizedFn} nameOf={nameOf} onOpen={onOpenChild} color={color} />
      )}
    </div>
  );
}

function MonthlyDetail({ goal, parent, root, tasks, overallProgress, overallResult, nameOf, onBack, onDelete, onAddTask, onSuggest, onSaveRealized, toggleTask, deleteTask, openTask, color }) {
  const [filter, setFilter] = useState("Todas");
  if (!goal) return null;
  const filtered = filter === "Todas" ? tasks : tasks.filter((t) => t.status === filter);
  const hasTarget = Number(goal.target_value) > 0;
  // Caminho inteiro: a mensal deriva do trimestre, que deriva do ano.
  const origem = [root?.title, parent?.title].filter(Boolean).join(" › ");
  return (
    <div>
      <DetailHeader label="Metas Mensais" title={goal.title} owner={nameOf(goal.owner_id)} area={goal.area} status={goal.status}
        deadlineText={`até ${fmtDate(goal.deadline)}`} onBack={onBack} onDelete={onDelete}
        progress={overallProgress} result={overallResult} color={color} origin={origem}
        valueText={hasTarget ? `${fmtValue(goal.realized_value, goal.unit)} de ${fmtValue(goal.target_value, goal.unit)}` : ""} />
      {hasTarget && <RealizedCard goal={goal} onSave={onSaveRealized} />}
      {goal.next_action && (
        <div className="mb-6 rounded-xl p-3.5 flex items-center gap-2.5 max-w-[500px]" style={{ border: `1px solid ${T.accentBorder}`, background: T.accentBg }}>
          <Flag size={14} className="shrink-0" style={{ color: T.accentText }} />
          <div><p className="text-[11px] font-medium" style={{ color: T.accentText }}>Próxima ação</p><p className="text-[13.5px]">{goal.next_action}</p></div>
        </div>
      )}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-1 rounded-lg p-1" style={{ background: "#161925" }}>
          {["Todas", ...TASK_STATUS].map((s) => (
            <button key={s} onClick={() => setFilter(s)} className="px-2.5 py-1 rounded-md text-[12px] font-medium transition-colors" style={filter === s ? { background: T.panel, color: T.textPrimary } : { color: T.textMuted }}>{s}</button>
          ))}
        </div>
        <div className="flex items-center gap-4">
          <button onClick={onSuggest} className="flex items-center gap-1 text-[13px] font-medium" style={{ color: T.accentText }}><Sparkles size={14} /> Sugerir tarefas</button>
          <button onClick={onAddTask} className="flex items-center gap-1 text-[13px] font-medium" style={{ color: T.accentText }}><Plus size={14} /> Nova tarefa</button>
        </div>
      </div>
      <Panel className="p-5">
        {filtered.length === 0 ? <EmptyState text="Nenhuma tarefa nesta categoria." /> : (
          <div className="flex flex-col">
            {filtered.map((t, i) => (
              <div key={t.id} className="flex items-center gap-3 py-2.5 group" style={{ borderTop: i === 0 ? "none" : `1px solid ${T.panelBorder}` }}>
                <button onClick={() => toggleTask(t)} className="shrink-0">
                  {t.status === "Concluída" ? <CheckCircle2 size={19} style={{ color: T.green }} /> : <Circle size={19} style={{ color: T.textMuted }} />}
                </button>
                <button onClick={() => openTask(t)} className="flex-1 text-left min-w-0">
                  <p className="text-[13.5px] truncate" style={{ color: t.status === "Concluída" ? T.textMuted : T.textPrimary, textDecoration: t.status === "Concluída" ? "line-through" : "none" }}>{t.name}</p>
                </button>
                <Avatar name={nameOf(t.owner_id)} size={22} />
                <Pill label={t.priority} tone={priorityColor[t.priority]} />
                <span className="text-[11.5px] w-16 text-right shrink-0" style={{ color: T.textMuted }}>{fmtDate(t.deadline)}</span>
                <IconButton icon={Trash2} onClick={() => deleteTask(t.id)} title="Excluir tarefa" />
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}

/* Lançamento do valor realizado. Só existe na meta mensal —
   trimestral e anual somam o que foi lançado aqui embaixo. */
function RealizedCard({ goal, onSave }) {
  const [value, setValue] = useState(String(goal.realized_value ?? 0));
  const [saved, setSaved] = useState(false);
  useEffect(() => { setValue(String(goal.realized_value ?? 0)); }, [goal.id, goal.realized_value]);

  const dirty = Number(value || 0) !== Number(goal.realized_value || 0);
  const commit = () => {
    if (!dirty) return;
    onSave(Number(value) || 0);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <Panel className="p-4 mb-6 max-w-[500px]">
      <div className="flex items-center gap-2 mb-2.5">
        <TrendingUp size={14} style={{ color: T.green }} />
        <h3 className="font-semibold text-[13.5px]">Resultado do mês</h3>
      </div>
      <p className="text-[12px] mb-2.5" style={{ color: T.textMuted }}>
        Quanto você realmente atingiu, de {fmtValue(goal.target_value, goal.unit)}. Isso sobe para o trimestre e para o ano.
      </p>
      <div className="flex items-center gap-2">
        <span className="text-[13px] shrink-0" style={{ color: T.textSecondary }}>{goal.unit}</span>
        <input type="number" min="0" step="any" className={inputCls} style={{ ...inputStyle, width: 160 }}
          value={value} onChange={(e) => setValue(e.target.value)} onBlur={commit}
          onKeyDown={(e) => { if (e.key === "Enter") { e.currentTarget.blur(); } }} />
        <GradientButton onClick={commit} disabled={!dirty} className="px-3.5 py-2 rounded-lg">Salvar</GradientButton>
        {saved && <span className="text-[12px]" style={{ color: T.green }}>Salvo</span>}
      </div>
    </Panel>
  );
}

function ChildGoalList({ items, progressFn, resultFn, realizedFn, nameOf, onOpen, color }) {
  if (items.length === 0) return <EmptyState text="Nenhuma meta relacionada ainda." />;
  return (
    <div className="grid grid-cols-2 gap-3">
      {items.map((g) => {
        const progress = progressFn(g.id);
        const result = resultFn ? resultFn(g.id) : 0;
        const hasTarget = Number(g.target_value) > 0;
        const cor = color || T.accentText;
        const st = statusColor[g.status] || statusColor["Não iniciada"];
        return (
          <Panel key={g.id} stripe={cor} className="p-4 cursor-pointer transition-colors">
            <div onClick={() => onOpen(g.id)}>
              <div className="flex items-start justify-between mb-2">
                <p className="font-medium text-[13.5px] leading-snug pr-2">{g.title}</p>
                <ChevronRight size={14} className="shrink-0 mt-0.5" style={{ color: T.textMuted }} />
              </div>
              {hasTarget && (
                <p className="text-[11.5px] mb-2 font-medium" style={{ color: cor }}>
                  {realizedFn ? `${fmtValue(realizedFn(g.id), g.unit)} de ` : "Meta: "}{fmtValue(g.target_value, g.unit)}
                </p>
              )}
              <DualBars progress={progress} result={result} hasTarget={hasTarget} labelWidth={58} showPct={false} />
              <div className="flex items-center justify-between mt-2.5">
                <span className="text-[11px]" style={{ color: T.textMuted }}>{nameOf(g.owner_id)}</span>
                <Pill label={g.status} tone={st} />
              </div>
            </div>
          </Panel>
        );
      })}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Modal + Forms                                                           */
/* ---------------------------------------------------------------------- */

function Modal({ children, onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(0,0,0,0.6)" }} onClick={onClose}>
      <div className="rounded-2xl w-full max-w-[440px] max-h-[85vh] overflow-y-auto" style={{ background: T.panel, border: `1px solid ${T.panelBorder}`, boxShadow: "0 20px 60px rgba(0,0,0,0.5)" }} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

function GoalForm({ title, fields, profiles, onSubmit, onClose, parentOptions, parentKey, defaultParent, suggestFn, unitFrom }) {
  const [data, setData] = useState({
    title: "", description: "", area: AREAS[0], owner_id: profiles?.[0]?.id || null,
    start_date: todayStr(), end_date: todayStr(), deadline: todayStr(),
    notes: "", next_action: "", target_value: "", unit: UNITS[0],
    ...(parentKey ? { [parentKey]: defaultParent || parentOptions?.[0]?.id } : {}),
  });
  // Enquanto o usuário não digitar um valor, o sugerido continua acompanhando
  // as mudanças de meta-pai e prazo. Assim que ele digita, paramos de mexer.
  const [valueTouched, setValueTouched] = useState(false);
  const set = (k, v) => setData((d) => ({ ...d, [k]: v }));

  const suggested = suggestFn ? suggestFn(data) : "";
  const parentUnit = unitFrom ? unitFrom(data) : null;

  useEffect(() => {
    if (!valueTouched && suggested !== "" && suggested !== null) set("target_value", String(suggested));
  }, [suggested, valueTouched]);

  useEffect(() => {
    if (parentUnit && parentUnit !== data.unit) set("unit", parentUnit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parentUnit]);

  return (
    <div className="p-5">
      <div className="flex items-center justify-between mb-4"><h3 className="font-semibold text-[16px]">{title}</h3><IconButton icon={X} onClick={onClose} /></div>
      <div className="flex flex-col gap-3">
        {fields.includes("title") && (
          <div><FieldLabel>Objetivo</FieldLabel><input className={inputCls} style={inputStyle} autoFocus value={data.title} onChange={(e) => set("title", e.target.value)} placeholder="Ex: Lançar novo serviço" /></div>
        )}
        {parentKey && fields.includes(parentKey) && parentOptions && (
          <div>
            <FieldLabel>{parentKey === "yearly_goal_id" ? "Meta anual" : "Meta trimestral"}</FieldLabel>
            <select className={inputCls} style={inputStyle} value={data[parentKey]} onChange={(e) => set(parentKey, e.target.value)}>
              {parentOptions.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </div>
        )}
        {fields.includes("description") && (
          <div><FieldLabel>Descrição</FieldLabel><textarea className={inputCls} style={inputStyle} rows={2} value={data.description} onChange={(e) => set("description", e.target.value)} /></div>
        )}
        <div className="grid grid-cols-2 gap-3">
          {fields.includes("area") && (
            <div><FieldLabel>Área</FieldLabel><select className={inputCls} style={inputStyle} value={data.area} onChange={(e) => set("area", e.target.value)}>{AREAS.map((a) => <option key={a}>{a}</option>)}</select></div>
          )}
          {fields.includes("owner_id") && (
            <div>
              <FieldLabel>Responsável</FieldLabel>
              <select className={inputCls} style={inputStyle} value={data.owner_id || ""} onChange={(e) => set("owner_id", e.target.value)}>
                <option value="">—</option>
                {(profiles || []).map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
              </select>
            </div>
          )}
        </div>
        {fields.includes("target_value") && (
          <div>
            <FieldLabel>Valor da meta</FieldLabel>
            <div className="grid grid-cols-[100px_1fr] gap-3">
              <select className={inputCls} style={inputStyle} value={data.unit} onChange={(e) => set("unit", e.target.value)}>
                {UNITS.map((u) => <option key={u}>{u}</option>)}
              </select>
              <input type="number" min="0" step="any" className={inputCls} style={inputStyle} placeholder="Ex: 12000000"
                value={data.target_value} onChange={(e) => { setValueTouched(true); set("target_value", e.target.value); }} />
            </div>
            {suggested !== "" && suggested !== null && (
              <p className="text-[11.5px] mt-1.5" style={{ color: T.textMuted }}>
                Sugerido pelos meses restantes: <button type="button" onClick={() => { setValueTouched(true); set("target_value", String(suggested)); }} style={{ color: T.accentText }} className="font-medium">{fmtValue(suggested, data.unit)}</button>
              </p>
            )}
          </div>
        )}
        {fields.includes("start_date") && fields.includes("end_date") && (
          <div className="grid grid-cols-2 gap-3">
            <div><FieldLabel>Início</FieldLabel><input type="date" className={inputCls} style={inputStyle} value={data.start_date} onChange={(e) => set("start_date", e.target.value)} /></div>
            <div><FieldLabel>Fim</FieldLabel><input type="date" className={inputCls} style={inputStyle} value={data.end_date} onChange={(e) => set("end_date", e.target.value)} /></div>
          </div>
        )}
        {fields.includes("deadline") && !fields.includes("start_date") && (
          <div><FieldLabel>Prazo</FieldLabel><input type="date" className={inputCls} style={inputStyle} value={data.deadline} onChange={(e) => set("deadline", e.target.value)} /></div>
        )}
        {fields.includes("next_action") && (
          <div><FieldLabel>Próxima ação</FieldLabel><input className={inputCls} style={inputStyle} value={data.next_action} onChange={(e) => set("next_action", e.target.value)} placeholder="Próximo passo concreto" /></div>
        )}
        {fields.includes("notes") && (
          <div><FieldLabel>Observações</FieldLabel><textarea className={inputCls} style={inputStyle} rows={2} value={data.notes} onChange={(e) => set("notes", e.target.value)} /></div>
        )}
      </div>
      <GradientButton disabled={!data.title.trim()} onClick={() => {
        const payload = { ...data };
        if (fields.includes("start_date")) delete payload.deadline; else { delete payload.start_date; delete payload.end_date; }
        // Coluna numérica não aceita string vazia — meta sem valor vai como null.
        payload.target_value = payload.target_value === "" ? null : Number(payload.target_value);
        onSubmit(payload);
      }} className="w-full mt-5 py-2.5 rounded-xl">Criar meta</GradientButton>
    </div>
  );
}

function TaskForm({ title, initial, profiles, onSubmit, onDelete, onClose }) {
  const [data, setData] = useState(
    initial
      ? { ...initial }
      : { name: "", description: "", owner_id: profiles?.[0]?.id || null, priority: "Média", task_date: todayStr(), deadline: todayStr(), category: AREAS[0], estimated_hours: 1, status: "Não iniciada" }
  );
  const set = (k, v) => setData((d) => ({ ...d, [k]: v }));

  return (
    <div className="p-5">
      <div className="flex items-center justify-between mb-4"><h3 className="font-semibold text-[16px]">{title}</h3><IconButton icon={X} onClick={onClose} /></div>
      <div className="flex flex-col gap-3">
        <div><FieldLabel>Nome da tarefa</FieldLabel><input className={inputCls} style={inputStyle} autoFocus value={data.name} onChange={(e) => set("name", e.target.value)} placeholder="Ex: Enviar proposta comercial" /></div>
        <div><FieldLabel>Descrição</FieldLabel><textarea className={inputCls} style={inputStyle} rows={2} value={data.description || ""} onChange={(e) => set("description", e.target.value)} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <FieldLabel>Responsável</FieldLabel>
            <select className={inputCls} style={inputStyle} value={data.owner_id || ""} onChange={(e) => set("owner_id", e.target.value)}>
              <option value="">—</option>
              {(profiles || []).map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
            </select>
          </div>
          <div><FieldLabel>Prioridade</FieldLabel><select className={inputCls} style={inputStyle} value={data.priority} onChange={(e) => set("priority", e.target.value)}>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><FieldLabel>Categoria</FieldLabel><select className={inputCls} style={inputStyle} value={data.category || AREAS[0]} onChange={(e) => set("category", e.target.value)}>{AREAS.map((a) => <option key={a}>{a}</option>)}</select></div>
          <div><FieldLabel>Prazo</FieldLabel><input type="date" className={inputCls} style={inputStyle} value={data.deadline} onChange={(e) => set("deadline", e.target.value)} /></div>
        </div>
        {initial && (
          <div><FieldLabel>Status</FieldLabel><select className={inputCls} style={inputStyle} value={data.status} onChange={(e) => set("status", e.target.value)}>{TASK_STATUS.map((s) => <option key={s}>{s}</option>)}</select></div>
        )}
      </div>
      <GradientButton disabled={!data.name?.trim()} onClick={() => onSubmit(data)} className="w-full mt-5 py-2.5 rounded-xl">{initial ? "Salvar alterações" : "Criar tarefa"}</GradientButton>
      {initial && <button onClick={onDelete} className="w-full mt-2 text-[13px] font-medium py-2 rounded-xl transition-colors" style={{ color: T.red }}>Excluir tarefa</button>}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Desdobramento automático                                                */
/* ---------------------------------------------------------------------- */

function BreakdownModal({ level, goal, plan, limitLeft, onConfirm, onClose }) {
  const [rows, setRows] = useState(plan.map((p) => ({ ...p, target: p.target ?? "" })));
  const cabe = rows.slice(0, limitLeft);
  const cortou = rows.length - cabe.length;
  const soma = cabe.reduce((a, r) => a + (Number(r.target) || 0), 0);
  const alvo = Number(goal.target_value) || 0;
  const bate = alvo === 0 || soma === alvo;

  const setTarget = (i, v) => setRows((p) => p.map((r, j) => (j === i ? { ...r, target: v } : r)));

  return (
    <div className="p-5">
      <div className="flex items-center justify-between mb-1">
        <h3 className="font-semibold text-[16px]">
          Desdobrar em {level === "quarterly" ? "trimestres" : "meses"}
        </h3>
        <IconButton icon={X} onClick={onClose} />
      </div>
      <p className="text-[12.5px] mb-4" style={{ color: T.textMuted }}>
        {alvo > 0
          ? `${fmtValue(alvo, goal.unit)} distribuídos pelos meses que a meta cobre. Pode ajustar antes de criar.`
          : "Esta meta não tem valor definido, então os alvos vêm em branco. Preencha se quiser."}
      </p>

      {cabe.length === 0 ? (
        <EmptyState text="Não há período pela frente para desdobrar." />
      ) : (
        <div className="flex flex-col gap-2">
          {cabe.map((r, i) => (
            <div key={r.label} className="rounded-xl p-3" style={{ border: `1px solid ${T.panelBorder}`, background: "#0E1019" }}>
              <div className="flex items-center justify-between mb-2">
                <div>
                  <p className="text-[13.5px] font-medium">{r.label}</p>
                  <p className="text-[11px]" style={{ color: T.textMuted }}>
                    {r.monthsLabel ? `${r.monthsLabel} · ` : ""}até {fmtDate(r.deadline)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11.5px]" style={{ color: T.textMuted }}>{goal.unit}</span>
                  <input type="number" min="0" step="any" className={inputCls} style={{ ...inputStyle, width: 130 }}
                    value={r.target} onChange={(e) => setTarget(i, e.target.value)} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {alvo > 0 && cabe.length > 0 && (
        <p className="text-[12px] mt-3" style={{ color: bate ? T.textMuted : T.amber }}>
          Soma: {fmtValue(soma, goal.unit)} de {fmtValue(alvo, goal.unit)}
          {!bate && " — não fecha com a meta. Dá pra criar assim mesmo, se for de propósito."}
        </p>
      )}

      {cortou > 0 && (
        <p className="text-[12px] mt-2" style={{ color: T.amber }}>
          {cortou} {cortou === 1 ? "período ficou" : "períodos ficaram"} de fora: só cabem mais {limitLeft} no limite.
        </p>
      )}

      {cabe.length > 0 && (
        <GradientButton onClick={() => onConfirm(cabe)} className="w-full mt-5 py-2.5 rounded-xl">
          Criar {cabe.length} {level === "quarterly" ? (cabe.length === 1 ? "meta trimestral" : "metas trimestrais") : cabe.length === 1 ? "meta mensal" : "metas mensais"}
        </GradientButton>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Sugestão de tarefas por IA                                              */
/* ---------------------------------------------------------------------- */

function SuggestTasksModal({ goal, parent, profiles, defaultOwner, onAdd, onClose }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [picked, setPicked] = useState({});

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      const { data, error } = await supabase.functions.invoke("sugerir-tarefas", {
        body: {
          titulo: goal.title,
          area: goal.area,
          unidade: goal.unit,
          valor_meta: goal.target_value,
          prazo: goal.deadline,
          meta_pai: parent?.title || null,
        },
      });
      if (cancelled) return;
      if (error) {
        setError(
          "Não consegui gerar as sugestões. Verifique se a chave ANTHROPIC_API_KEY está cadastrada nos secrets do Supabase."
        );
      } else if (data?.erro) {
        setError(data.erro);
      } else {
        const list = data?.tarefas || [];
        setSuggestions(list);
        setPicked(Object.fromEntries(list.map((_, i) => [i, true])));
      }
      setLoading(false);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goal.id]);

  const selected = suggestions.filter((_, i) => picked[i]);

  const confirm = () => {
    onAdd(
      selected.map((s) => ({
        monthly_goal_id: goal.id,
        name: s.nome,
        description: s.descricao,
        priority: PRIORITIES.includes(s.prioridade) ? s.prioridade : "Média",
        category: goal.area,
        owner_id: defaultOwner,
        deadline: goal.deadline,
        task_date: todayStr(),
        status: "Não iniciada",
      }))
    );
  };

  return (
    <div className="p-5">
      <div className="flex items-center justify-between mb-1">
        <h3 className="font-semibold text-[16px] flex items-center gap-2"><Sparkles size={16} style={{ color: T.accentText }} /> Tarefas sugeridas</h3>
        <IconButton icon={X} onClick={onClose} />
      </div>
      <p className="text-[12.5px] mb-4" style={{ color: T.textMuted }}>
        Para a meta “{goal.title}”. Desmarque o que não fizer sentido.
      </p>

      {loading && (
        <div className="flex items-center gap-2 py-8 justify-center">
          <Loader2 className="animate-spin" size={18} style={{ color: T.accentText }} />
          <span className="text-[13px]" style={{ color: T.textMuted }}>Pensando nas tarefas...</span>
        </div>
      )}

      {error && <p className="text-[12.5px] py-4" style={{ color: T.red }}>{error}</p>}

      {!loading && !error && suggestions.length === 0 && <EmptyState text="Nenhuma sugestão retornada." />}

      {!loading && !error && suggestions.length > 0 && (
        <div className="flex flex-col gap-2">
          {suggestions.map((s, i) => (
            <button key={i} onClick={() => setPicked((p) => ({ ...p, [i]: !p[i] }))}
              className="rounded-xl p-3 text-left flex gap-2.5 items-start"
              style={{ border: `1px solid ${picked[i] ? T.accentBorder : T.panelBorder}`, background: picked[i] ? T.accentBg : "#0E1019" }}>
              {picked[i] ? <CheckCircle2 size={16} className="shrink-0 mt-0.5" style={{ color: T.accentText }} /> : <Circle size={16} className="shrink-0 mt-0.5" style={{ color: T.textMuted }} />}
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <p className="text-[13.5px] font-medium">{s.nome}</p>
                  <Pill label={s.prioridade} tone={priorityColor[s.prioridade] || priorityColor["Média"]} />
                </div>
                <p className="text-[12px] leading-snug" style={{ color: T.textMuted }}>{s.descricao}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      {!loading && !error && suggestions.length > 0 && (
        <GradientButton disabled={selected.length === 0} onClick={confirm} className="w-full mt-5 py-2.5 rounded-xl">
          Adicionar {selected.length} {selected.length === 1 ? "tarefa" : "tarefas"}
        </GradientButton>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Settings                                                                 */
/* ---------------------------------------------------------------------- */

function SettingsView({ profiles }) {
  return (
    <div>
      <h1 className="text-[22px] font-semibold tracking-tight mb-1.5">Configurações</h1>
      <p className="text-sm mb-6" style={{ color: T.textMuted }}>Áreas e colaboradores cadastrados.</p>
      <div className="grid grid-cols-2 gap-4 max-w-[700px]">
        <Panel className="p-5">
          <h3 className="font-semibold text-[14px] mb-3">Áreas</h3>
          <div className="flex flex-col gap-2">
            {AREAS.map((a, i) => <div key={a} className="flex items-center justify-between text-[13.5px] py-1.5" style={{ borderBottom: i === AREAS.length - 1 ? "none" : `1px solid ${T.panelBorder}` }}>{a}</div>)}
          </div>
        </Panel>
        <Panel className="p-5">
          <h3 className="font-semibold text-[14px] mb-3">Colaboradores</h3>
          <div className="flex flex-col gap-2">
            {profiles.length === 0 ? <EmptyState text="Nenhum colaborador cadastrado ainda." /> : profiles.map((p) => (
              <div key={p.id} className="flex items-center gap-2.5 py-1.5"><Avatar name={p.full_name} size={24} /><span className="text-[13.5px]">{p.full_name}</span></div>
            ))}
          </div>
          <p className="text-[11.5px] mt-3" style={{ color: T.textMuted }}>Novos colaboradores aparecem aqui automaticamente quando criam uma conta.</p>
        </Panel>
      </div>
    </div>
  );
}
