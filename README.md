# Execução — Ícone

Painel de execução baseado em 3 pilares (Comercial, Financeiro, Operações),
com trimestres e meses gerados automaticamente e tarefas sugeridas por alavanca.

## Como funciona

1. **Onboarding** — o gestor define 1 meta anual por pilar (3 no total).
2. O sistema cria sozinho os 4 trimestres, os 12 meses e as tarefas do mês.
3. **Uso diário** — abre em "Hoje", conclui as tarefas do dia.
4. **Fechamento mensal** — informa o realizado de cada pilar; o progresso do
   resultado sobe em cascata até a meta anual.

### Tipos de métrica

| Tipo | Exemplo | Distribuição trimestral |
|---|---|---|
| acumulo | Faturar R$ 1,2M | Linear (25% do volume) |
| marco | Padronizar 4 processos | Linear (1 por trimestre) |
| nivel | Margem 12% → 20% | Progressiva (15/22/28/35) |
| reducao | Inadimplência 8% → 3% | Progressiva (15/22/28/35) |

## Rodar localmente

```bash
npm install
cp .env.example .env   # e cole a anon key
npm run dev
```

## Variáveis de ambiente

```
VITE_SUPABASE_URL=https://uxbdyvpydknalxzyuoux.supabase.co
VITE_SUPABASE_ANON_KEY=<anon/publishable key do Supabase>
```

A URL usa o código do projeto, **não** o nome dele.

## Banco

O schema já está aplicado no Supabase. O arquivo `schema-v2.sql` fica como
referência. Tabelas: `annual_goals`, `quarter_targets`, `month_targets`,
`exec_tasks`.

## Estrutura

- `src/domain.js` — regras de negócio: pilares, alavancas, distribuição, tarefas
- `src/ui.jsx` — tokens visuais e componentes base
- `src/App.jsx` — telas: login, onboarding, dashboard, pilares, fechamento
