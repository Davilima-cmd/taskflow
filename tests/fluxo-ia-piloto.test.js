/**
 * Testes de fluxo — piloto de IA (passo 8).
 *
 * Cobre `server/modules/ia/piloto.js` e `server/modules/ia/groq.js` sem
 * banco e sem chamada real à Groq (fetch mockado por injeção).
 *
 * Regras cobertas:
 * - sem GROQ_API_KEY, o piloto roda em modo degradado: devolve o alerta
 *   determinístico completo e avisa que a IA está desativada;
 * - com chave (mockada), o piloto chama a Groq com os dados
 *   determinísticos e devolve a narrativa;
 * - com a Groq fora do ar, o piloto degrada sem quebrar (alerta intacto);
 * - o piloto só alerta e sugere: `acoes_automaticas` é vazio;
 * - o cliente Groq: sem chave recusa antes de chamar a rede; HTTP 401
 *   vira erro 401; resposta sem texto vira erro.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const { beforeEach, afterEach } = require("node:test");
const piloto = require("../server/modules/ia/piloto");
const groq = require("../server/modules/ia/groq");
const IaService = require("../server/modules/ia/service");
const IaRepository = require("../server/modules/ia/repository");
const { patchAll } = require("./fluxo-fakes");

const OPERADOR = { id: 7, company_id: 1 };

let restores;

const ESTOQUE_ABAIXO_MINIMO = [
  {
    id: 11,
    name: "Chocolate",
    disponivel: 0,
    estoque_minimo: 10,
    consumo_periodo: 30,
    preco_custo: 8,
  },
  {
    id: 12,
    name: "Leite condensado",
    disponivel: 4,
    estoque_minimo: 10,
    consumo_periodo: 15,
    preco_custo: 6,
  },
];

const CONSUMO_PARA_COMPRA = {
  janela_dias: 30,
  itens: ESTOQUE_ABAIXO_MINIMO,
};

beforeEach(() => {
  restores = [
    patchAll(IaRepository, {
      estoqueAbaixoMinimo: async () =>
        ESTOQUE_ABAIXO_MINIMO.map((item) => ({ ...item })),
      consumoParaCompra: async () => ({
        janela_dias: 30,
        itens: ESTOQUE_ABAIXO_MINIMO.map((item) => ({ ...item })),
      }),
    }),
  ];
});

afterEach(() => {
  while (restores.length) restores.pop()();
});

test("sem GROQ_API_KEY o piloto degrada: alerta determinístico + aviso", async () => {
  const alerta = await piloto.alertaCompra(OPERADOR, { env: {} });

  assert.equal(alerta.piloto, "alerta_compra_diario");
  assert.equal(alerta.ia_ativa, false);
  assert.equal(alerta.narrativa_ia, null);
  assert.match(alerta.motivo_ia_desativada, /GROQ_API_KEY não configurada/);
  assert.equal(alerta.modelo, "openai/gpt-oss-20b");

  // O alerta determinístico continua completo sem a IA.
  assert.equal(alerta.produtos_acabando.total, 2);
  assert.equal(alerta.produtos_acabando.sem_saldo, 1);
  assert.equal(alerta.sugestao_compra.total_itens, 2);
  const chocolate = alerta.sugestao_compra.itens.find(
    (item) => item.nome === "Chocolate",
  );
  // necessidade = max(0, 10 - 0) + (30/30) * 15 = 25
  assert.equal(chocolate.quantidade_sugerida, 25);
  assert.equal(chocolate.custo_estimado, 200);

  // O piloto só alerta e sugere: nenhuma ação automática.
  assert.deepEqual(alerta.acoes_automaticas, []);
  assert.deepEqual(alerta.acoes_permitidas, ["alertar", "sugerir"]);
});

test("com chave mockada o piloto devolve a narrativa da Groq", async () => {
  const chamadas = [];
  const groqMock = {
    groqConfig: (env) => ({
      apiKey: env.GROQ_API_KEY,
      model: env.GROQ_MODEL || "openai/gpt-oss-20b",
      apiUrl: "https://api.groq.com/openai/v1/chat/completions",
    }),
    isConfigured: (env) => Boolean(env.GROQ_API_KEY),
    chatCompletion: async ({ system, user }) => {
      chamadas.push({ system, user });
      // O prompt tem que carregar os dados determinísticos (o modelo não
      // inventa números: recebe o alerta pronto).
      assert.match(user, /Chocolate/);
      assert.match(user, /25/);
      return {
        texto: "Alerta: Chocolate zerado — comprar 25 un. Leite condensado com 4 un. — comprar 12 un.",
        modelo: "openai/gpt-oss-20b",
      };
    },
  };

  const alerta = await piloto.alertaCompra(OPERADOR, {
    env: { GROQ_API_KEY: "gsk_teste" },
    groqClient: groqMock,
  });

  assert.equal(alerta.ia_ativa, true);
  assert.equal(alerta.modelo, "openai/gpt-oss-20b");
  assert.equal(alerta.motivo_ia_desativada, null);
  assert.match(alerta.narrativa_ia, /Chocolate zerado/);
  assert.equal(chamadas.length, 1);
  assert.match(chamadas[0].system, /não invente/i);
  // O alerta determinístico continua presente junto com a narrativa.
  assert.equal(alerta.sugestao_compra.total_itens, 2);
});

test("com a Groq fora do ar o piloto degrada sem quebrar", async () => {
  const groqMock = {
    groqConfig: () => ({
      apiKey: "gsk_teste",
      model: "openai/gpt-oss-20b",
      apiUrl: "https://api.groq.com/openai/v1/chat/completions",
    }),
    isConfigured: () => true,
    chatCompletion: async () => {
      throw Object.assign(new Error("Groq respondeu HTTP 503."), {
        statusCode: 502,
      });
    },
  };

  const alerta = await piloto.alertaCompra(OPERADOR, {
    env: { GROQ_API_KEY: "gsk_teste" },
    groqClient: groqMock,
  });

  assert.equal(alerta.ia_ativa, false);
  assert.equal(alerta.narrativa_ia, null);
  assert.match(alerta.motivo_ia_desativada, /Groq indisponível/);
  assert.equal(alerta.sugestao_compra.total_itens, 2);
});

test("dadosAlertaCompra reaproveita os handlers determinísticos", async () => {
  const dados = await IaService.dadosAlertaCompra(OPERADOR, {});

  assert.equal(dados.periodo.dias, 30);
  assert.equal(dados.produtos_acabando.dados.total, 2);
  assert.equal(dados.sugestao_compra.dados.total_itens, 2);
});

test("groq.chatCompletion sem chave recusa antes de chamar a rede", async () => {
  let chamado = false;
  const fetchNunca = async () => {
    chamado = true;
    return { ok: true, json: async () => ({}) };
  };

  await assert.rejects(
    () =>
      groq.chatCompletion(
        { system: "s", user: "u" },
        { env: {}, fetchImpl: fetchNunca },
      ),
    (err) => err.code === "GROQ_SEM_CHAVE" && err.statusCode === 503,
  );
  assert.equal(chamado, false);
});

test("groq.chatCompletion com fetch mockado devolve o texto e o modelo", async () => {
  const fetchMock = async (url, init) => {
    assert.equal(url, "https://api.groq.com/openai/v1/chat/completions");
    const body = JSON.parse(init.body);
    assert.equal(body.model, "openai/gpt-oss-20b");
    assert.equal(body.messages[0].role, "system");
    assert.equal(body.messages[1].role, "user");
    assert.equal(init.headers.Authorization, "Bearer gsk_teste");
    return {
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { content: "Resumo do alerta." } }],
      }),
    };
  };

  const resultado = await groq.chatCompletion(
    { system: "Resuma.", user: "Alerta: 2 produtos." },
    { env: { GROQ_API_KEY: "gsk_teste" }, fetchImpl: fetchMock },
  );

  assert.equal(resultado.texto, "Resumo do alerta.");
  assert.equal(resultado.modelo, "openai/gpt-oss-20b");
});

test("groq.chatCompletion com HTTP 401 vira erro 401", async () => {
  const fetchMock = async () => ({
    ok: false,
    status: 401,
    json: async () => ({ error: { message: "Invalid API Key" } }),
  });

  await assert.rejects(
    () =>
      groq.chatCompletion(
        { system: "s", user: "u" },
        { env: { GROQ_API_KEY: "gsk_errada" }, fetchImpl: fetchMock },
      ),
    (err) => err.statusCode === 401 && /Invalid API Key/.test(err.message),
  );
});

test("groq.chatCompletion sem texto na resposta vira erro", async () => {
  const fetchMock = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ choices: [{ message: { content: "  " } }] }),
  });

  await assert.rejects(
    () =>
      groq.chatCompletion(
        { system: "s", user: "u" },
        { env: { GROQ_API_KEY: "gsk_teste" }, fetchImpl: fetchMock },
      ),
    (err) => err.code === "GROQ_SEM_TEXTO",
  );
});
