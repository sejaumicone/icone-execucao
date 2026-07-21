import React from "react";

export const T = {
  page: "#0A0C13",
  sidebar: "#0D0F18",
  sidebarBorder: "#1C1F2C",
  panel: "#12141F",
  panelDeep: "#0E1019",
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

export const GRADIENT = `linear-gradient(135deg, ${T.accentFrom}, ${T.accentTo})`;

export const PILLAR_TONE = {
  comercial: { color: "#8FA6FF", bg: "rgba(76,126,255,0.14)", border: "rgba(76,126,255,0.35)" },
  financeiro: { color: "#34D399", bg: "rgba(52,211,153,0.14)", border: "rgba(52,211,153,0.35)" },
  operacoes: { color: "#C084FC", bg: "rgba(192,132,252,0.14)", border: "rgba(192,132,252,0.35)" },
};

export const priorityTone = {
  Baixa: { bg: T.grayBg, text: T.gray },
  Média: { bg: T.accentBg, text: T.accentText },
  Alta: { bg: T.amberBg, text: T.amber },
  Urgente: { bg: T.redBg, text: T.red },
};

export function Panel({ children, className = "", style = {} }) {
  return (
    <div
      className={`rounded-2xl ${className}`}
      style={{ background: T.panel, border: `1px solid ${T.panelBorder}`, ...style }}
    >
      {children}
    </div>
  );
}

export function ProgressBar({ value, tone = "accent", size = "md" }) {
  const solids = { accent: T.accentText, green: T.green, amber: T.amber, red: T.red, gray: T.gray };
  const h = size === "sm" ? 6 : size === "lg" ? 10 : 8;
  return (
    <div style={{ height: h, background: "#1C1E2B", borderRadius: 999 }} className="w-full overflow-hidden">
      <div
        style={{
          width: `${Math.min(100, Math.max(0, value))}%`,
          background: tone === "accent" ? GRADIENT : solids[tone],
          height: "100%",
          borderRadius: 999,
          transition: "width 500ms ease",
        }}
      />
    </div>
  );
}

export function Pill({ label, tone }) {
  return (
    <span
      className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap"
      style={{ background: tone.bg, color: tone.text }}
    >
      {label}
    </span>
  );
}

export function GradientButton({ children, onClick, disabled, className = "", type = "button" }) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`text-sm font-medium transition-opacity hover:opacity-90 disabled:opacity-40 ${className}`}
      style={{ background: GRADIENT, color: "#fff" }}
    >
      {children}
    </button>
  );
}

export function GhostButton({ children, onClick, className = "" }) {
  return (
    <button
      onClick={onClick}
      className={`text-sm font-medium rounded-xl px-3.5 py-2 transition-colors ${className}`}
      style={{ background: "transparent", color: T.textSecondary, border: `1px solid ${T.panelBorder}` }}
    >
      {children}
    </button>
  );
}

export function IconButton({ icon: Icon, onClick, title }) {
  return (
    <button
      onClick={onClick}
      title={title}
      className="p-1.5 rounded-lg transition-colors"
      style={{ color: T.textMuted }}
      onMouseEnter={(e) => {
        e.currentTarget.style.color = T.textPrimary;
        e.currentTarget.style.background = "#1C1E2B";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.color = T.textMuted;
        e.currentTarget.style.background = "transparent";
      }}
    >
      <Icon size={16} />
    </button>
  );
}

export function EmptyState({ text }) {
  return (
    <p className="text-sm py-6 text-center" style={{ color: T.textMuted }}>
      {text}
    </p>
  );
}

export function FieldLabel({ children }) {
  return (
    <label className="block text-[12px] font-medium mb-1.5" style={{ color: T.textSecondary }}>
      {children}
    </label>
  );
}

export const inputStyle = {
  width: "100%",
  background: T.panelDeep,
  border: `1px solid ${T.panelBorder}`,
  borderRadius: 8,
  padding: "9px 12px",
  fontSize: 14,
  color: T.textPrimary,
  outline: "none",
};

export const inputCls = "w-full rounded-lg focus:outline-none";

export function Modal({ children, onClose, wide }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.65)" }}
      onClick={onClose}
    >
      <div
        className={`rounded-2xl w-full ${wide ? "max-w-[600px]" : "max-w-[440px]"} max-h-[86vh] overflow-y-auto`}
        style={{ background: T.panel, border: `1px solid ${T.panelBorder}`, boxShadow: "0 20px 60px rgba(0,0,0,0.55)" }}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}
