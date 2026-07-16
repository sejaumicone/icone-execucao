/* Esqueleto de tarefas por área, usado quando a meta anual é desdobrada.
   São um ponto de partida genérico — a ideia é o usuário reescrever.
   Quando a IA (Gemini, no projeto maior) entrar, ela substitui isto.

   {alvo} é trocado pelo valor da meta mensal já formatado. */

const TEMPLATES = {
  Comercial: [
    { nome: "Levantar lista de prospects do mês", descricao: "Mapear os leads qualificados necessários para sustentar o alvo de {alvo}.", prioridade: "Alta" },
    { nome: "Colocar propostas na rua", descricao: "Enviar propostas em volume compatível com {alvo}, considerando a taxa de fechamento histórica.", prioridade: "Urgente" },
    { nome: "Fazer follow-up das propostas abertas", descricao: "Retomar contato com quem recebeu proposta e ainda não respondeu.", prioridade: "Alta" },
    { nome: "Reuniões de fechamento", descricao: "Sentar com os prospects quentes e fechar.", prioridade: "Urgente" },
    { nome: "Revisar pipeline e previsão", descricao: "Conferir se o funil comporta {alvo} e corrigir a rota se não comportar.", prioridade: "Média" },
  ],
  Marketing: [
    { nome: "Definir a campanha do mês", descricao: "Escolher oferta, público e canal que sustentam {alvo}.", prioridade: "Alta" },
    { nome: "Produzir os criativos e conteúdos", descricao: "Deixar pronto o material da campanha antes do início da veiculação.", prioridade: "Alta" },
    { nome: "Publicar e distribuir", descricao: "Colocar a campanha no ar nos canais definidos.", prioridade: "Urgente" },
    { nome: "Acompanhar métricas da campanha", descricao: "Medir alcance, custo por lead e conversão contra o alvo de {alvo}.", prioridade: "Média" },
    { nome: "Ajustar com base nos números", descricao: "Cortar o que não performou e reforçar o que trouxe resultado.", prioridade: "Média" },
  ],
  Financeiro: [
    { nome: "Fechar o mês", descricao: "Consolidar entradas e saídas e comparar com o alvo de {alvo}.", prioridade: "Alta" },
    { nome: "Conciliar contas", descricao: "Bater extratos contra o registrado no sistema.", prioridade: "Média" },
    { nome: "Revisar custos e assinaturas", descricao: "Identificar gasto que não sustenta a meta e cortar.", prioridade: "Média" },
    { nome: "Projetar o fluxo de caixa", descricao: "Antecipar aperto de caixa antes que ele aconteça.", prioridade: "Alta" },
    { nome: "Cobrar inadimplentes", descricao: "Recuperar recebíveis atrasados que impactam {alvo}.", prioridade: "Urgente" },
  ],
  Operações: [
    { nome: "Mapear o gargalo do mês", descricao: "Achar o ponto que limita a entrega e atrapalha {alvo}.", prioridade: "Alta" },
    { nome: "Padronizar a entrega", descricao: "Documentar o passo a passo do que hoje depende de improviso.", prioridade: "Média" },
    { nome: "Treinar a equipe no processo", descricao: "Garantir que todo mundo executa do mesmo jeito.", prioridade: "Média" },
    { nome: "Medir capacidade x demanda", descricao: "Verificar se a operação aguenta o volume que {alvo} exige.", prioridade: "Alta" },
    { nome: "Eliminar retrabalho", descricao: "Atacar a causa do que está sendo refeito.", prioridade: "Média" },
  ],
  Atendimento: [
    { nome: "Revisar chamados em aberto", descricao: "Zerar a fila e identificar o que mais gera contato.", prioridade: "Alta" },
    { nome: "Reduzir o tempo de primeira resposta", descricao: "Atacar o que está atrasando o primeiro retorno ao cliente.", prioridade: "Urgente" },
    { nome: "Coletar feedback dos clientes", descricao: "Ouvir quem usa e trazer o que trava a meta de {alvo}.", prioridade: "Média" },
    { nome: "Documentar as dúvidas recorrentes", descricao: "Transformar o que mais se repete em material de autoatendimento.", prioridade: "Baixa" },
    { nome: "Treinar o time nos casos difíceis", descricao: "Alinhar como resolver os cenários que mais escalam.", prioridade: "Média" },
  ],
};

/* Tarefas para uma meta mensal. `alvoFormatado` já vem pronto ("R$ 333.333").
   Área desconhecida cai no Comercial, que é o caso mais comum aqui. */
export const templateTasksFor = (area, alvoFormatado) => {
  const base = TEMPLATES[area] || TEMPLATES.Comercial;
  return base.map((t) => ({
    ...t,
    descricao: t.descricao.replace("{alvo}", alvoFormatado || "a meta do mês"),
  }));
};

export const TEMPLATE_AREAS = Object.keys(TEMPLATES);
