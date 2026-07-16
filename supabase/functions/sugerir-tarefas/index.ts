// Sugere tarefas para uma meta mensal usando a API da Anthropic.
//
// A chave NUNCA pode ficar no frontend: tudo que é VITE_* vai para o bundle
// público. Por isso esta função roda no servidor e lê a chave do ambiente.
// Cadastre com:  supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
//
// O Supabase exige JWT válido por padrão, então só quem está logado chama.

import Anthropic from "npm:@anthropic-ai/sdk@0.111.0";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });

const SCHEMA = {
  type: "object",
  properties: {
    tarefas: {
      type: "array",
      items: {
        type: "object",
        properties: {
          nome: { type: "string", description: "Ação curta e concreta, no imperativo." },
          descricao: { type: "string", description: "Uma frase explicando o que fazer e por que isso move a meta." },
          prioridade: { type: "string", enum: ["Baixa", "Média", "Alta", "Urgente"] },
        },
        required: ["nome", "descricao", "prioridade"],
        additionalProperties: false,
      },
    },
  },
  required: ["tarefas"],
  additionalProperties: false,
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) {
    return json({ erro: "ANTHROPIC_API_KEY não está cadastrada nos secrets deste projeto Supabase." }, 500);
  }

  try {
    const { titulo, area, unidade, valor_meta, prazo, meta_pai } = await req.json();
    if (!titulo) return json({ erro: "Informe o título da meta." }, 400);

    const alvo =
      valor_meta != null && Number(valor_meta) > 0
        ? `${unidade === "R$" ? "R$ " : ""}${Number(valor_meta).toLocaleString("pt-BR")}${unidade && unidade !== "R$" ? " " + unidade : ""}`
        : "sem valor numérico definido";

    const anthropic = new Anthropic({ apiKey });

    const response = await anthropic.messages.create({
      model: "claude-opus-4-8",
      max_tokens: 16000,
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
      system:
        "Você ajuda uma assessoria de negócios brasileira a transformar metas em tarefas executáveis. " +
        "Sugira de 5 a 8 tarefas concretas, específicas para a meta descrita — nada de conselho genérico " +
        "tipo 'fazer reunião de alinhamento'. Cada tarefa deve ser algo que uma pessoa consegue começar " +
        "e terminar, e que mova o número da meta. Escreva em português do Brasil.",
      messages: [
        {
          role: "user",
          content: [
            `Meta mensal: ${titulo}`,
            meta_pai ? `Faz parte da meta trimestral: ${meta_pai}` : null,
            `Área: ${area || "não informada"}`,
            `Alvo do mês: ${alvo}`,
            prazo ? `Prazo: ${prazo}` : null,
            "",
            "Quais tarefas essa pessoa deve fazer para bater essa meta?",
          ]
            .filter(Boolean)
            .join("\n"),
        },
      ],
    });

    if (response.stop_reason === "refusal") {
      return json({ erro: "O modelo recusou a solicitação para esta meta." }, 200);
    }

    const bloco = response.content.find((b) => b.type === "text");
    if (!bloco || bloco.type !== "text") return json({ erro: "Resposta vazia do modelo." }, 502);

    const parsed = JSON.parse(bloco.text);
    return json({ tarefas: parsed.tarefas ?? [] });
  } catch (e) {
    console.error("sugerir-tarefas falhou:", e);
    return json({ erro: `Falha ao gerar sugestões: ${e instanceof Error ? e.message : String(e)}` }, 500);
  }
});
