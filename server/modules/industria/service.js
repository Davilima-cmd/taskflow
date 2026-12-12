const IndustriaRepository = require("./repository");
const PedidosRepository = require("../pedidos/repository");
const EstoqueService = require("../estoque/service");
const EstoqueRepository = require("../estoque/repository");
const ComprasRepository = require("../compras/repository");
const { buildPurchaseSuggestion } = require("../estoque/domain");
const {
  STATUS_ORDEM_PRODUCAO,
  STATUS_ORDEM_ABERTA,
  podeTransicionarOrdem,
  quantidadeRestante,
  calcularInsumosNecessarios,
  agregarNecessidadePorInsumo,
} = require("./domain");

/** Status de compra que contam como "em andamento" no planejamento. */
const STATUS_COMPRA_EM_ANDAMENTO = ["APPROVED", "ORDERED"];

function erro(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

function normalizeInsumosFicha(insumos) {
  return (Array.isArray(insumos) ? insumos : []).map((insumo) => ({
    insumo_produto_id:
      Number(insumo.insumo_produto_id ?? insumo.produto_id ?? 0) || null,
    quantidade_por_unidade: Number(
      insumo.quantidade_por_unidade ?? insumo.quantidade ?? 0,
    ),
    unidade: insumo.unidade ? String(insumo.unidade).trim() : null,
  }));
}

/**
 * Disponibilidade por produto a partir dos saldos (físico − reservado,
 * conta única em estoque/domain.js): soma o disponível de todos os
 * depósitos da empresa.
 */
function disponivelPorProduto(saldos = []) {
  const porProduto = new Map();
  for (const saldo of Array.isArray(saldos) ? saldos : []) {
    const produtoId = Number(saldo.product_id || saldo.produto_id || 0);
    if (!produtoId) continue;
    const disponivel = Number(
      saldo.available_quantity ??
        Number(saldo.quantity || 0) - Number(saldo.reserved_quantity || 0),
    );
    porProduto.set(produtoId, (porProduto.get(produtoId) || 0) + disponivel);
  }
  return porProduto;
}

const IndustriaService = {
  // --------------------------------------------------------------------------
  // Fichas técnicas
  // --------------------------------------------------------------------------
  async listFichas(user, filters = {}) {
    return IndustriaRepository.listFichas(user.company_id || null, filters);
  },

  async getFicha(user, id) {
    const companyId = user.company_id || null;
    const ficha = await IndustriaRepository.findFichaById(id, companyId);
    if (!ficha) throw erro("Ficha técnica não encontrada.", 404);
    const insumos = await IndustriaRepository.insumosForFicha(id, companyId);
    return { ...ficha, insumos };
  },

  /**
   * Cria a ficha técnica do produto. Só uma ficha ativa por produto: a
   * nova desativa a anterior e soma a versão (a antiga continua no
   * banco, para histórico — a ordem já aberta mantém a foto dos insumos
   * calculados em ordem_producao_insumos).
   */
  async createFicha(user, payload = {}) {
    const companyId = user.company_id || null;
    const produtoId = Number(payload.produto_id ?? payload.product_id ?? 0);
    if (!produtoId) throw erro("produto_id é obrigatório.");
    const insumos = normalizeInsumosFicha(payload.insumos);
    if (!insumos.length) {
      throw erro("A ficha técnica precisa de ao menos um insumo.");
    }
    for (const insumo of insumos) {
      if (!insumo.insumo_produto_id) {
        throw erro("Cada insumo precisa de insumo_produto_id.");
      }
      if (!(Number(insumo.quantidade_por_unidade) > 0)) {
        throw erro(
          `Insumo ${insumo.insumo_produto_id} precisa de quantidade_por_unidade maior que zero.`,
        );
      }
    }

    await IndustriaRepository.desativarFichasProduto(produtoId, companyId);
    const versao =
      (await IndustriaRepository.maxVersaoFicha(produtoId, companyId)) + 1;
    const ficha = await IndustriaRepository.createFicha({
      company_id: companyId,
      produto_id: produtoId,
      nome: payload.nome || null,
      versao,
      ativa: true,
      observacoes: payload.observacoes || null,
    });
    const insumosCriados = await IndustriaRepository.insertFichaInsumos(
      ficha.id,
      insumos,
      companyId,
    );
    return { ...ficha, insumos: insumosCriados };
  },

  async updateFicha(user, id, payload = {}) {
    const companyId = user.company_id || null;
    const current = await IndustriaRepository.findFichaById(id, companyId);
    if (!current) throw erro("Ficha técnica não encontrada.", 404);
    const atualizada = await IndustriaRepository.updateFicha(id, companyId, {
      nome: payload.nome,
      observacoes: payload.observacoes,
    });
    let insumos = null;
    if (Array.isArray(payload.insumos)) {
      const normalizados = normalizeInsumosFicha(payload.insumos);
      for (const insumo of normalizados) {
        if (!insumo.insumo_produto_id) {
          throw erro("Cada insumo precisa de insumo_produto_id.");
        }
        if (!(Number(insumo.quantidade_por_unidade) > 0)) {
          throw erro(
            `Insumo ${insumo.insumo_produto_id} precisa de quantidade_por_unidade maior que zero.`,
          );
        }
      }
      insumos = await IndustriaRepository.replaceFichaInsumos(
        id,
        normalizados,
        companyId,
      );
    } else {
      insumos = await IndustriaRepository.insumosForFicha(id, companyId);
    }
    return { ...atualizada, insumos };
  },

  async removeFicha(user, id) {
    const removed = await IndustriaRepository.softDeleteFicha(
      id,
      user.company_id || null,
    );
    if (!removed) throw erro("Ficha técnica não encontrada.", 404);
    return { ok: true };
  },

  // --------------------------------------------------------------------------
  // Ordens de produção
  // --------------------------------------------------------------------------
  async listOrdens(user, filters = {}) {
    return IndustriaRepository.listOrdens(user.company_id || null, filters);
  },

  async getOrdem(user, id) {
    const companyId = user.company_id || null;
    const ordem = await IndustriaRepository.findOrdemById(id, companyId);
    if (!ordem) throw erro("Ordem de produção não encontrada.", 404);
    const insumos = await IndustriaRepository.insumosForOrdem(id, companyId);
    const apontamentos = await IndustriaRepository.apontamentosForOrdem(
      id,
      companyId,
    );
    return { ...ordem, insumos, apontamentos };
  },

  async createOrdem(user, payload = {}) {
    const companyId = user.company_id || null;
    const produtoId = Number(payload.produto_id ?? payload.product_id ?? 0);
    if (!produtoId) throw erro("produto_id é obrigatório.");
    const quantidade = Number(payload.quantidade ?? 0);
    if (!(quantidade > 0)) {
      throw erro("A ordem de produção precisa de quantidade maior que zero.");
    }
    const pedidoId = Number(payload.pedido_id ?? payload.order_id ?? 0) || null;
    if (pedidoId) {
      const pedido = await PedidosRepository.findTask(pedidoId, companyId);
      if (!pedido) throw erro("Pedido não encontrado.", 404);
    }
    return IndustriaRepository.createOrdem({
      company_id: companyId,
      pedido_id: pedidoId,
      produto_id: produtoId,
      quantidade,
      status: "ABERTA",
      observacoes: payload.observacoes || null,
    });
  },

  async iniciarOrdem(user, id) {
    const companyId = user.company_id || null;
    const ordem = await IndustriaRepository.findOrdemById(id, companyId);
    if (!ordem) throw erro("Ordem de produção não encontrada.", 404);
    const status = String(ordem.status || "").toUpperCase();
    if (!podeTransicionarOrdem(status, "EM_PRODUCAO")) {
      throw erro(
        `Ordem ${status} não pode iniciar. Transições permitidas: ${STATUS_ORDEM_PRODUCAO.join(", ")}.`,
      );
    }
    return IndustriaRepository.updateOrdem(id, companyId, {
      status: "EM_PRODUCAO",
    });
  },

  async cancelarOrdem(user, id) {
    const companyId = user.company_id || null;
    const ordem = await IndustriaRepository.findOrdemById(id, companyId);
    if (!ordem) throw erro("Ordem de produção não encontrada.", 404);
    const status = String(ordem.status || "").toUpperCase();
    if (!podeTransicionarOrdem(status, "CANCELADA")) {
      throw erro(`Ordem ${status} não pode ser cancelada.`);
    }
    return IndustriaRepository.updateOrdem(id, companyId, {
      status: "CANCELADA",
    });
  },

  /**
   * Abre a ordem: calcula os insumos necessários (quantidade restante ×
   * ficha técnica ativa) e verifica a disponibilidade em estoque,
   * informando o que falta. O cálculo é persistido como foto em
   * ordem_producao_insumos (substituindo o cálculo anterior da ordem).
   *
   * Sem ficha técnica ativa, a ordem não tem insumos para calcular — o
   * retorno sinaliza `sem_ficha_tecnica` em vez de falhar: a produção
   * pode existir sem BOM cadastrado, mas o planejamento não enxerga
   * essa ordem.
   */
  async calcularInsumos(user, ordemId) {
    const companyId = user.company_id || null;
    const ordem = await IndustriaRepository.findOrdemById(ordemId, companyId);
    if (!ordem) throw erro("Ordem de produção não encontrada.", 404);

    const restante = quantidadeRestante(ordem);
    const ficha = await IndustriaRepository.findFichaAtivaPorProduto(
      ordem.produto_id,
      companyId,
    );
    if (!ficha) {
      return {
        ordem,
        ficha_tecnica: null,
        quantidade_restante: restante,
        insumos: [],
        sem_ficha_tecnica: true,
        tem_falta: false,
      };
    }

    const insumosFicha = await IndustriaRepository.insumosForFicha(
      ficha.id,
      companyId,
    );
    const necessidade = calcularInsumosNecessarios(restante, insumosFicha);
    const saldos = await EstoqueRepository.listSaldos(companyId);
    const disponivel = disponivelPorProduto(saldos);
    const produtos = await EstoqueRepository.listProdutos(companyId);
    const nomePorProduto = new Map(
      (Array.isArray(produtos) ? produtos : []).map((p) => [
        Number(p.id),
        { nome: p.name || "", unidade: p.unidade || "UN" },
      ]),
    );

    const insumos = necessidade.map((item) => {
      const info = nomePorProduto.get(Number(item.insumo_produto_id)) || {};
      const disponivelInsumo = disponivel.get(Number(item.insumo_produto_id)) || 0;
      return {
        insumo_produto_id: item.insumo_produto_id,
        nome: info.nome || "",
        unidade: info.unidade || "UN",
        quantidade_por_unidade: item.quantidade_por_unidade,
        quantidade_necessaria: item.quantidade_necessaria,
        quantidade_disponivel: disponivelInsumo,
        quantidade_falta: Math.max(
          0,
          Math.round((item.quantidade_necessaria - disponivelInsumo) * 100) / 100,
        ),
      };
    });

    const snapshot = await IndustriaRepository.replaceOrdemInsumos(
      ordem.id,
      insumos.map((item) => ({
        insumo_produto_id: item.insumo_produto_id,
        quantidade_necessaria: item.quantidade_necessaria,
        quantidade_disponivel: item.quantidade_disponivel,
        quantidade_falta: item.quantidade_falta,
      })),
      companyId,
    );

    return {
      ordem,
      ficha_tecnica: { id: ficha.id, versao: ficha.versao, nome: ficha.nome },
      quantidade_restante: restante,
      insumos,
      insumos_registrados: snapshot,
      sem_ficha_tecnica: false,
      tem_falta: insumos.some((item) => item.quantidade_falta > 0),
    };
  },

  // --------------------------------------------------------------------------
  // Apontamento de produção finalizada
  // --------------------------------------------------------------------------
  async listApontamentos(user, ordemId) {
    const companyId = user.company_id || null;
    const ordem = await IndustriaRepository.findOrdemById(ordemId, companyId);
    if (!ordem) throw erro("Ordem de produção não encontrada.", 404);
    return IndustriaRepository.apontamentosForOrdem(ordemId, companyId);
  },

  /**
   * Apontamento de produção finalizada.
   *
   * 1. Grava o apontamento e atualiza o contador da ordem (ABERTA vira
   *    EM_PRODUCAO no primeiro apontamento; FINALIZADA quando o
   *    finalizado alcança a quantidade pedida).
   * 2. Alimenta o estoque com movimento de `entrada` do produto acabado
   *    (origem `ordem_producao`) — é isso que libera o doc. saída a
   *    vender, e a entrada reavalia os pedidos "aguardando estoque"
   *    (listener `estoque_movimento_registrado`, ver _eventListeners.js).
   *
   * LIMITE CONHECIDO — não é uma transação única: o apontamento e a
   * entrada rodam em transações próprias (mesma limitação já registrada
   * no lote 1 para reserva e doc. saída). O depósito é validado ANTES
   * da primeira escrita, e a entrada só soma físico — não há regra de
   * domínio que a bloqueie — então a falha no meio é só de
   * infraestrutura.
   */
  async apontarProducao(user, ordemId, payload = {}) {
    const companyId = user.company_id || null;
    const ordem = await IndustriaRepository.findOrdemById(ordemId, companyId);
    if (!ordem) throw erro("Ordem de produção não encontrada.", 404);
    const status = String(ordem.status || "").toUpperCase();
    if (status === "CANCELADA") {
      throw erro("Ordem cancelada não recebe apontamento de produção.");
    }
    if (status === "FINALIZADA") {
      throw erro("Ordem já finalizada — não recebe mais apontamento.");
    }
    const quantidade = Number(
      payload.quantidade_finalizada ?? payload.quantidade ?? 0,
    );
    if (!(quantidade > 0)) {
      throw erro("O apontamento precisa de quantidade_finalizada maior que zero.");
    }
    const jaFinalizado = Number(ordem.quantidade_finalizada || 0);
    const quantidadeTotal = Number(ordem.quantidade || 0);
    if (jaFinalizado + quantidade > quantidadeTotal) {
      throw erro(
        `Apontamento de ${quantidade} passa a quantidade da ordem ` +
          `(${quantidadeTotal}, já finalizados ${jaFinalizado}).`,
      );
    }

    // Depósito validado antes da primeira escrita.
    let armazemId = Number(payload.armazem_id ?? payload.armazemId ?? 0) || null;
    if (!armazemId) {
      const armazens = await EstoqueRepository.listArmazens(companyId);
      armazemId = armazens.length ? armazens[0].id : null;
    }
    if (!armazemId) {
      throw erro(
        "Sem depósito na empresa para dar entrada no produto acabado. Cadastre um depósito antes de apontar a produção.",
      );
    }

    const apontamento = await IndustriaRepository.createApontamento({
      company_id: companyId,
      ordem_producao_id: ordem.id,
      quantidade_finalizada: quantidade,
      armazem_id: armazemId,
      usuario_id: user.id || null,
      observacoes: payload.observacoes || null,
    });

    const novoFinalizado =
      Math.round((jaFinalizado + quantidade) * 100) / 100;
    const novoStatus =
      novoFinalizado >= quantidadeTotal ? "FINALIZADA" : "EM_PRODUCAO";
    const ordemAtualizada = await IndustriaRepository.updateOrdem(
      ordem.id,
      companyId,
      { quantidade_finalizada: novoFinalizado, status: novoStatus },
    );

    await EstoqueService.registrarMovimento(user, {
      tipo: "entrada",
      produto_id: ordem.produto_id,
      armazem_id: armazemId,
      quantidade,
      origem_tipo: "ordem_producao",
      origem_id: ordem.id,
      observacao: `Produção finalizada — ordem #${ordem.id}` +
        (ordem.pedido_id ? ` (pedido #${ordem.pedido_id})` : ""),
    });

    return { ...apontamento, ordem: ordemAtualizada };
  },

  // --------------------------------------------------------------------------
  // Planejamento de produção
  // --------------------------------------------------------------------------
  /**
   * Planejamento: o que NÃO tem no estoque para poder comprar.
   *
   *   necessidade (ordens em aberto × ficha técnica) − estoque
   *   disponível − compras em andamento = lista de compra.
   *
   * A base de cálculo é `buildPurchaseSuggestion` (estoque/domain.js):
   * necessidade entra como `estoque_minimo` e o consumo do período é
   * zerado — o planejamento olha para a DEMANDA FUTURA das ordens, não
   * para o consumo passado. Sugestão de reposição ≠ planejamento de
   * produção: a sugestão soma `consumo_medio_diario × prazo`; aqui o
   * consumo é 0 de propósito, então `quantidade_sugerida` é só o déficit
   * de demanda (max(0, necessidade − disponível)).
   *
   * LIMITE — compras em andamento: a compra NÃO TEM tabela de itens (o
   * recebimento informa os itens na hora; ver compras/service.js). Não
   * dá para saber quanto de cada insumo já está a caminho, então o
   * planejamento NÃO desconta compras por insumo (`em_transito: 0`) e
   * devolve o resumo das compras em andamento (APPROVED/ORDERED) para o
   * comprador conferir. Criar a tabela de itens de compra é trabalho
   * fora deste passo.
   */
  async planejamento(user) {
    const companyId = user.company_id || null;
    const ordens = await IndustriaRepository.listOrdensAbertas(companyId);
    const saldos = await EstoqueRepository.listSaldos(companyId);
    const produtos = await EstoqueRepository.listProdutos(companyId);
    const compras = await ComprasRepository.list(companyId);

    const disponivel = disponivelPorProduto(saldos);
    const infoPorProduto = new Map(
      (Array.isArray(produtos) ? produtos : []).map((p) => [
        Number(p.id),
        {
          nome: p.name || "",
          preco_custo: Number(p.preco_custo || 0),
        },
      ]),
    );

    // Necessidade por insumo, agregada nas ordens em aberto.
    const fichaPorProduto = new Map();
    const semFicha = [];
    const ordensComInsumos = [];
    for (const ordem of Array.isArray(ordens) ? ordens : []) {
      const restante = quantidadeRestante(ordem);
      if (!(restante > 0)) continue;
      if (!fichaPorProduto.has(Number(ordem.produto_id))) {
        const ficha = await IndustriaRepository.findFichaAtivaPorProduto(
          ordem.produto_id,
          companyId,
        );
        fichaPorProduto.set(Number(ordem.produto_id), ficha || null);
      }
      const ficha = fichaPorProduto.get(Number(ordem.produto_id));
      if (!ficha) {
        semFicha.push({
          ordem_producao_id: ordem.id,
          pedido_id: ordem.pedido_id,
          produto_id: ordem.produto_id,
          quantidade_restante: restante,
        });
        continue;
      }
      const insumosFicha = await IndustriaRepository.insumosForFicha(
        ficha.id,
        companyId,
      );
      ordensComInsumos.push({
        ordem_producao_id: ordem.id,
        insumos: calcularInsumosNecessarios(restante, insumosFicha),
      });
    }
    const necessidade = agregarNecessidadePorInsumo(ordensComInsumos);

    // Compras em andamento (resumo: sem itens por produto, não dá para
    // descontar por insumo — ver o comentário do método).
    const emAndamento = (Array.isArray(compras) ? compras : []).filter((c) =>
      STATUS_COMPRA_EM_ANDAMENTO.includes(
        String(c.status || "").trim().toUpperCase(),
      ),
    );
    const comprasEmAndamento = {
      total: emAndamento.length,
      por_status: STATUS_COMPRA_EM_ANDAMENTO.reduce((acc, status) => {
        acc[status] = emAndamento.filter(
          (c) => String(c.status || "").trim().toUpperCase() === status,
        ).length;
        return acc;
      }, {}),
      valor_total: Math.round(
        emAndamento.reduce((acc, c) => acc + Number(c.valor_total || 0), 0) * 100,
      ) / 100,
    };

    const itensSugestao = necessidade.map((item) => {
      const info = infoPorProduto.get(Number(item.insumo_produto_id)) || {};
      return {
        id: item.insumo_produto_id,
        name: info.nome || "",
        disponivel: disponivel.get(Number(item.insumo_produto_id)) || 0,
        estoque_minimo: item.necessidade,
        consumo_periodo: 0,
        preco_custo: info.preco_custo || 0,
      };
    });
    const sugestoes = buildPurchaseSuggestion(itensSugestao, {
      janela_dias: 30,
    });

    return {
      gerado_em: new Date().toISOString(),
      ordens_em_aberto: ordens.length,
      ordens_consideradas: ordensComInsumos.length,
      itens: sugestoes.map((s) => ({
        insumo_produto_id: s.produto_id,
        nome: s.nome,
        necessidade:
          Number(
            (necessidade.find(
              (n) => Number(n.insumo_produto_id) === Number(s.produto_id),
            ) || {}).necessidade,
          ) || 0,
        disponivel: s.disponivel,
        em_transito: 0,
        quantidade_a_comprar: s.quantidade_sugerida,
        custo_unitario: s.custo_unitario,
        custo_estimado: s.custo_estimado,
        prioridade: s.prioridade,
      })),
      sem_ficha_tecnica: semFicha,
      compras_em_andamento: comprasEmAndamento,
      em_transito_descontado: false,
      limitacao:
        "A compra não tem tabela de itens: as compras em andamento não " +
        "podem ser descontadas por insumo (em_transito = 0). Confira o " +
        "resumo de compras_em_andamento antes de comprar.",
    };
  },

  // --------------------------------------------------------------------------
  // Gancho do pedido de venda (chamado por pedidos/service.js)
  // --------------------------------------------------------------------------
  /**
   * Gera uma ordem de produção por item com produto do pedido.
   *
   * - Venda de balcão (PDV, source `pdv`) consome estoque, não produz:
   *   não gera ordem.
   * - Itens sem product_id (avulsos) não geram ordem.
   * - Falha em um item (ex.: produto sem cadastro) não impede os
   *   outros: o erro é logado e a ordem daquele item fica sem criar.
   *   Quem chama (createOrder) também nunca falha por causa daqui.
   */
  async gerarOrdensParaPedido(user, task, items) {
    const companyId = user.company_id || null;
    if (String(task.source || "").toLowerCase() === "pdv") return [];
    const criadas = [];
    for (const item of Array.isArray(items) ? items : []) {
      const produtoId = Number(item.product_id || item.produto_id || 0) || null;
      const quantidade = Math.max(
        parseInt(item.quantity || item.quantidade || "1", 10),
        1,
      );
      if (!produtoId) continue;
      try {
        const ordem = await IndustriaRepository.createOrdem({
          company_id: companyId,
          pedido_id: task.id,
          produto_id: produtoId,
          quantidade,
          status: "ABERTA",
          observacoes: `Ordem gerada do pedido #${task.id}`,
        });
        criadas.push(ordem);
      } catch (err) {
        console.error(
          `[Industria] Falha ao gerar ordem de produção do produto ${produtoId} do pedido #${task.id}:`,
          err.message,
        );
      }
    }
    return criadas;
  },
};

module.exports = {
  ...IndustriaService,
  gerarOrdensParaPedido: IndustriaService.gerarOrdensParaPedido,
  STATUS_ORDEM_PRODUCAO,
  STATUS_ORDEM_ABERTA,
};
