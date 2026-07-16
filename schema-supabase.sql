-- ============================================================
-- Execução — Schema Supabase
-- Hierarquia: Meta Anual > Meta Trimestral > Meta Mensal > Tarefas
-- ============================================================

-- 1) Perfis (um por colaborador, ligado ao auth.users do Supabase)
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  area text,
  created_at timestamptz default now()
);

-- 2) Metas Anuais
-- Máx. 8 metas anuais (limite aplicado na interface).
create table if not exists yearly_goals (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  area text not null,
  owner_id uuid references profiles(id),
  start_date date not null,
  end_date date not null,
  status text not null default 'Não iniciada'
    check (status in ('Não iniciada','Em andamento','Em risco','Concluída','Cancelada')),
  notes text,
  next_action text,
  target_value numeric,          -- alvo: 12000000 para "faturar 12 milhões"
  unit text not null default 'R$', -- R$, seguidores, lojas, clientes, unidades, %
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 3) Metas Trimestrais
-- Máx. 5 por meta anual (limite aplicado na interface).
create table if not exists quarterly_goals (
  id uuid primary key default gen_random_uuid(),
  yearly_goal_id uuid not null references yearly_goals(id) on delete cascade,
  title text not null,
  area text not null,
  owner_id uuid references profiles(id),
  deadline date not null,
  status text not null default 'Não iniciada'
    check (status in ('Não iniciada','Em andamento','Em risco','Concluída','Cancelada')),
  notes text,
  next_action text,
  target_value numeric,
  unit text not null default 'R$',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 4) Metas Mensais
-- Máx. 10 por meta trimestral (limite aplicado na interface).
-- realized_value só existe aqui: trimestral e anual somam o que foi lançado
-- nas mensais. É o único ponto onde o resultado é informado.
create table if not exists monthly_goals (
  id uuid primary key default gen_random_uuid(),
  quarterly_goal_id uuid not null references quarterly_goals(id) on delete cascade,
  title text not null,
  area text not null,
  owner_id uuid references profiles(id),
  deadline date not null,
  status text not null default 'Não iniciada'
    check (status in ('Não iniciada','Em andamento','Em risco','Concluída','Cancelada')),
  notes text,
  next_action text,
  target_value numeric,
  unit text not null default 'R$',
  realized_value numeric not null default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 5) Tarefas
create table if not exists tasks (
  id uuid primary key default gen_random_uuid(),
  monthly_goal_id uuid not null references monthly_goals(id) on delete cascade,
  name text not null,
  description text,
  owner_id uuid references profiles(id),
  priority text not null default 'Média'
    check (priority in ('Baixa','Média','Alta','Urgente')),
  category text,
  task_date date,
  deadline date not null,
  status text not null default 'Não iniciada'
    check (status in ('Não iniciada','Em andamento','Aguardando','Concluída','Cancelada')),
  estimated_hours numeric default 0,
  spent_hours numeric default 0,
  completed_at date,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- ============================================================
-- Índices — acelera os filtros que o dashboard usa o tempo todo
-- ============================================================
create index if not exists idx_quarterly_yearly on quarterly_goals(yearly_goal_id);
create index if not exists idx_monthly_quarterly on monthly_goals(quarterly_goal_id);
create index if not exists idx_tasks_monthly on tasks(monthly_goal_id);
create index if not exists idx_tasks_owner on tasks(owner_id);
create index if not exists idx_tasks_deadline on tasks(deadline);
create index if not exists idx_tasks_status on tasks(status);

-- ============================================================
-- updated_at automático
-- ============================================================
create or replace function set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger trg_yearly_updated before update on yearly_goals
  for each row execute function set_updated_at();
create trigger trg_quarterly_updated before update on quarterly_goals
  for each row execute function set_updated_at();
create trigger trg_monthly_updated before update on monthly_goals
  for each row execute function set_updated_at();
create trigger trg_tasks_updated before update on tasks
  for each row execute function set_updated_at();

-- ============================================================
-- RLS — qualquer colaborador autenticado da Ícone pode ler e
-- editar tudo (mesmo padrão usado no Painel Comercial Ícone)
-- ============================================================
alter table profiles enable row level security;
alter table yearly_goals enable row level security;
alter table quarterly_goals enable row level security;
alter table monthly_goals enable row level security;
alter table tasks enable row level security;

create policy "profiles_select_all" on profiles for select using (auth.role() = 'authenticated');
create policy "profiles_update_own" on profiles for update using (auth.uid() = id);
create policy "profiles_insert_own" on profiles for insert with check (auth.uid() = id);

create policy "yearly_all_authenticated" on yearly_goals for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

create policy "quarterly_all_authenticated" on quarterly_goals for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

create policy "monthly_all_authenticated" on monthly_goals for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

create policy "tasks_all_authenticated" on tasks for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

-- ============================================================
-- Cria o profile automaticamente quando alguém se cadastra
-- ============================================================
create or replace function handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.email));
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();
