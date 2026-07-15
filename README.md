# Execução — Ícone

Painel de gestão estratégica, metas e execução (Anual → Trimestral → Mensal → Tarefas), conectado ao Supabase.

## 1. Configurar localmente

```bash
npm install
cp .env.example .env
```

Abra o `.env` e preencha com os dados do seu projeto Supabase (**Project Settings → API**):

```
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=SUA-ANON-KEY-AQUI
```

Rode o schema SQL (`schema-supabase.sql`) no **SQL Editor** do Supabase antes de continuar.

## 2. Rodar localmente

```bash
npm run dev
```

Acesse http://localhost:5173, crie uma conta pela tela de login (isso já cria seu perfil automaticamente) e comece a cadastrar metas.

## 3. Subir no GitHub

```bash
git init
git add .
git commit -m "Primeira versão do painel de execução"
git branch -M main
git remote add origin https://github.com/SEU-USUARIO/icone-execucao.git
git push -u origin main
```

## 4. Deploy na Vercel

1. Importe o repositório do GitHub em vercel.com/new
2. Em **Environment Variables**, adicione as mesmas duas variáveis do `.env`:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Deploy — pronto, a Vercel atualiza sozinha a cada push no GitHub.

## Estrutura

- `src/App.jsx` — toda a aplicação (auth, dashboard, metas, tarefas)
- `src/supabaseClient.js` — conexão com o Supabase
- `schema-supabase.sql` (na raiz do projeto de saída) — script para criar as tabelas no Supabase
