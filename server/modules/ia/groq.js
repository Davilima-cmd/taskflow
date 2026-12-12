/**
 * Cliente Groq (piloto de IA — passo 8).
 *
 * A Groq é o modelo gratuito e online do piloto: plano gratuito sem
 * cartão, API compatível com a OpenAI (`/openai/v1/chat/completions`).
 * Nenhuma biblioteca nova: usa o `fetch` global do Node 20.
 *
 * Modelo padrão (dezembro/2026): `openai/gpt-oss-20b` — um dos dois
 * modelos de texto em produção no plano gratuito da Groq. Os antigos
 * `llama-3.3-70b-versatile` e `llama-3.1-8b-instant` foram desligados
 * pela Groq em 16/08/2026 (o substituto recomendado para o 70B é
 * `openai/gpt-oss-120b`). A Groq já desligou 10 modelos em 2026, por
 * isso o modelo NÃO fica fixo no código: é configurável por `GROQ_MODEL`
 * e, se a Groq desligar o padrão, basta trocar a variável de ambiente.
 *
 * Configuração (tudo por variável de ambiente no servidor, NUNCA no
 * repositório):
 *   GROQ_API_KEY — chave criada em console.groq.com (obrigatória; sem
 *                    ela o piloto roda em modo degradado, ver piloto.js).
 *   GROQ_MODEL   — modelo a usar (padrão: `openai/gpt-oss-20b`).
 *   GROQ_API_URL — override do endpoint (padrão: o da Groq).
 *
 * Limites do plano gratuito (dez/2026, `gpt-oss-20b`): 30 req/min,
 * 1.000 req/dia — folga para um alerta diário.
 */

const GROQ_API_URL_DEFAULT = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODEL_DEFAULT = "openai/gpt-oss-20b";
const GROQ_TIMEOUT_MS = 15000;

function groqConfig(env = process.env) {
  const source = env || {};
  return {
    apiKey: String(source.GROQ_API_KEY || "").trim(),
    model: String(source.GROQ_MODEL || "").trim() || GROQ_MODEL_DEFAULT,
    apiUrl: String(source.GROQ_API_URL || "").trim() || GROQ_API_URL_DEFAULT,
  };
}

function isConfigured(env = process.env) {
  return Boolean(groqConfig(env).apiKey);
}

/**
 * Chama o chat da Groq (formato OpenAI). `deps.fetchImpl` existe só para
 * os testes mockarem a rede — em produção é o `fetch` global.
 * Erros de rede/HTTP viram exceções com `statusCode` (o piloto as trata
 * como modo degradado, nunca como falha do endpoint).
 */
async function chatCompletion(
  { system, user, model, maxTokens = 600, temperature = 0.2 } = {},
  deps = {},
) {
  const env = deps.env || process.env;
  const { apiKey, model: defaultModel, apiUrl } = groqConfig(env);
  if (!apiKey) {
    throw Object.assign(new Error("GROQ_API_KEY não configurada."), {
      statusCode: 503,
      code: "GROQ_SEM_CHAVE",
    });
  }
  const fetchImpl = deps.fetchImpl || globalThis.fetch;
  if (typeof fetchImpl !== "function") {
    throw Object.assign(new Error("fetch indisponível neste runtime."), {
      statusCode: 500,
    });
  }
  const chosenModel = String(model || "").trim() || defaultModel;

  let response;
  try {
    response = await fetchImpl(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: chosenModel,
        messages: [
          ...(system ? [{ role: "system", content: system }] : []),
          { role: "user", content: user },
        ],
        max_tokens: maxTokens,
        temperature,
      }),
      signal: AbortSignal.timeout(GROQ_TIMEOUT_MS),
    });
  } catch (err) {
    throw Object.assign(
      new Error(`Falha ao chamar a Groq: ${err.message}`),
      { statusCode: 502, code: "GROQ_INDISPONIVEL" },
    );
  }

  if (!response.ok) {
    let detail = "";
    try {
      const body = await response.json();
      detail = (body && body.error && body.error.message) || "";
    } catch (err) {
      // Corpo não-JSON: segue só com o status.
    }
    const error = new Error(
      `Groq respondeu HTTP ${response.status}${detail ? `: ${detail}` : ""}.`,
    );
    error.statusCode =
      response.status === 401 || response.status === 403 ? 401 : 502;
    error.code = "GROQ_HTTP";
    throw error;
  }

  const data = await response.json();
  const text = String(
    (data && data.choices && data.choices[0] && data.choices[0].message
      ? data.choices[0].message.content
      : "") || "",
  ).trim();
  if (!text) {
    throw Object.assign(new Error("Groq respondeu sem texto."), {
      statusCode: 502,
      code: "GROQ_SEM_TEXTO",
    });
  }
  return { texto: text, modelo: chosenModel };
}

module.exports = {
  groqConfig,
  isConfigured,
  chatCompletion,
  GROQ_MODEL_DEFAULT,
  GROQ_API_URL_DEFAULT,
  GROQ_TIMEOUT_MS,
};
