-- ============================================================
-- Execução v2 — já aplicado no projeto uxbdyvpydknalxzyuoux
-- Este arquivo fica no repositório como referência/histórico.
-- As tabelas antigas (yearly_goals, quarterly_goals, monthly_goals,
-- tasks, profiles) foram preservadas e NÃO são usadas pela v2.
-- ============================================================

create table if not exists annual_goals (
  id uuid primary key default gen_random_uuid(),
  pillar text not null check (pillar in ('comercial','financeiro','operacoes')),
  title text not null,
  metric_type text not null check (metric_type in ('acumulo','nivel','reducao','marco')),
  unit text not null check (unit in ('brl','percent','number')),
  baseline numeric not null default 0,
  target numeric not null,
  year int not null,
  next_action text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists quarter_targets (
  id uuid primary key default gen_random_uuid(),
  annual_goal_id uuid not null references annual_goals(id) on delete cascade,
  quarter int not null check (quarter between 1 and 4),
  target_value numeric not null,
  realized_value numeric,
  next_action text,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (annual_goal_id, quarter)
);

create table if not exists month_targets (
  id uuid primary key default gen_random_uuid(),
  quarter_target_id uuid not null references quarter_targets(id) on delete cascade,
  month int not null check (month between 1 and 12),
  target_value numeric not null,
  realized_value numeric,
  next_action text,
  tasks_generated boolean not null default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (quarter_target_id, month)
);

create table if not exists exec_tasks (
  id uuid primary key default gen_random_uuid(),
  month_target_id uuid not null references month_targets(id) on delete cascade,
  lever text not null,
  title text not null,
  description text,
  priority text not null default 'Média' check (priority in ('Baixa','Média','Alta','Urgente')),
  deadline date not null,
  status text not null default 'Não iniciada'
    check (status in ('Não iniciada','Em andamento','Aguardando','Concluída','Cancelada')),
  source text not null default 'sugerida' check (source in ('sugerida','manual')),
  completed_at date,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists idx_qt_annual on quarter_targets(annual_goal_id);
create index if not exists idx_mt_quarter on month_targets(quarter_target_id);
create index if not exists idx_et_month on exec_tasks(month_target_id);
create index if not exists idx_et_deadline on exec_tasks(deadline);
create index if not exists idx_et_status on exec_tasks(status);
create index if not exists idx_et_completed on exec_tasks(completed_at);

create or replace function exec_set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists trg_ag_upd on annual_goals;
create trigger trg_ag_upd before update on annual_goals
  for each row execute function exec_set_updated_at();
drop trigger if exists trg_qt_upd on quarter_targets;
create trigger trg_qt_upd before update on quarter_targets
  for each row execute function exec_set_updated_at();
drop trigger if exists trg_mt_upd on month_targets;
create trigger trg_mt_upd before update on month_targets
  for each row execute function exec_set_updated_at();
drop trigger if exists trg_et_upd on exec_tasks;
create trigger trg_et_upd before update on exec_tasks
  for each row execute function exec_set_updated_at();

alter table annual_goals enable row level security;
alter table quarter_targets enable row level security;
alter table month_targets enable row level security;
alter table exec_tasks enable row level security;

-- Ferramenta de usuário único: qualquer conta autenticada acessa tudo.
create policy ag_all on annual_goals   for all to authenticated using (true) with check (true);
create policy qt_all on quarter_targets for all to authenticated using (true) with check (true);
create policy mt_all on month_targets  for all to authenticated using (true) with check (true);
create policy et_all on exec_tasks     for all to authenticated using (true) with check (true);
