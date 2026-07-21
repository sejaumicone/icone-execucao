import React, { useState, useEffect, useMemo, useCallback } from "react";
import { supabase } from "./supabaseClient";
import {
  LayoutDashboard, Target, Settings, CheckCircle2, Circle, AlertTriangle,
  ChevronRight, ChevronLeft, Plus, X, Flag, Sparkles, Trash2, LogOut,
  Loader2, Flame, Trophy, TrendingUp, Wand2, CalendarCheck,
} from "lucide-react";
import {
  PILLARS, PILLAR_ORDER, GOAL_TEMPLATES, DISTRIBUTION_LABEL,
  quarterTargets, monthTargets, progressOf, suggestTasks, computeGame,
  todayISO, quarterOfMonth, monthsOfQuarter, MONTH_NAMES,
  formatValue, parseValue, fmtDate, daysBetween,
} from "./domain";
import {
  T, GRADIENT, PILLAR_TONE, priorityTone, Panel, ProgressBar, Pill,
  GradientButton, GhostButton, IconButton, EmptyState, FieldLabel,
  inputStyle, inputCls, Modal,
} from "./ui";

/* ================================================================== */
/* Raiz — sessão                                                       */
/* ================================================================== */

export default function App() {
  const [session, setSession] = useState(undefined);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => listener.subscription.unsubscribe();
  }, []);

  if (session === undefined) return <FullScreenLoader />;
  if (!session) return <AuthScreen />;
  return <Workspace session={session} />;
}

function FullScreenLoader() {
  return (
    <div className="w-full min-h-screen flex items-center justify-center" style={{ background: T.page }}>
      <Loader2 className="animate-spin" size={22} style={{ color: T.accentText }} />
    </div>
  );
}

/* ================================================================== */
/* Login                                                               */
/* ================================================================== */

function AuthScreen() {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError(""); setNotice(""); setLoading(true);
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        setNotice("Conta criada. Se pedir confirmação, verifique seu e-mail.");
      }
    } catch (err) {
      setError(err.message || "Algo deu errado.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="w-full min-h-screen flex items-center justify-center px-4"
      style={{ background: T.page, color: T.textPrimary, fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, sans-serif" }}
    >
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
            Painel de execução da Ícone.
          </p>
          <form onSubmit={submit} className="flex flex-col gap-3">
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
            <GradientButton type="submit" disabled={loading} className="w-full py-2.5 rounded-xl mt-1">
              {loading ? "Aguarde..." : mode === "login" ? "Entrar" : "Criar conta"}
            </GradientButton>
          </form>
          <button
            onClick={() => { setMode(mode === "login" ? "signup" : "login"); setError(""); setNotice(""); }}
            className="w-full mt-4 text-[12.5px]"
            style={{ color: T.accentText }}
          >
            {mode === "login" ? "Não tem conta? Criar agora" : "Já tem conta? Entrar"}
          </button>
        </Panel>
      </div>
    </div>
  );
}

/* ================================================================== */
/* Workspace — carrega dados e decide onboarding x dashboard           */
/* ================================================================== */

function Workspace({ session }) {
  const [loading, setLoading] = useState(true);
  const [goals, setGoals] = useState([]);
  const [quarters, setQuarters] = useState([]);
  const [months, setMonths] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [error, setError] = useState("");
  const [view, setView] = useState("dashboard");
  const [openPillar, setOpenPillar] = useState(null);
  const [modal, setModal] = useState(null);

  const loadAll = useCallback(async () => {
    setError("");
    const [g, q, m, t] = await Promise.all([
      supabase.from("annual_goals").select("*").order("created_at"),
      supabase.from("quarter_targets").select("*").order("quarter"),
      supabase.from("month_targets").select("*").order("month"),
      supabase.from("exec_tasks").select("*").order("deadline"),
    ]);
    const err = [g, q, m, t].find((r) => r.error);
    if (err) setError(err.error.message);
    setGoals(g.data || []);
    setQuarters(q.data || []);
    setMonths(m.data || []);
    setTasks(t.data || []);
    setLoading(false);
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  if (loading) return <FullScreenLoader />;
  if (goals.length === 0) return <Onboarding onDone={loadAll} onError={setError} error={error} />;

  return (
    <Shell
      session={session}
      view={view}
      setView={(v) => { setOpenPillar(null); setView(v); }}
      error={error}
    >
      {view === "dashboard" && !openPillar && (
        <Dashboard
          goals={goals} quarters={quarters} months={months} tasks={tasks}
          setTasks={setTasks} setError={setError} reload={loadAll}
          onOpenPillar={(p) => { setView("metas"); setOpenPillar(p); }}
          onOpenModal={setModal}
        />
      )}
      {view === "metas" && !openPillar && (
        <PillarList goals={goals} quarters={quarters} months={months} tasks={tasks} onOpen={setOpenPillar} />
      )}
      {openPillar && (
        <PillarDetail
          pillar={openPillar}
          goal={goals.find((g) => g.pillar === openPillar)}
          quarters={quarters} months={months} tasks={tasks}
          setTasks={setTasks} setError={setError} reload={loadAll}
          onBack={() => setOpenPillar(null)}
          onOpenModal={setModal}
        />
      )}
      {view === "config" && <SettingsView goals={goals} session={session} reload={loadAll} setError={setError} />}

      {modal?.type === "close-month" && (
        <CloseMonthModal
          goals={goals} quarters={quarters} months={months}
          onClose={() => setModal(null)}
          onSaved={() => { setModal(null); loadAll(); }}
          setError={setError}
        />
      )}
      {modal?.type === "new-task" && (
        <NewTaskModal
          monthTargetId={modal.monthTargetId}
          pillar={modal.pillar}
          onClose={() => setModal(null)}
          onSaved={() => { setModal(null); loadAll(); }}
          setError={setError}
        />
      )}
    </Shell>
  );
}

/* ================================================================== */
/* Shell — menu lateral                                                */
/* ================================================================== */

function Shell({ session, view, setView, error, children }) {
  const nav = [
    { key: "dashboard", label: "Hoje", icon: LayoutDashboard },
    { key: "metas", label: "Metas", icon: Target },
    { key: "config", label: "Configurações", icon: Settings },
  ];
  return (
    <div
      className="w-full min-h-screen flex"
      style={{ background: T.page, color: T.textPrimary, fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, sans-serif" }}
    >
      <aside
        className="w-[212px] shrink-0 flex flex-col py-5 px-3 relative overflow-hidden"
        style={{ background: T.sidebar, borderRight: `1px solid ${T.sidebarBorder}` }}
      >
        <div className="absolute -top-16 -left-16 w-56 h-56 rounded-full pointer-events-none" style={{ border: "1px solid rgba(139,92,246,0.16)" }} />
        <div className="absolute -top-10 -left-10 w-44 h-44 rounded-full pointer-events-none" style={{ border: "1px solid rgba(76,126,255,0.16)" }} />
        <div className="flex items-center gap-2 px-2 mb-8 relative">
          <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0" style={{ background: GRADIENT }}>
            <Sparkles size={16} color="#fff" />
          </div>
          <span className="font-semibold text-[15px] tracking-tight">Execução</span>
        </div>
        <nav className="flex flex-col gap-1 relative">
          {nav.map((item) => {
            const active = view === item.key;
            return (
              <button
                key={item.key}
                onClick={() => setView(item.key)}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-left transition-colors"
                style={active
                  ? { background: "rgba(76,126,255,0.12)", color: T.accentText, border: `1px solid ${T.accentBorder}` }
                  : { color: T.textSecondary, border: "1px solid transparent" }}
              >
                <item.icon size={17} />
                {item.label}
              </button>
            );
          })}
        </nav>
        <div className="mt-auto px-2 pt-4 relative" style={{ borderTop: `1px solid ${T.sidebarBorder}` }}>
          <div className="flex items-center gap-2 pt-3">
            <div className="min-w-0 flex-1">
              <p className="text-[12px] truncate" style={{ color: T.textSecondary }}>{session.user.email}</p>
            </div>
            <IconButton icon={LogOut} onClick={() => supabase.auth.signOut()} title="Sair" />
          </div>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto px-8 py-7 max-w-[1080px]">
        {error && (
          <div className="mb-5 rounded-xl p-3 text-[13px]" style={{ background: T.redBg, color: T.red }}>
            {error}
          </div>
        )}
        {children}
      </main>
    </div>
  );
}

/* ================================================================== */
/* Onboarding — 3 passos, um por pilar                                 */
/* ================================================================== */

function Onboarding({ onDone, onError, error }) {
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [drafts, setDrafts] = useState({});
  const year = new Date().getFullYear();

  const pillar = PILLAR_ORDER[step];
  const isLast = step === PILLAR_ORDER.length - 1;
  const draft = drafts[pillar] || { templateIndex: null, baseline: "", target: "" };
  const setDraft = (patch) => setDrafts((d) => ({ ...d, [pillar]: { ...draft, ...patch } }));
  const template = draft.templateIndex != null ? GOAL_TEMPLATES[pillar][draft.templateIndex] : null;
  const canAdvance = template && draft.target !== "";

  const finish = async () => {
    setSaving(true);
    try {
      for (const p of PILLAR_ORDER) {
        const d = drafts[p];
        const tpl = GOAL_TEMPLATES[p][d.templateIndex];
        await createGoalCascade({
          pillar: p,
          title: tpl.title,
          metric_type: tpl.metric_type,
          unit: tpl.unit,
          baseline: parseValue(d.baseline),
          target: parseValue(d.target),
          year,
        });
      }
      onDone();
    } catch (err) {
      onError(err.message || "Não foi possível criar as metas.");
      setSaving(false);
    }
  };

  const tone = PILLAR_TONE[pillar];

  return (
    <div
      className="w-full min-h-screen flex items-center justify-center px-4 py-10"
      style={{ background: T.page, color: T.textPrimary, fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, sans-serif" }}
    >
      <div className="w-full max-w-[560px]">
        <div className="flex items-center gap-2 mb-6 justify-center">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: GRADIENT }}>
            <Sparkles size={18} color="#fff" />
          </div>
          <span className="font-semibold text-[17px] tracking-tight">Execução</span>
        </div>

        <div className="flex items-center gap-2 mb-5 justify-center">
          {PILLAR_ORDER.map((p, i) => (
            <div
              key={p}
              style={{
                width: i === step ? 28 : 8, height: 8, borderRadius: 999,
                background: i <= step ? PILLAR_TONE[p].color : "#232636",
                transition: "all 250ms ease",
              }}
            />
          ))}
        </div>

        <Panel className="p-6">
          <p className="text-[12px] font-medium mb-1" style={{ color: tone.color }}>
            Meta {step + 1} de 3 — {PILLARS[pillar].label}
          </p>
          <h1 className="text-[20px] font-semibold tracking-tight mb-1">{PILLARS[pillar].question}</h1>
          <p className="text-[13px] mb-5" style={{ color: T.textMuted }}>
            Escolha o objetivo do ano para este pilar.
          </p>

          <div className="grid grid-cols-2 gap-2 mb-5">
            {GOAL_TEMPLATES[pillar].map((tpl, i) => {
              const active = draft.templateIndex === i;
              return (
                <button
                  key={tpl.title}
                  onClick={() => setDraft({ templateIndex: i })}
                  className="text-left rounded-xl p-3 transition-colors"
                  style={{
                    background: active ? tone.bg : T.panelDeep,
                    border: `1px solid ${active ? tone.border : T.panelBorder}`,
                  }}
                >
                  <p className="text-[13.5px] font-medium leading-snug">{tpl.title}</p>
                  <p className="text-[11px] mt-1" style={{ color: T.textMuted }}>{tpl.hint}</p>
                </button>
              );
            })}
          </div>

          {template && (
            <div className="grid grid-cols-2 gap-3 mb-2">
              <div>
                <FieldLabel>Hoje está em</FieldLabel>
                <input
                  className={inputCls}
                  style={inputStyle}
                  value={draft.baseline}
                  onChange={(e) => setDraft({ baseline: e.target.value })}
                  placeholder={template.unit === "brl" ? "900000" : template.unit === "percent" ? "12" : "0"}
                  inputMode="decimal"
                />
              </div>
              <div>
                <FieldLabel>Quero chegar a</FieldLabel>
                <input
                  className={inputCls}
                  style={inputStyle}
                  autoFocus
                  value={draft.target}
                  onChange={(e) => setDraft({ target: e.target.value })}
                  placeholder={template.unit === "brl" ? "1200000" : template.unit === "percent" ? "20" : "4"}
                  inputMode="decimal"
                />
              </div>
            </div>
          )}

          {template && (
            <p className="text-[11.5px] mb-4" style={{ color: T.textMuted }}>
              {DISTRIBUTION_LABEL[template.metric_type]}
            </p>
          )}

          {error && <p className="text-[12.5px] mb-3" style={{ color: T.red }}>{error}</p>}

          <div className="flex items-center gap-2">
            {step > 0 && <GhostButton onClick={() => setStep(step - 1)}>Voltar</GhostButton>}
            <GradientButton
              disabled={!canAdvance || saving}
              onClick={() => (isLast ? finish() : setStep(step + 1))}
              className="flex-1 py-2.5 rounded-xl"
            >
              {saving ? "Montando seu plano..." : isLast ? "Criar meu plano do ano" : "Continuar"}
            </GradientButton>
          </div>
        </Panel>

        <p className="text-[12px] text-center mt-4" style={{ color: T.textMuted }}>
          O sistema cria sozinho os 4 trimestres, os 12 meses e as tarefas deste mês.
        </p>
      </div>
    </div>
  );
}

/* ================================================================== */
/* Cascata — cria meta anual + trimestres + meses + tarefas do mês      */
/* ================================================================== */

async function createGoalCascade(goalData) {
  const { data: goal, error: gErr } = await supabase
    .from("annual_goals").insert(goalData).select().single();
  if (gErr) throw gErr;

  const qValues = quarterTargets(goal);
  const { data: qRows, error: qErr } = await supabase
    .from("quarter_targets")
    .insert(qValues.map((v, i) => ({ annual_goal_id: goal.id, quarter: i + 1, target_value: v })))
    .select();
  if (qErr) throw qErr;

  const sorted = [...qRows].sort((a, b) => a.quarter - b.quarter);
  const monthRows = [];
  let prevLevel = Number(goal.baseline) || 0;
  sorted.forEach((q, qi) => {
    const values = monthTargets(goal, qi, Number(q.target_value), prevLevel);
    monthsOfQuarter(q.quarter).forEach((m, mi) => {
      monthRows.push({ quarter_target_id: q.id, month: m, target_value: values[mi] });
    });
    prevLevel = Number(q.target_value);
  });

  const { data: mRows, error: mErr } = await supabase
    .from("month_targets").insert(monthRows).select();
  if (mErr) throw mErr;

  // Tarefas do mês corrente
  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const target = mRows.find((m) => m.month === currentMonth);
  if (target) {
    await generateTasksFor(target, goal.pillar, now.getFullYear(), currentMonth);
  }
  return goal;
}

async function generateTasksFor(monthTarget, pillar, year, month, count = 6) {
  const suggestions = suggestTasks({ pillar, year, month, count });
  const { error } = await supabase.from("exec_tasks").insert(
    suggestions.map((s) => ({
      month_target_id: monthTarget.id,
      lever: s.lever,
      title: s.title,
      priority: s.priority,
      deadline: s.deadline,
      source: "sugerida",
    }))
  );
  if (error) throw error;
  await supabase.from("month_targets").update({ tasks_generated: true }).eq("id", monthTarget.id);
}

/* ================================================================== */
/* Cálculos agregados                                                  */
/* ================================================================== */

function useAggregates(goals, quarters, months, tasks) {
  return useMemo(() => {
    const byGoal = {};
    goals.forEach((g) => {
      const qs = quarters.filter((q) => q.annual_goal_id === g.id).sort((a, b) => a.quarter - b.quarter);
      const qData = qs.map((q) => {
        const ms = months.filter((m) => m.quarter_target_id === q.id).sort((a, b) => a.month - b.month);
        const informed = ms.filter((m) => m.realized_value != null);
        let realized = null;
        if (informed.length) {
          realized = (g.metric_type === "acumulo" || g.metric_type === "marco")
            ? informed.reduce((a, m) => a + Number(m.realized_value), 0)
            : Number(informed[informed.length - 1].realized_value);
        }
        return { ...q, months: ms, realized };
      });

      const informedQ = qData.filter((q) => q.realized != null);
      let annualRealized = null;
      if (informedQ.length) {
        annualRealized = (g.metric_type === "acumulo" || g.metric_type === "marco")
          ? informedQ.reduce((a, q) => a + q.realized, 0)
          : informedQ[informedQ.length - 1].realized;
      }

      const monthIds = qData.flatMap((q) => q.months.map((m) => m.id));
      const goalTasks = tasks.filter((t) => monthIds.includes(t.month_target_id));
      const active = goalTasks.filter((t) => t.status !== "Cancelada");
      const doneCount = active.filter((t) => t.status === "Concluída").length;

      byGoal[g.id] = {
        goal: g,
        quarters: qData,
        annualRealized,
        resultProgress: progressOf(g.metric_type, g.baseline, g.target, annualRealized ?? g.baseline),
        execProgress: active.length ? Math.round((doneCount / active.length) * 100) : 0,
        tasks: goalTasks,
      };
    });
    return byGoal;
  }, [goals, quarters, months, tasks]);
}

/* ================================================================== */
/* Dashboard                                                           */
/* ================================================================== */

function Dashboard({ goals, quarters, months, tasks, setTasks, setError, reload, onOpenPillar, onOpenModal }) {
  const agg = useAggregates(goals, quarters, months, tasks);
  const game = useMemo(() => computeGame(tasks), [tasks]);
  const today = todayISO();
  const now = new Date();
  const currentMonth = now.getMonth() + 1;

  const active = tasks.filter((t) => t.status !== "Cancelada");
  const pending = active.filter((t) => t.status !== "Concluída");
  const todayTasks = pending.filter((t) => t.deadline === today);
  const overdue = pending.filter((t) => t.deadline < today);
  const upcoming = pending
    .filter((t) => t.deadline > today && daysBetween(today, t.deadline) <= 7)
    .sort((a, b) => a.deadline.localeCompare(b.deadline));

  const doneToday = tasks.filter((t) => t.completed_at === today).length;
  const weekDone = tasks.filter((t) => t.completed_at && daysBetween(t.completed_at, today) <= 6).length;

  const toggleTask = async (task) => {
    const completing = task.status !== "Concluída";
    const patch = { status: completing ? "Concluída" : "Não iniciada", completed_at: completing ? today : null };
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, ...patch } : t)));
    const { error } = await supabase.from("exec_tasks").update(patch).eq("id", task.id);
    if (error) setError(error.message);
  };

  const hour = now.getHours();
  const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";

  // Metas sem próxima ação definida
  const orphan = goals.filter((g) => !g.next_action);

  return (
    <div>
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-[26px] font-semibold tracking-tight">{greeting}</h1>
          <p className="text-sm mt-1" style={{ color: T.textMuted }}>
            {now.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })}
          </p>
        </div>
        <GhostButton onClick={() => onOpenModal({ type: "close-month" })}>
          <span className="flex items-center gap-1.5"><CalendarCheck size={15} /> Fechar o mês</span>
        </GhostButton>
      </div>

      {/* Faixa de gamificação */}
      <Panel className="p-4 mb-5" style={{ background: T.panelDeep }}>
        <div className="flex items-center gap-6 flex-wrap">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: T.amberBg }}>
              <Flame size={18} style={{ color: T.amber }} />
            </div>
            <div className="leading-tight">
              <p className="text-[18px] font-semibold">{game.streak}</p>
              <p className="text-[11px]" style={{ color: T.textMuted }}>dias seguidos</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: T.accentBg }}>
              <Trophy size={18} style={{ color: T.accentText }} />
            </div>
            <div className="leading-tight">
              <p className="text-[18px] font-semibold">Nível {game.level}</p>
              <p className="text-[11px]" style={{ color: T.textMuted }}>{game.levelName}</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: T.greenBg }}>
              <CheckCircle2 size={18} style={{ color: T.green }} />
            </div>
            <div className="leading-tight">
              <p className="text-[18px] font-semibold">{game.onTimeRate}%</p>
              <p className="text-[11px]" style={{ color: T.textMuted }}>no prazo</p>
            </div>
          </div>
          <div className="flex-1 min-w-[180px]">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11.5px]" style={{ color: T.textMuted }}>
                {game.points} pontos
              </span>
              <span className="text-[11.5px]" style={{ color: T.textMuted }}>
                {game.pointsToNext > 0 ? `${game.pointsToNext} para o nível ${game.level + 1}` : "nível máximo"}
              </span>
            </div>
            <ProgressBar value={game.nextLevelAt ? (game.points / game.nextLevelAt) * 100 : 100} size="sm" />
          </div>
        </div>
      </Panel>

      {/* Os 3 pilares */}
      <div className="grid grid-cols-3 gap-3 mb-5">
        {PILLAR_ORDER.map((p) => {
          const goal = goals.find((g) => g.pillar === p);
          if (!goal) return null;
          const a = agg[goal.id];
          const tone = PILLAR_TONE[p];
          return (
            <Panel key={p} className="p-4 cursor-pointer" >
              <div onClick={() => onOpenPillar(p)}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11.5px] font-medium" style={{ color: tone.color }}>
                    {PILLARS[p].label}
                  </span>
                  <ChevronRight size={14} style={{ color: T.textMuted }} />
                </div>
                <p className="text-[14px] font-medium leading-snug mb-3">{goal.title}</p>
                <div className="flex items-baseline gap-1.5 mb-2">
                  <span className="text-[22px] font-semibold">{a.resultProgress}%</span>
                  <span className="text-[11.5px]" style={{ color: T.textMuted }}>do resultado</span>
                </div>
                <ProgressBar value={a.resultProgress} tone={a.resultProgress >= 70 ? "green" : a.resultProgress >= 35 ? "accent" : "amber"} />
                <div className="flex items-center justify-between mt-2.5">
                  <span className="text-[11px]" style={{ color: T.textMuted }}>
                    {formatValue(a.annualRealized ?? goal.baseline, goal.unit)} de {formatValue(goal.target, goal.unit)}
                  </span>
                  <span className="text-[11px]" style={{ color: T.textMuted }}>
                    execução {a.execProgress}%
                  </span>
                </div>
              </div>
            </Panel>
          );
        })}
      </div>

      <div className="grid grid-cols-3 gap-5">
        <div className="col-span-2 flex flex-col gap-5">
          <Panel className="p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-[14px]">O que fazer hoje</h3>
              <span className="text-[12px]" style={{ color: T.textMuted }}>
                {doneToday} concluídas hoje
              </span>
            </div>
            {todayTasks.length === 0 ? (
              <EmptyState text="Nada com prazo para hoje. Veja os próximos dias ao lado." />
            ) : (
              <TaskList tasks={todayTasks} onToggle={toggleTask} />
            )}
          </Panel>

          {overdue.length > 0 && (
            <Panel className="p-5">
              <div className="flex items-center gap-2 mb-3">
                <AlertTriangle size={14} style={{ color: T.red }} />
                <h3 className="font-semibold text-[14px]">Atrasadas</h3>
              </div>
              <TaskList
                tasks={[...overdue].sort((a, b) => a.deadline.localeCompare(b.deadline))}
                onToggle={toggleTask}
                showDate
              />
            </Panel>
          )}

          <Panel className="p-5">
            <div className="flex items-center gap-2 mb-3">
              <Flag size={15} style={{ color: T.accentText }} />
              <h3 className="font-semibold text-[14px]">Próxima ação de cada meta</h3>
            </div>
            <div className="flex flex-col gap-2.5">
              {goals.map((g) => {
                const tone = PILLAR_TONE[g.pillar];
                return (
                  <div key={g.id} className="rounded-xl p-3" style={{ background: T.panelDeep, border: `1px solid ${T.panelBorder}` }}>
                    <p className="text-[11px] mb-1" style={{ color: tone.color }}>{PILLARS[g.pillar].label}</p>
                    {g.next_action ? (
                      <p className="text-[13.5px]">{g.next_action}</p>
                    ) : (
                      <button
                        onClick={() => onOpenPillar(g.pillar)}
                        className="text-[13px]"
                        style={{ color: T.amber }}
                      >
                        Definir a próxima ação →
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>

        <div className="flex flex-col gap-5">
          <Panel className="p-5">
            <h3 className="font-semibold text-[14px] mb-3">Próximos 7 dias</h3>
            {upcoming.length === 0 ? (
              <EmptyState text="Nada nos próximos dias." />
            ) : (
              <div className="flex flex-col gap-2">
                {upcoming.slice(0, 8).map((t) => (
                  <div key={t.id} className="flex items-start gap-2">
                    <Circle size={6} className="mt-1.5 shrink-0" style={{ color: T.textMuted }} fill="currentColor" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] leading-snug">{t.title}</p>
                      <p className="text-[11px]" style={{ color: T.textMuted }}>{t.lever} · {fmtDate(t.deadline)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel className="p-5">
            <div className="flex items-center gap-2 mb-3">
              <TrendingUp size={14} style={{ color: T.accentText }} />
              <h3 className="font-semibold text-[14px]">Sua semana</h3>
            </div>
            <div className="grid grid-cols-2 gap-y-2 text-[13px]">
              <span style={{ color: T.textMuted }}>Concluídas</span>
              <span className="text-right font-medium">{weekDone}</span>
              <span style={{ color: T.textMuted }}>Pendentes</span>
              <span className="text-right font-medium">{pending.length}</span>
              <span style={{ color: T.textMuted }}>Atrasadas</span>
              <span className="text-right font-medium" style={{ color: overdue.length ? T.red : T.textPrimary }}>
                {overdue.length}
              </span>
              <span style={{ color: T.textMuted }}>Total do mês</span>
              <span className="text-right font-medium">{active.length}</span>
            </div>
          </Panel>

          {orphan.length > 0 && (
            <Panel className="p-5" style={{ borderColor: T.amberBg }}>
              <p className="text-[13px] font-medium mb-1" style={{ color: T.amber }}>
                Bônus disponível
              </p>
              <p className="text-[12.5px]" style={{ color: T.textSecondary }}>
                {orphan.length === 1
                  ? "1 meta ainda está sem próxima ação."
                  : `${orphan.length} metas ainda estão sem próxima ação.`}
              </p>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}

function TaskList({ tasks, onToggle, showDate, onDelete }) {
  return (
    <div className="flex flex-col">
      {tasks.map((t, i) => (
        <div
          key={t.id}
          className="flex items-center gap-3 py-2.5"
          style={{ borderTop: i === 0 ? "none" : `1px solid ${T.panelBorder}` }}
        >
          <button onClick={() => onToggle(t)} className="shrink-0">
            {t.status === "Concluída"
              ? <CheckCircle2 size={19} style={{ color: T.green }} />
              : <Circle size={19} style={{ color: T.textMuted }} />}
          </button>
          <div className="flex-1 min-w-0">
            <p
              className="text-[13.5px] truncate"
              style={{
                color: t.status === "Concluída" ? T.textMuted : T.textPrimary,
                textDecoration: t.status === "Concluída" ? "line-through" : "none",
              }}
            >
              {t.title}
            </p>
            <p className="text-[11px]" style={{ color: T.textMuted }}>{t.lever}</p>
          </div>
          <Pill label={t.priority} tone={priorityTone[t.priority]} />
          {showDate && (
            <span className="text-[11px] w-14 text-right shrink-0" style={{ color: T.red }}>
              {fmtDate(t.deadline)}
            </span>
          )}
          {onDelete && <IconButton icon={Trash2} onClick={() => onDelete(t)} title="Excluir" />}
        </div>
      ))}
    </div>
  );
}

/* ================================================================== */
/* Lista de pilares                                                    */
/* ================================================================== */

function PillarList({ goals, quarters, months, tasks, onOpen }) {
  const agg = useAggregates(goals, quarters, months, tasks);
  return (
    <div>
      <h1 className="text-[22px] font-semibold tracking-tight mb-1">Metas do ano</h1>
      <p className="text-sm mb-6" style={{ color: T.textMuted }}>
        Um objetivo por pilar. Clique para ver trimestres, meses e tarefas.
      </p>
      <div className="flex flex-col gap-3">
        {PILLAR_ORDER.map((p) => {
          const goal = goals.find((g) => g.pillar === p);
          if (!goal) return null;
          const a = agg[goal.id];
          const tone = PILLAR_TONE[p];
          return (
            <Panel key={p} className="p-5 cursor-pointer">
              <div onClick={() => onOpen(p)}>
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <p className="text-[11.5px] font-medium mb-1" style={{ color: tone.color }}>
                      {PILLARS[p].label} · {PILLARS[p].question}
                    </p>
                    <p className="text-[16px] font-semibold">{goal.title}</p>
                  </div>
                  <ChevronRight size={16} style={{ color: T.textMuted }} className="mt-1" />
                </div>
                <div className="flex items-center gap-4 mb-3">
                  <span className="text-[13px]" style={{ color: T.textSecondary }}>
                    {formatValue(a.annualRealized ?? goal.baseline, goal.unit)} de {formatValue(goal.target, goal.unit)}
                  </span>
                  <span className="text-[13px] font-medium">{a.resultProgress}%</span>
                </div>
                <ProgressBar value={a.resultProgress} tone={a.resultProgress >= 70 ? "green" : a.resultProgress >= 35 ? "accent" : "amber"} />
                <div className="grid grid-cols-4 gap-2 mt-4">
                  {a.quarters.map((q) => {
                    const pct = progressOf(goal.metric_type, goal.baseline, q.target_value, q.realized ?? goal.baseline);
                    return (
                      <div key={q.id} className="rounded-lg p-2.5" style={{ background: T.panelDeep }}>
                        <p className="text-[11px] mb-1" style={{ color: T.textMuted }}>T{q.quarter}</p>
                        <p className="text-[12.5px] font-medium mb-1.5">{formatValue(q.target_value, goal.unit)}</p>
                        <ProgressBar value={pct} size="sm" tone={q.realized == null ? "gray" : pct >= 80 ? "green" : "amber"} />
                      </div>
                    );
                  })}
                </div>
              </div>
            </Panel>
          );
        })}
      </div>
    </div>
  );
}

/* ================================================================== */
/* Detalhe do pilar                                                    */
/* ================================================================== */

function PillarDetail({ pillar, goal, quarters, months, tasks, setTasks, setError, reload, onBack, onOpenModal }) {
  const agg = useAggregates([goal], quarters, months, tasks)[goal.id];
  const tone = PILLAR_TONE[pillar];
  const today = todayISO();
  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const [editingAction, setEditingAction] = useState(false);
  const [actionText, setActionText] = useState(goal.next_action || "");
  const [generating, setGenerating] = useState(false);

  const currentQuarter = agg.quarters.find((q) => q.quarter === quarterOfMonth(currentMonth));
  const currentMonthTarget = currentQuarter?.months.find((m) => m.month === currentMonth);
  const monthTasks = currentMonthTarget
    ? tasks.filter((t) => t.month_target_id === currentMonthTarget.id && t.status !== "Cancelada")
    : [];

  const toggleTask = async (task) => {
    const completing = task.status !== "Concluída";
    const patch = { status: completing ? "Concluída" : "Não iniciada", completed_at: completing ? today : null };
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, ...patch } : t)));
    const { error } = await supabase.from("exec_tasks").update(patch).eq("id", task.id);
    if (error) setError(error.message);
  };

  const deleteTask = async (task) => {
    setTasks((prev) => prev.filter((t) => t.id !== task.id));
    const { error } = await supabase.from("exec_tasks").delete().eq("id", task.id);
    if (error) setError(error.message);
  };

  const saveAction = async () => {
    const { error } = await supabase.from("annual_goals").update({ next_action: actionText }).eq("id", goal.id);
    if (error) { setError(error.message); return; }
    setEditingAction(false);
    reload();
  };

  const regenerate = async () => {
    if (!currentMonthTarget) return;
    setGenerating(true);
    try {
      const existing = monthTasks.map((t) => t.title);
      const extra = suggestTasks({
        pillar, year: now.getFullYear(), month: currentMonth, count: 6, existingTitles: existing,
      });
      if (extra.length) {
        const { error } = await supabase.from("exec_tasks").insert(
          extra.map((s) => ({
            month_target_id: currentMonthTarget.id,
            lever: s.lever, title: s.title, priority: s.priority,
            deadline: s.deadline, source: "sugerida",
          }))
        );
        if (error) throw error;
      }
      await reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setGenerating(false);
    }
  };

  const doneCount = monthTasks.filter((t) => t.status === "Concluída").length;
  const monthPct = monthTasks.length ? Math.round((doneCount / monthTasks.length) * 100) : 0;

  return (
    <div>
      <button onClick={onBack} className="flex items-center gap-1 text-sm mb-4" style={{ color: T.textMuted }}>
        <ChevronLeft size={16} /> Metas
      </button>

      <p className="text-[12px] font-medium mb-1" style={{ color: tone.color }}>
        {PILLARS[pillar].label}
      </p>
      <h1 className="text-[22px] font-semibold tracking-tight mb-3">{goal.title}</h1>

      <div className="flex items-center gap-5 mb-2 flex-wrap">
        <span className="text-[13px]" style={{ color: T.textSecondary }}>
          De {formatValue(goal.baseline, goal.unit)} para {formatValue(goal.target, goal.unit)}
        </span>
        <span className="text-[13px]" style={{ color: T.textMuted }}>
          {DISTRIBUTION_LABEL[goal.metric_type]}
        </span>
      </div>
      <div className="max-w-[440px] mb-6">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[12px]" style={{ color: T.textMuted }}>Resultado do ano</span>
          <span className="text-[12px] font-medium">{agg.resultProgress}%</span>
        </div>
        <ProgressBar value={agg.resultProgress} tone={agg.resultProgress >= 70 ? "green" : "accent"} size="lg" />
      </div>

      {/* Próxima ação */}
      <Panel className="p-4 mb-5" style={{ background: tone.bg, borderColor: tone.border }}>
        <div className="flex items-start gap-2.5">
          <Flag size={15} className="mt-0.5 shrink-0" style={{ color: tone.color }} />
          <div className="flex-1">
            <p className="text-[11px] font-medium mb-1" style={{ color: tone.color }}>Próxima ação</p>
            {editingAction ? (
              <div className="flex items-center gap-2">
                <input
                  className={inputCls}
                  style={inputStyle}
                  autoFocus
                  value={actionText}
                  onChange={(e) => setActionText(e.target.value)}
                  placeholder="Qual o próximo passo concreto?"
                  onKeyDown={(e) => e.key === "Enter" && saveAction()}
                />
                <GradientButton onClick={saveAction} className="px-3 py-2 rounded-lg">Salvar</GradientButton>
              </div>
            ) : (
              <button onClick={() => setEditingAction(true)} className="text-left text-[14px]">
                {goal.next_action || <span style={{ color: T.amber }}>Definir a próxima ação →</span>}
              </button>
            )}
          </div>
        </div>
      </Panel>

      {/* Trimestres */}
      <h3 className="font-semibold text-[14px] mb-3">Trimestres</h3>
      <div className="grid grid-cols-4 gap-3 mb-6">
        {agg.quarters.map((q) => {
          const isCurrent = q.quarter === quarterOfMonth(currentMonth);
          const pct = progressOf(goal.metric_type, goal.baseline, q.target_value, q.realized ?? goal.baseline);
          return (
            <Panel key={q.id} className="p-4" style={isCurrent ? { borderColor: tone.border } : {}}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[12px] font-medium">T{q.quarter}</span>
                {isCurrent && <span className="text-[10px]" style={{ color: tone.color }}>atual</span>}
              </div>
              <p className="text-[15px] font-semibold mb-1">{formatValue(q.target_value, goal.unit)}</p>
              <p className="text-[11px] mb-2.5" style={{ color: T.textMuted }}>
                {q.realized != null ? `realizado ${formatValue(q.realized, goal.unit)}` : "sem realizado"}
              </p>
              <ProgressBar value={pct} size="sm" tone={q.realized == null ? "gray" : pct >= 80 ? "green" : "amber"} />
            </Panel>
          );
        })}
      </div>

      {/* Tarefas do mês */}
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3 className="font-semibold text-[14px]">
            Tarefas de {MONTH_NAMES[currentMonth - 1]}
          </h3>
          <p className="text-[11.5px]" style={{ color: T.textMuted }}>
            {doneCount} de {monthTasks.length} concluídas · {monthPct}%
          </p>
        </div>
        <div className="flex items-center gap-2">
          <GhostButton onClick={regenerate}>
            <span className="flex items-center gap-1.5">
              <Wand2 size={14} /> {generating ? "Gerando..." : "Sugerir mais"}
            </span>
          </GhostButton>
          {currentMonthTarget && (
            <GradientButton
              onClick={() => onOpenModal({ type: "new-task", monthTargetId: currentMonthTarget.id, pillar })}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl"
            >
              <Plus size={15} /> Nova
            </GradientButton>
          )}
        </div>
      </div>

      <Panel className="p-5">
        {monthTasks.length === 0 ? (
          <EmptyState text="Nenhuma tarefa neste mês. Clique em Sugerir mais." />
        ) : (
          <TaskList tasks={monthTasks} onToggle={toggleTask} onDelete={deleteTask} />
        )}
      </Panel>
    </div>
  );
}

/* ================================================================== */
/* Fechar o mês                                                        */
/* ================================================================== */

function CloseMonthModal({ goals, quarters, months, onClose, onSaved, setError }) {
  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const [values, setValues] = useState({});
  const [saving, setSaving] = useState(false);

  const rows = goals.map((g) => {
    const qs = quarters.filter((q) => q.annual_goal_id === g.id);
    const qIds = qs.map((q) => q.id);
    const mt = months.find((m) => qIds.includes(m.quarter_target_id) && m.month === currentMonth);
    return { goal: g, monthTarget: mt };
  }).filter((r) => r.monthTarget);

  const save = async () => {
    setSaving(true);
    try {
      for (const r of rows) {
        const raw = values[r.monthTarget.id];
        if (raw === undefined || raw === "") continue;
        const { error } = await supabase
          .from("month_targets")
          .update({ realized_value: parseValue(raw) })
          .eq("id", r.monthTarget.id);
        if (error) throw error;
      }
      onSaved();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <Modal onClose={onClose} wide>
      <div className="p-5">
        <div className="flex items-center justify-between mb-1">
          <h3 className="font-semibold text-[16px]">Fechar {MONTH_NAMES[currentMonth - 1]}</h3>
          <IconButton icon={X} onClick={onClose} />
        </div>
        <p className="text-[13px] mb-5" style={{ color: T.textMuted }}>
          Informe o que foi realizado em cada pilar. É isso que move o progresso do resultado.
        </p>
        <div className="flex flex-col gap-4">
          {rows.map(({ goal, monthTarget }) => {
            const tone = PILLAR_TONE[goal.pillar];
            return (
              <div key={monthTarget.id}>
                <p className="text-[11px] font-medium mb-1" style={{ color: tone.color }}>
                  {PILLARS[goal.pillar].label}
                </p>
                <FieldLabel>{goal.title}</FieldLabel>
                <div className="flex items-center gap-3">
                  <input
                    className={inputCls}
                    style={inputStyle}
                    value={values[monthTarget.id] ?? (monthTarget.realized_value ?? "")}
                    onChange={(e) => setValues((v) => ({ ...v, [monthTarget.id]: e.target.value }))}
                    placeholder="Realizado no mês"
                    inputMode="decimal"
                  />
                  <span className="text-[12px] whitespace-nowrap" style={{ color: T.textMuted }}>
                    meta {formatValue(monthTarget.target_value, goal.unit)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
        <GradientButton onClick={save} disabled={saving} className="w-full mt-6 py-2.5 rounded-xl">
          {saving ? "Salvando..." : "Salvar fechamento"}
        </GradientButton>
      </div>
    </Modal>
  );
}

/* ================================================================== */
/* Nova tarefa manual                                                  */
/* ================================================================== */

function NewTaskModal({ monthTargetId, pillar, onClose, onSaved, setError }) {
  const levers = PILLARS[pillar].levers;
  const [title, setTitle] = useState("");
  const [lever, setLever] = useState(levers[0]);
  const [priority, setPriority] = useState("Média");
  const [deadline, setDeadline] = useState(todayISO());
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    const { error } = await supabase.from("exec_tasks").insert({
      month_target_id: monthTargetId, title, lever, priority, deadline, source: "manual",
    });
    if (error) { setError(error.message); setSaving(false); return; }
    onSaved();
  };

  return (
    <Modal onClose={onClose}>
      <div className="p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-[16px]">Nova tarefa</h3>
          <IconButton icon={X} onClick={onClose} />
        </div>
        <div className="flex flex-col gap-3">
          <div>
            <FieldLabel>O que precisa ser feito</FieldLabel>
            <input className={inputCls} style={inputStyle} autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div>
            <FieldLabel>Alavanca</FieldLabel>
            <select className={inputCls} style={inputStyle} value={lever} onChange={(e) => setLever(e.target.value)}>
              {levers.map((l) => <option key={l}>{l}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel>Prioridade</FieldLabel>
              <select className={inputCls} style={inputStyle} value={priority} onChange={(e) => setPriority(e.target.value)}>
                {["Baixa", "Média", "Alta", "Urgente"].map((p) => <option key={p}>{p}</option>)}
              </select>
            </div>
            <div>
              <FieldLabel>Prazo</FieldLabel>
              <input type="date" className={inputCls} style={inputStyle} value={deadline} onChange={(e) => setDeadline(e.target.value)} />
            </div>
          </div>
        </div>
        <GradientButton onClick={save} disabled={!title.trim() || saving} className="w-full mt-5 py-2.5 rounded-xl">
          {saving ? "Salvando..." : "Criar tarefa"}
        </GradientButton>
      </div>
    </Modal>
  );
}

/* ================================================================== */
/* Configurações                                                       */
/* ================================================================== */

function SettingsView({ goals, session, reload, setError }) {
  const [confirming, setConfirming] = useState(false);

  const resetAll = async () => {
    const { error } = await supabase.from("annual_goals").delete().neq("id", "00000000-0000-0000-0000-000000000000");
    if (error) { setError(error.message); return; }
    reload();
  };

  return (
    <div>
      <h1 className="text-[22px] font-semibold tracking-tight mb-1">Configurações</h1>
      <p className="text-sm mb-6" style={{ color: T.textMuted }}>Conta e estrutura do plano.</p>

      <div className="flex flex-col gap-4 max-w-[640px]">
        <Panel className="p-5">
          <h3 className="font-semibold text-[14px] mb-3">Conta</h3>
          <p className="text-[13.5px]" style={{ color: T.textSecondary }}>{session.user.email}</p>
        </Panel>

        <Panel className="p-5">
          <h3 className="font-semibold text-[14px] mb-3">Estrutura do plano</h3>
          <div className="flex flex-col gap-3">
            {PILLAR_ORDER.map((p) => {
              const g = goals.find((x) => x.pillar === p);
              const tone = PILLAR_TONE[p];
              return (
                <div key={p} className="flex items-center justify-between py-1.5">
                  <div>
                    <p className="text-[11px]" style={{ color: tone.color }}>{PILLARS[p].label}</p>
                    <p className="text-[13.5px]">{g ? g.title : "—"}</p>
                  </div>
                  {g && (
                    <span className="text-[12px]" style={{ color: T.textMuted }}>
                      {formatValue(g.baseline, g.unit)} → {formatValue(g.target, g.unit)}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel className="p-5">
          <h3 className="font-semibold text-[14px] mb-1">Recomeçar o plano</h3>
          <p className="text-[12.5px] mb-3" style={{ color: T.textMuted }}>
            Apaga as 3 metas anuais e tudo que foi gerado a partir delas. Não dá para desfazer.
          </p>
          {confirming ? (
            <div className="flex items-center gap-2">
              <button
                onClick={resetAll}
                className="text-[13px] font-medium px-3.5 py-2 rounded-xl"
                style={{ background: T.redBg, color: T.red }}
              >
                Confirmar exclusão
              </button>
              <GhostButton onClick={() => setConfirming(false)}>Cancelar</GhostButton>
            </div>
          ) : (
            <GhostButton onClick={() => setConfirming(true)}>Recomeçar</GhostButton>
          )}
        </Panel>
      </div>
    </div>
  );
}
