const db = require("../../db");
const DocumentosSaidaRepository = require("./repository");
const PedidosRepository = require("../pedidos/repository");
const EstoqueService = require("../estoque/service");
const FinanceiroService = require("../financeiro/service");

/**
 * Checagem de ordem de produção (regra da ideia original: "o doc. saída
 * só vende produto finalizado na ordem de produção").
 *
 * COMO FUNCIONA HOJE — o módulo Indústria NÃO EXISTE e o produto NÃO TEM
 * tipo (produzido/matéria-prima): não dá para saber pelo cadastro o que
 * "deveria ser produzido". Esta função consulta as ordens de produção e
 * devolve a quantidade finalizada DISPONÍVEL do produto (finalizado −
 * já saído em outros documentos). Hoje não há tabela de ordem de
 * produção, então o resultado é sempre 0 — e a saída é BLOQUEADA, a
 * menos que o chamador passe o flag explícito `sem_ordem_producao`.
 *
 * FLAG `sem_ordem_producao` — permite emitir a saída enquanto a Indústria
 * não existe. É explícito por item de decisão (fica gravado no documento)
 * e não quebra o fluxo atual: o doc. saída é um endpoint novo e o fluxo
 * do kanban/PDV não o chama. Quando a Indústria existir, o flag continua
 * válido para os casos em que a saída realmente não depende de produção
 * (ex.: revenda), e esta função passa a consultar as tabelas reais
 * (ordens_producao + apontamentos_producao, conforme o passo 3 do
 * plano) em vez de devolver 0.
 *
 * NÃO inventar o módulo Indústria neste lote.
 *
 * @returns {Promise<number>} quantidade finalizada disponível do produto
 */
async function verificarOrdemProducao(companyId, produtoId) {
  const { rows } = await db.query(
    `SELECT COUNT(*) AS n FROM INFORMATION_SCHEMA.TABLES
      WHERE TABLE_SCHEMA = 'dbo' AND TABLE_NAME = 'ordens_producao'`,
  );
  if (!rows[0] || Number(rows[0].n) === 0) {
    // Sem Indústria, não há produção finalizada para consultar.
    return 0;
  }

  // A Indústria existe: quantidade finalizada (apontamentos) do produto.
  // Se o schema real divergir deste, a consulta falha e cai no catch
  // abaixo (fail-closed: 0 finalizado, saída bloqueada sem o flag).
  try {
    const { rows: ap } = await db.query(
      `SELECT COALESCE(SUM(a.quantidade_finalizada), 0) AS finalizado
         FROM apontamentos_producao a
        INNER JOIN ordens_producao o ON o.id = a.ordem_producao_id
        WHERE o.company_id = $1 AND o.produto_id = $2`,
      [companyId, produtoId],
    );
    return Number((ap[0] && ap[0].finalizado) || 0);
  } catch (err) {
    console.error(
      "[DocumentosSaida] Falha ao consultar produção finalizada:",
      err.message,
    );
    return 0;
  }
}

/**
 * Converte a reserva do pedido em saída no estoque.
 *
 * Conversão reserva → saída (ordem OBRIGATÓRIA, por causa da trava do
 * domínio `estoque/domain.js`: reservado nunca pode ser maior que o
 * físico):
 *   1. `cancelamento` (origem_tipo 'pedido', origem_id = pedido): libera
 *      a reserva — o livro de movimentos (reservasPorPedido) passa a
 *      indicar 0 reservado para o item;
 *   2. `saida` (origem_tipo 'documento_saida', origem_id = documento):
 *      baixa o físico.
 * Fazer a saída antes do cancelamento seria bloqueado pelo domínio
 * quando a reserva cobre todo o físico (reservado > físico após a
 * baixa). Itens sem product_id (avulsos) não passam pelo estoque.
 */
async function converterReservaEmSaida(user, documento, pedidoId, companyId, itens) {
  const convertidos = [];
  for (const item of itens) {
    if (!item.product_id) continue;
    const quantidade = Number(item.quantidade || 0);
    if (!(quantidade > 0)) continue;

    await EstoqueService.registrarMovimento(user, {
      tipo: "cancelamento",
      produto_id: item.product_id,
      armazem_id: item.armazem_id,
      quantidade,
      origem_tipo: "pedido",
      origem_id: pedidoId,
      observacao: `Conversão de reserva em saída — doc. saída #${documento.id} (pedido #${pedidoId})`,
    });

    await EstoqueService.registrarMovimento(user, {
      tipo: "saida",
      produto_id: item.product_id,
      armazem_id: item.armazem_id,
      quantidade,
      origem_tipo: "documento_saida",
      origem_id: documento.id,
      documento_id: documento.id,
      observacao: `Saída pedido #${pedidoId} — doc. saída #${documento.id}`,
    });

    convertidos.push({
      product_id: item.product_id,
      armazem_id: item.armazem_id,
      quantidade,
    });
  }
  return convertidos;
}

function normalizeItensSaida(itensPayload, itensPedido) {
  const porProduto = new Map();
  for (const item of Array.isArray(itensPedido) ? itensPedido : []) {
    const produtoId = Number(item.product_id || 0) || null;
    porProduto.set(produtoId, {
      product_id: produtoId,
      product_name: String(item.product_name || item.name || "").trim(),
      quantidade: Math.max(parseInt(item.quantity || "1", 10), 1),
      preco_unitario: parseFloat(item.price || 0) || 0,
    });
  }

  // Sem itens no payload: a saída cobre o pedido inteiro.
  if (!Array.isArray(itensPayload) || !itensPayload.length) {
    return [...porProduto.values()];
  }

  return itensPayload.map((it) => {
    const produtoId = Number(it.product_id || it.produto_id || 0) || null;
    const doPedido = porProduto.get(produtoId);
    if (!doPedido) {
      throw Object.assign(
        new Error(
          `Item com produto ${produtoId || "(sem produto)"} não pertence ao pedido.`,
        ),
        { statusCode: 400 },
      );
    }
    const quantidade = Math.max(parseInt(it.quantidade || it.quantity || "1", 10), 1);
    return {
      product_id: produtoId,
      product_name: doPedido.product_name,
      quantidade,
      preco_unitario:
        it.preco_unitario !== undefined && it.preco_unitario !== ""
          ? parseFloat(it.preco_unitario) || 0
          : doPedido.preco_unitario,
      armazem_id: it.armazem_id || null,
    };
  });
}

const DocumentosSaidaService = {
  async list(user, filters = {}) {
    return DocumentosSaidaRepository.list(user.company_id || null, filters);
  },

  async get(user, id) {
    const companyId = user.company_id || null;
    const documento = await DocumentosSaidaRepository.findById(id, companyId);
    if (!documento) {
      throw Object.assign(new Error("Documento de saída não encontrado."), {
        statusCode: 404,
      });
    }
    const itens = await DocumentosSaidaRepository.itensForDocumento(id, companyId);
    return { ...documento, itens };
  },

  /**
   * Emite o documento de saída de um pedido.
   *
   * Ordem dos passos (todas as pré-condições são validadas ANTES da
   * primeira escrita, para não deixar documento sem baixa):
   *   1. pedido existe e tem itens; saída não passa a quantidade pedida
   *      (considerando o que já saiu em outras saídas do mesmo pedido);
   *   2. checagem de ordem de produção por item (bloqueia sem quantidade
   *      finalizada suficiente, salvo flag `sem_ordem_producao`);
   *   3. reserva suficiente no pedido (bloqueia pedido "aguardando
   *      estoque" ou com reserva parcial menor que a saída pedida);
   *   4. grava o documento + itens;
   *   5. converte reserva em saída no estoque (cancelamento + saída);
   *   6. cria o título a receber (syncReceivableFromOrder) — o financeiro
   *      nasce do doc. saída, não do pedido.
   *
   * LIMITE CONHECIDO — não é uma transação única: cada passo roda na sua
   * própria transação (registrarMovimento e syncReceivableFromOrder não
   * compartilham transação com este repositório; não há encadeamento de
   * transação entre módulos — a mesma limitação já registrada pela frente
   * de reserva). Uma falha de infraestrutura no meio pode deixar o
   * documento gravado sem a baixa correspondente; a validação prévia
   * cobre todas as falhas de regra de negócio.
   *
   * O título é por pedido (valor total do pedido), criado na PRIMEIRA
   * saída: saídas parciais não fracionam o título — o sync atualiza o
   * título existente em vez de criar outro.
   */
  async create(user, payload = {}) {
    const companyId = user.company_id || null;
    const pedidoId = Number(payload.pedido_id || payload.order_id || 0);
    if (!pedidoId) {
      throw Object.assign(new Error("pedido_id é obrigatório."), {
        statusCode: 400,
      });
    }

    const pedido = await PedidosRepository.findTask(pedidoId, companyId);
    if (!pedido) {
      throw Object.assign(new Error("Pedido não encontrado."), {
        statusCode: 404,
      });
    }

    const itensPedido = await PedidosRepository.itemsForTask(pedidoId, companyId);
    if (!itensPedido.length) {
      throw Object.assign(
        new Error("O pedido não tem itens para dar saída."),
        { statusCode: 400 },
      );
    }

    const semOrdemProducao =
      payload.sem_ordem_producao === true ||
      payload.ignorar_checa_producao === true;
    const itens = normalizeItensSaida(payload.itens, itensPedido);

    // 1. Saída não passa a quantidade pedida (descontando o já saído).
    const jaSaiu = await DocumentosSaidaRepository.quantidadeJaSaiuPorProduto(
      pedidoId,
      companyId,
    );
    const jaSaiuPorProduto = new Map(
      jaSaiu.map((row) => [Number(row.product_id), Number(row.quantidade || 0)]),
    );
    const pedidoPorProduto = new Map();
    for (const item of itensPedido) {
      const produtoId = Number(item.product_id || 0) || null;
      pedidoPorProduto.set(
        produtoId,
        (pedidoPorProduto.get(produtoId) || 0) +
          Math.max(parseInt(item.quantity || "1", 10), 1),
      );
    }
    for (const item of itens) {
      const pedidoQtd = pedidoPorProduto.get(item.product_id) || 0;
      const saido = jaSaiuPorProduto.get(item.product_id) || 0;
      if (item.quantidade + saido > pedidoQtd) {
        throw Object.assign(
          new Error(
            `Saída de ${item.quantidade} do produto ${item.product_id || "(avulso)"} passa a quantidade pedida (${pedidoQtd}, já saíram ${saido}).`,
          ),
          { statusCode: 400 },
        );
      }
    }

    // 2. Checagem de ordem de produção (por item com produto).
    for (const item of itens) {
      if (!item.product_id) continue;
      const finalizado = await verificarOrdemProducao(companyId, item.product_id);
      const saido = jaSaiuPorProduto.get(item.product_id) || 0;
      const disponivelProducao = Math.max(finalizado - saido, 0);
      if (!semOrdemProducao && disponivelProducao < item.quantidade) {
        throw Object.assign(
          new Error(
            `Produto ${item.product_id} sem quantidade finalizada suficiente na ordem de produção ` +
              `(finalizado disponível: ${disponivelProducao}, saída pedida: ${item.quantidade}). ` +
              `Emita com sem_ordem_producao=true enquanto o módulo Indústria não existe, ou aguarde a produção.`,
          ),
          { statusCode: 400 },
        );
      }
    }

    // 3. Reserva suficiente no pedido (por produto; depósito = o da
    // reserva, ou o informado no item).
    const reservas = await PedidosRepository.reservasPorPedido(pedidoId, companyId);
    for (const item of itens) {
      if (!item.product_id) continue;
      const reservasProduto = reservas.filter(
        (r) => Number(r.product_id) === Number(item.product_id),
      );
      const reservadoTotal = reservasProduto.reduce(
        (acc, r) => acc + Number(r.reservado || 0),
        0,
      );
      if (reservadoTotal < item.quantidade) {
        throw Object.assign(
          new Error(
            `Pedido #${pedidoId} sem reserva suficiente para o produto ${item.product_id} ` +
              `(reservado: ${reservadoTotal}, saída pedida: ${item.quantidade}). ` +
              `O pedido está aguardando estoque ou com reserva parcial.`,
          ),
          { statusCode: 400 },
        );
      }
      if (!item.armazem_id) {
        const melhor = reservasProduto.reduce((acc, r) =>
          !acc || Number(r.reservado || 0) > Number(acc.reservado || 0) ? r : acc,
        null);
        item.armazem_id = melhor ? melhor.armazem_id : null;
      }
      const reservadoArmazem = reservasProduto
        .filter((r) => Number(r.armazem_id) === Number(item.armazem_id))
        .reduce((acc, r) => acc + Number(r.reservado || 0), 0);
      if (reservadoArmazem < item.quantidade) {
        throw Object.assign(
          new Error(
            `Reserva do produto ${item.product_id} no depósito ${item.armazem_id} é de ${reservadoArmazem}, menor que a saída pedida (${item.quantidade}).`,
          ),
          { statusCode: 400 },
        );
      }
    }

    // 4. Grava o documento + itens.
    const valorTotal = itens.reduce(
      (acc, it) => acc + Number(it.quantidade) * Number(it.preco_unitario || 0),
      0,
    );
    const documento = await DocumentosSaidaRepository.create({
      company_id: companyId,
      pedido_id: pedidoId,
      ordem_producao_id: payload.ordem_producao_id || null,
      cliente: pedido.cliente || pedido.customer_name || null,
      vendedor: pedido.vendedor || null,
      valor_total: Math.round(valorTotal * 100) / 100,
      status: "EMITIDO",
      sem_ordem_producao: semOrdemProducao,
      observacoes: payload.observacoes || null,
    });
    const itensCriados = await DocumentosSaidaRepository.insertItens(
      documento.id,
      itens,
      companyId,
    );

    // 5. Reserva → saída no estoque.
    const convertidos = await converterReservaEmSaida(
      user,
      documento,
      pedidoId,
      companyId,
      itens,
    );

    // 6. Título a receber — nasce do doc. saída, não do pedido.
    const titulo = await FinanceiroService.syncReceivableFromOrder(pedido, companyId);

    await PedidosRepository.createActivity(
      pedidoId,
      user.id,
      `Documento de saída #${documento.id} emitido` +
        (semOrdemProducao ? " (sem ordem de produção)" : ""),
    );

    return { ...documento, itens: itensCriados, estoque_convertido: convertidos, titulo };
  },
};

module.exports = {
  ...DocumentosSaidaService,
  verificarOrdemProducao,
};
