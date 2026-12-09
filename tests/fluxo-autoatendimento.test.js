/**
 * Testes de fluxo — autoatendimento (passo 8).
 *
 * Cobre `server/modules/autoatendimento/service.js` com repositórios e
 * movimento de estoque em memória (`./fluxo-fakes.js`): o pedido público
 * passa pelo fluxo real do pedido, sem banco.
 *
 * Regras cobertas:
 * - pedido público criado via `PedidosService.createOrder`: reserva por
 *   item no estoque e ordem de produção gerada automaticamente;
 * - sem saldo, o pedido nasce com `aguardando_estoque` (decisão Davi);
 * - o título a receber NÃO nasce do pedido (sync não é chamado no
 *   submitOrder — nasce do doc. saída);
 * - comprovante AUTORIZADO emite o doc. saída (reserva → saída) e
 *   registra o recebimento (baixa);
 * - sem quantidade finalizada na produção, a saída sai com o flag
 *   explícito `sem_ordem_producao` (decisão do operador ao autorizar);
 * - sem reserva suficiente, a saída fica pendente e a baixa não acontece;
 * - acompanhamento público do pedido por número + telefone (etapas);
 * - `publicConfig` expõe `instagram_url`/`messenger_url` (vazios por padrão).
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const { beforeEach, afterEach } = require("node:test");
const AutoAtendimentoService = require("../server/modules/autoatendimento/service");
const AutoAtendimentoRepository = require("../server/modules/autoatendimento/repository");
const FinanceiroService = require("../server/modules/financeiro/service");
const DocumentosSaidaService = require("../server/modules/documentos_saida/service");
const {
  createLedger,
  createPedidosFake,
  createIndustriaFake,
  patchAll,
} = require("./fluxo-fakes");

const OPERADOR = { id: 7, company_id: 1 };
const ARMAZEM = 1;
const PRODUTO = 11;

let ledger;
let pedidos;
let industria;
let auto;
let restores;
let syncCalls;
let baixaCalls;
let docSaidaCalls;
let docSaidaBehavior;

/**
 * Repositório do autoatendimento em memória (só o que o service usa).
 * O pedido em si vive no fake de pedidos (`createPedidosFake`).
 */
function createAutoAtendimentoFake(pedidosFake) {
  const company = { id: 1, trade_name: "Red'elicias" };
  const settings = {
    pix_qr: "qr-code",
    payment_instructions: "Pague por PIX.",
    instagram_url: "https://www.instagram.com/redelicias/",
    messenger_url: "https://m.me/redelicias",
  };
  const products = [
    { id: PRODUTO, name: "Bolo", price: 20, company_id: 1 },
    { id: 12, name: "Brigadeiro", price: 5, company_id: 1 },
  ];
  const customers = new Map();
  const receipts = [];
  let nextCustomerId = 1;
  let nextReceiptId = 1;
  // Último doc. saída por pedido (o stub de DocumentosSaidaService.create
  // preenche; espelha a leitura de `documentoSaidaForPedido`).
  const saidas = new Map();

  const onlyDigits = (value) => String(value || "").replace(/\D/g, "");

  const fake = {
    company,
    settings,
    products,
    customers,
    receipts,
    saidas,

    async firstCompany() {
      return { ...company };
    },

    async settings() {
      return { ...settings };
    },

    async publicCatalog() {
      return products.map((p) => ({ ...p }));
    },

    async publicProductsByIds(ids) {
      const wanted = new Set((ids || []).map((id) => Number(id)));
      return products
        .filter((p) => wanted.has(Number(p.id)))
        .map((p) => ({ ...p }));
    },

    async existingCustomer(phone) {
      const digits = onlyDigits(phone);
      if (!digits) return null;
      for (const customer of customers.values()) {
        if (onlyDigits(customer.phone) === digits) return { ...customer };
      }
      return null;
    },

    async createCustomer(data) {
      const customer = { id: nextCustomerId++, ...data };
      customers.set(customer.id, customer);
      return { ...customer };
    },

    async findCustomerById(id) {
      const customer = customers.get(Number(id));
      return customer ? { ...customer } : null;
    },

    async findPublicOrder(orderId, companyId) {
      const task = pedidosFake.tasks.get(Number(orderId));
      if (
        !task ||
        task.source !== "autoatendimento" ||
        Number(task.company_id) !== Number(companyId)
      ) {
        return null;
      }
      return { id: task.id, company_id: task.company_id, source: task.source };
    },

    async findOrder(id) {
      return pedidosFake.findTask(id);
    },

    async itemsForOrder(orderId) {
      return pedidosFake.itemsForTask(orderId);
    },

    async documentoSaidaForPedido(pedidoId) {
      const saida = saidas.get(Number(pedidoId));
      return saida ? { ...saida } : null;
    },

    async receiptsForOrder(orderId) {
      return receipts
        .filter((r) => Number(r.order_id) === Number(orderId))
        .sort((a, b) => b.id - a.id)
        .map((r) => ({ ...r }));
    },

    async createReceipt(data) {
      const receipt = { id: nextReceiptId++, ...data };
      receipts.push(receipt);
      return { ...receipt };
    },

    async updateReceipt(id, data) {
      const receipt = receipts.find((r) => Number(r.id) === Number(id));
      if (!receipt) return { id: Number(id) };
      Object.assign(receipt, data);
      return { ...receipt };
    },
  };

  function install() {
    return patchAll(AutoAtendimentoRepository, {
      firstCompany: fake.firstCompany,
      settings: fake.settings,
      publicCatalog: fake.publicCatalog,
      publicProductsByIds: fake.publicProductsByIds,
      existingCustomer: fake.existingCustomer,
      createCustomer: fake.createCustomer,
      findCustomerById: fake.findCustomerById,
      findPublicOrder: fake.findPublicOrder,
      findOrder: fake.findOrder,
      itemsForOrder: fake.itemsForOrder,
      documentoSaidaForPedido: fake.documentoSaidaForPedido,
      receiptsForOrder: fake.receiptsForOrder,
      createReceipt: fake.createReceipt,
      updateReceipt: fake.updateReceipt,
    });
  }

  return { ...fake, install };
}

beforeEach(() => {
  ledger = createLedger();
  pedidos = createPedidosFake(ledger);
  industria = createIndustriaFake();
  auto = createAutoAtendimentoFake(pedidos);
  syncCalls = [];
  baixaCalls = [];
  docSaidaCalls = [];
  // Comportamento do stub de doc. saída: "ok" (emite de primeira),
  // "producao" (bloqueia por produção na 1ª, emite com flag na 2ª) ou
  // "sem-reserva" (sempre falha por reserva insuficiente).
  docSaidaBehavior = "ok";

  restores = [
    pedidos.install(),
    industria.install(),
    auto.install(),
    patchAll(FinanceiroService, {
      syncReceivableFromOrder: async (pedido, companyId) => {
        syncCalls.push({ pedido, companyId });
        return { id: 900, status: "PENDENTE", amount: pedido.valor_total };
      },
      processaBaixaReceber: async (payload) => {
        baixaCalls.push(payload);
        return {
          recebimento: { id: 700, origem: payload.origem },
          titulo: { status: "PAGO" },
        };
      },
      markPaidForReference: async () => null,
    }),
    patchAll(DocumentosSaidaService, {
      create: async (user, payload) => {
        docSaidaCalls.push({ user, payload });
        if (docSaidaBehavior === "sem-reserva") {
          throw Object.assign(
            new Error(
              `Pedido #${payload.pedido_id} sem reserva suficiente para o produto ${PRODUTO} (reservado: 0, saída pedida: 3). O pedido está aguardando estoque ou com reserva parcial.`,
            ),
            { statusCode: 400 },
          );
        }
        if (
          docSaidaBehavior === "producao" &&
          !payload.sem_ordem_producao &&
          docSaidaCalls.length === 1
        ) {
          throw Object.assign(
            new Error(
              `Produto ${PRODUTO} sem quantidade finalizada suficiente na ordem de produção (finalizado disponível: 0, saída pedida: 3). Aguarde a produção (apontamento na ordem) ou emita com sem_ordem_producao=true para saídas que não dependem de produção (ex.: revenda).`,
            ),
            { statusCode: 400 },
          );
        }
        const doc = {
          id: 500 + docSaidaCalls.length,
          status: "EMITIDO",
          sem_ordem_producao: payload.sem_ordem_producao === true,
          pedido_id: payload.pedido_id,
        };
        auto.saidas.set(Number(payload.pedido_id), {
          ...doc,
          created_at: new Date().toISOString(),
        });
        return doc;
      },
    }),
  ];
});

afterEach(() => {
  while (restores.length) restores.pop()();
});

async function criarPedidoPublico(quantidade = 3) {
  return AutoAtendimentoService.submitOrder({
    items: [{ product_id: PRODUTO, quantity: quantidade }],
    customer_name: "Maria",
    phone: "(11) 99999-0001",
    notes: "",
    payment_method: "PIX",
  });
}

test("submitOrder cria o pedido com reserva e ordem de produção, sem título a receber", async () => {
  ledger.setSaldo(PRODUTO, ARMAZEM, 10, 0);

  const resultado = await criarPedidoPublico(3);

  assert.equal(resultado.ok, true);
  assert.equal(resultado.total, 60);
  assert.equal(resultado.aguardando_estoque, false);

  // Reserva por item no estoque (fluxo normal do pedido).
  assert.equal(ledger.reservadoDe(resultado.order_id, PRODUTO), 3);
  const saldo = ledger.saldoDe(PRODUTO, ARMAZEM);
  assert.equal(saldo.quantity, 10);
  assert.equal(saldo.reserved_quantity, 3);

  // Ordem de produção gerada automaticamente (passo 3).
  const ordens = [...industria.ordens.values()].filter(
    (o) => Number(o.pedido_id) === Number(resultado.order_id),
  );
  assert.equal(ordens.length, 1);
  assert.equal(Number(ordens[0].produto_id), PRODUTO);
  assert.equal(Number(ordens[0].quantidade), 3);

  // O financeiro NÃO nasce do pedido: o título só nasce do doc. saída.
  assert.equal(syncCalls.length, 0);

  const task = pedidos.tasks.get(resultado.order_id);
  assert.equal(task.source, "autoatendimento");
  assert.equal(task.status_pagamento, "Pendente");
});

test("submitOrder sem saldo cria o pedido com aguardando_estoque", async () => {
  ledger.setSaldo(PRODUTO, ARMAZEM, 0, 0);

  const resultado = await criarPedidoPublico(3);

  assert.equal(resultado.ok, true);
  assert.equal(resultado.aguardando_estoque, true);
  assert.equal(ledger.reservadoDe(resultado.order_id, PRODUTO), 0);
  assert.equal(syncCalls.length, 0);
});

test("validateReceipt AUTORIZADO emite o doc. saída e registra o recebimento", async () => {
  ledger.setSaldo(PRODUTO, ARMAZEM, 10, 0);
  const pedido = await criarPedidoPublico(3);
  const receipt = await AutoAtendimentoService.submitReceipt(
    { order_id: pedido.order_id, customer_name: "Maria" },
    "/uploads/comprovante.jpg",
  );

  const validado = await AutoAtendimentoService.validateReceipt(
    OPERADOR,
    receipt.id,
    "AUTORIZADO",
  );

  assert.equal(validado.status, "AUTORIZADO");
  assert.equal(validado.documento_saida.status, "EMITIDO");
  assert.equal(validado.documento_saida.sem_ordem_producao, false);
  assert.equal(validado.saida_sem_producao, false);
  assert.equal(validado.saida_pendente, null);
  assert.equal(docSaidaCalls.length, 1);
  assert.equal(docSaidaCalls[0].payload.pedido_id, pedido.order_id);
  // Baixa registrada sobre o título que nasceu da saída.
  assert.equal(baixaCalls.length, 1);
  assert.equal(baixaCalls[0].pedidoId, pedido.order_id);
  assert.equal(baixaCalls[0].origem, "autoatendimento");
  assert.equal(validado.baixa.titulo.status, "PAGO");
});

test("validateReceipt sem produção finalizada emite a saída com o flag explícito", async () => {
  docSaidaBehavior = "producao";
  ledger.setSaldo(PRODUTO, ARMAZEM, 10, 0);
  const pedido = await criarPedidoPublico(3);
  const receipt = await AutoAtendimentoService.submitReceipt(
    { order_id: pedido.order_id, customer_name: "Maria" },
    "/uploads/comprovante.jpg",
  );

  const validado = await AutoAtendimentoService.validateReceipt(
    OPERADOR,
    receipt.id,
    "AUTORIZADO",
  );

  // Duas tentativas: com a checagem, depois com o flag explícito.
  assert.equal(docSaidaCalls.length, 2);
  assert.equal(docSaidaCalls[0].payload.sem_ordem_producao, undefined);
  assert.equal(docSaidaCalls[1].payload.sem_ordem_producao, true);
  assert.match(
    docSaidaCalls[1].payload.observacoes,
    /validação do comprovante/,
  );
  assert.equal(validado.saida_sem_producao, true);
  assert.equal(baixaCalls.length, 1);
});

test("validateReceipt sem reserva deixa a saída pendente e não dá baixa", async () => {
  docSaidaBehavior = "sem-reserva";
  ledger.setSaldo(PRODUTO, ARMAZEM, 0, 0);
  const pedido = await criarPedidoPublico(3);
  const receipt = await AutoAtendimentoService.submitReceipt(
    { order_id: pedido.order_id, customer_name: "Maria" },
    "/uploads/comprovante.jpg",
  );

  const validado = await AutoAtendimentoService.validateReceipt(
    OPERADOR,
    receipt.id,
    "AUTORIZADO",
  );

  assert.equal(validado.status, "AUTORIZADO");
  assert.equal(validado.documento_saida, null);
  assert.match(validado.saida_pendente.motivo, /sem reserva suficiente/);
  assert.equal(validado.baixa, null);
  assert.equal(baixaCalls.length, 0);
});

test("trackOrder devolve o pedido com a etapa quando o telefone confere", async () => {
  ledger.setSaldo(PRODUTO, ARMAZEM, 10, 0);
  const pedido = await criarPedidoPublico(3);
  const receipt = await AutoAtendimentoService.submitReceipt(
    { order_id: pedido.order_id, customer_name: "Maria" },
    "/uploads/comprovante.jpg",
  );
  await AutoAtendimentoService.validateReceipt(OPERADOR, receipt.id, "AUTORIZADO");

  // Telefone digitado sem formatação tem que casar com o cadastrado.
  const acompanhamento = await AutoAtendimentoService.trackOrder({
    pedido_id: pedido.order_id,
    telefone: "11999990001",
  });

  assert.equal(acompanhamento.pedido_id, pedido.order_id);
  assert.equal(acompanhamento.etapa, "saiu_para_entrega");
  assert.equal(acompanhamento.valor_total, 60);
  assert.equal(acompanhamento.documento_saida.status, "EMITIDO");
  assert.equal(acompanhamento.itens.length, 1);
  assert.equal(acompanhamento.itens[0].product_name, "Bolo");
  assert.equal(acompanhamento.comprovante_status, "AUTORIZADO");
});

test("trackOrder com telefone errado não devolve o pedido", async () => {
  ledger.setSaldo(PRODUTO, ARMAZEM, 10, 0);
  const pedido = await criarPedidoPublico(3);

  await assert.rejects(
    () =>
      AutoAtendimentoService.trackOrder({
        pedido_id: pedido.order_id,
        telefone: "(11) 98888-0002",
      }),
    (err) => err.statusCode === 404,
  );
});

test("trackOrder sem pedido ou sem telefone é 400", async () => {
  await assert.rejects(
    () => AutoAtendimentoService.trackOrder({ pedido_id: "", telefone: "" }),
    (err) => err.statusCode === 400,
  );
});

test("publicConfig expõe Instagram e Messenger; vazios por padrão", async () => {
  const config = await AutoAtendimentoService.publicConfig();

  assert.equal(config.instagram_url, "https://www.instagram.com/redelicias/");
  assert.equal(config.messenger_url, "https://m.me/redelicias");

  delete auto.settings.instagram_url;
  delete auto.settings.messenger_url;
  const semLinks = await AutoAtendimentoService.publicConfig();
  assert.equal(semLinks.instagram_url, null);
  assert.equal(semLinks.messenger_url, null);
});
