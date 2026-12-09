const db = require("../../db");
const { requireCompanyId } = require("../../utils/tenant");
const {
  computeAvailable,
  applyMovement,
  domainError,
  TIPOS_VALIDOS,
} = require("./domain");

/**
 * Repositório de estoque.
 *
 * - Toda consulta exige `company_id` (fail-closed, isolamento multi-tenant).
 * - `available_quantity` é SEMPRE derivado de `quantity - reserved_quantity`
 *   (regra central em `domain.computeAvailable`); a coluna em `saldos_estoque`
 *   é apenas cache denormalizado mantido pela mesma função.
 * - Movimento de estoque e saldo são gravados NA MESMA TRANSAÇÃO: não existe
 *   movimento sem reflexo no saldo, nem saldo alterado sem rastro.
 */

const PRODUTO_SELECT = `SELECT p.*,
    COALESCE(s.quantity, 0) AS quantity,
    COALESCE(s.reserved_quantity, 0) AS reserved_quantity,
    (COALESCE(s.quantity, 0) - COALESCE(s.reserved_quantity, 0)) AS available_quantity,
    COALESCE(p.estoque_minimo, 0) AS min_stock
  FROM products p
  LEFT JOIN saldos_estoque s ON s.product_id = p.id AND s.deleted_at IS NULL`;

const EstoqueRepository = {
  async listProdutos(companyId, filters = {}) {
    const scope = requireCompanyId(companyId, "listar produtos de estoque");
    const params = [scope];
    let sqlText = `${PRODUTO_SELECT} WHERE p.deleted_at IS NULL AND p.company_id = $1`;

    if (filters.search) {
      const term = `%${String(filters.search).trim()}%`;
      params.push(term, term, term);
      sqlText += ` AND (p.name LIKE $${params.length - 2} OR p.description LIKE $${params.length - 1} OR p.category LIKE $${params.length})`;
    }

    if (filters.tipo) {
      params.push(String(filters.tipo).trim().toLowerCase());
      sqlText += ` AND p.tipo = $${params.length}`;
    }

    sqlText += " ORDER BY p.name ASC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async findProdutoById(id, companyId) {
    const scope = requireCompanyId(companyId, "consultar produto de estoque");
    const { rows } = await db.query(
      `${PRODUTO_SELECT} WHERE p.id = $1 AND p.deleted_at IS NULL AND p.company_id = $2`,
      [id, scope],
    );
    return rows[0] || null;
  },

  async createProduto(data) {
    const companyId = requireCompanyId(data.company_id, "criar produto");
    const { rows } = await db.query(
      `INSERT INTO products (name, description, price, category, image_url, company_id, sku, unidade, preco_custo, preco_venda, estoque_minimo, status, observacoes, tipo)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING *`,
      [
        String(data.name || data.nome || "").trim(),
        data.description || data.observacoes || "",
        Number(data.price || data.preco_venda || 0),
        data.category || "Geral",
        data.image_url || null,
        companyId,
        data.sku || data.codigo || null,
        data.unidade || "UN",
        Number(data.preco_custo || 0),
        Number(data.preco_venda || 0),
        Number(data.estoque_minimo || 0),
        data.status || "ativo",
        data.observacoes ?? null,
        String(data.tipo || "produzido").trim().toLowerCase() || "produzido",
      ],
    );
    return rows[0];
  },

  async updateProduto(id, companyId, data) {
    const scope = requireCompanyId(companyId, "atualizar produto");
    const fields = [
      "name",
      "description",
      "price",
      "category",
      "image_url",
      "sku",
      "unidade",
      "preco_custo",
      "preco_venda",
      "estoque_minimo",
      "status",
      "observacoes",
      "tipo",
    ];
    const sets = [];
    const params = [];

    fields.forEach((field) => {
      if (data[field] !== undefined) {
        params.push(data[field]);
        sets.push(`${field} = $${params.length}`);
      }
    });

    if (!sets.length) return this.findProdutoById(id, scope);
    params.push(id, scope);
    await db.query(
      `UPDATE products SET ${sets.join(", ")}, updated_at = GETDATE()
        WHERE id = $${params.length - 1} AND company_id = $${params.length}`,
      params,
    );
    return this.findProdutoById(id, scope);
  },

  async softDeleteProduto(id, companyId) {
    const scope = requireCompanyId(companyId, "remover produto");
    const { rowCount } = await db.query(
      "UPDATE products SET deleted_at = GETDATE(), updated_at = GETDATE() WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL",
      [id, scope],
    );
    return rowCount > 0;
  },

  async listArmazens(companyId) {
    const scope = requireCompanyId(companyId, "listar depósitos");
    const { rows } = await db.query(
      "SELECT * FROM armazens WHERE deleted_at IS NULL AND company_id = $1 ORDER BY nome ASC",
      [scope],
    );
    return rows;
  },

  async createArmazem(data) {
    const companyId = requireCompanyId(data.company_id, "criar depósito");
    const { rows } = await db.query(
      "INSERT INTO armazens (company_id, nome, endereco, observacoes, status, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,GETDATE(),GETDATE()) RETURNING *",
      [
        companyId,
        data.nome,
        data.endereco ?? null,
        data.observacoes ?? null,
        data.status || "ativo",
      ],
    );
    return rows[0];
  },

  /** Saldo físico/reservado/disponível por produto (disponível derivado). */
  async listSaldos(companyId, filters = {}) {
    const scope = requireCompanyId(companyId, "listar saldos de estoque");
    const params = [scope];
    let sqlText = `SELECT s.*, p.name AS product_name,
        (COALESCE(s.quantity, 0) - COALESCE(s.reserved_quantity, 0)) AS available_quantity
      FROM saldos_estoque s
      LEFT JOIN products p ON p.id = s.product_id
      WHERE s.deleted_at IS NULL AND s.company_id = $1`;

    if (filters.produto_id) {
      params.push(Number(filters.produto_id));
      sqlText += ` AND s.product_id = $${params.length}`;
    }
    if (filters.armazem_id) {
      params.push(Number(filters.armazem_id));
      sqlText += ` AND s.armazem_id = $${params.length}`;
    }

    sqlText += " ORDER BY s.product_id ASC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async listMovimentos(companyId, filters = {}) {
    const scope = requireCompanyId(companyId, "listar movimentos de estoque");
    const limit = Math.min(Math.max(Number.parseInt(filters.limit, 10) || 100, 1), 500);
    const params = [scope];
    let sqlText = `SELECT TOP (${limit}) m.*, p.name AS product_name, a.nome AS armazem_nome
      FROM movimentos_estoque m
      LEFT JOIN products p ON p.id = m.product_id
      LEFT JOIN armazens a ON a.id = m.armazem_id
      WHERE m.company_id = $1`;

    if (filters.produto_id) {
      params.push(Number(filters.produto_id));
      sqlText += ` AND m.product_id = $${params.length}`;
    }
    if (filters.tipo) {
      params.push(String(filters.tipo).trim().toLowerCase());
      sqlText += ` AND m.tipo = $${params.length}`;
    }

    sqlText += " ORDER BY m.created_at DESC, m.id DESC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },
  /**
   * Verifica se já existe movimento de um tipo/origem (idempotência de
   * integrações: ex. a entrada de uma compra recebida não pode duplicar
   * se o evento `compra_recebida` for emitido mais de uma vez).
   */
  async existeMovimentoOrigem(companyId, origemTipo, origemId, tipo, produtoId = null) {
    const scope = requireCompanyId(companyId, "consultar movimento por origem");
    const params = [
      scope,
      String(origemTipo || "").trim(),
      Number(origemId),
      String(tipo || "").trim().toLowerCase(),
    ];
    let sqlText = `SELECT TOP (1) id FROM movimentos_estoque
      WHERE company_id = $1 AND origem_tipo = $2 AND origem_id = $3 AND tipo = $4`;
    if (produtoId) {
      params.push(Number(produtoId));
      sqlText += ` AND product_id = $${params.length}`;
    }
    const { rows } = await db.query(sqlText, params);
    return rows.length > 0;
  },

  /**
   * Registra movimento de estoque e atualiza o saldo NA MESMA TRANSAÇÃO.
   * Transferência gera dois lançamentos (saída no depósito origem, entrada no
   * destino) mantendo o total da empresa inalterado.
   */
  async createMovimentoEstoque(data) {
    const companyId = requireCompanyId(data.company_id, "registrar movimento de estoque");
    const tipo = String(data.tipo || "").trim().toLowerCase();
    if (!TIPOS_VALIDOS.includes(tipo)) {
      throw domainError(
        `Tipo de movimento inválido: '${data.tipo}'. Tipos aceitos: ${TIPOS_VALIDOS.join(", ")}.`,
      );
    }

    const produtoId = Number(data.produto_id);
    const armazemId = Number(data.armazem_id);
    if (!produtoId || !armazemId) {
      throw domainError("Produto e depósito de origem são obrigatórios.");
    }
    const armazemDestinoId = Number(data.armazem_destino_id || 0) || null;
    if (tipo === "transferencia" && !armazemDestinoId) {
      throw domainError("Transferência exige o depósito de destino.");
    }
    if (tipo === "transferencia" && armazemDestinoId === armazemId) {
      throw domainError("Depósito de destino deve ser diferente do depósito de origem.");
    }

    const quantidade = Number(data.quantidade);
    const baseMovimento = {
      company_id: companyId,
      product_id: produtoId,
      armazem_id: armazemId,
      armazem_destino_id: armazemDestinoId,
      tipo,
      custo_unitario: Number(data.custo_unitario || 0),
      origem_tipo: data.origem_tipo || "manual",
      origem_id: data.origem_id ?? null,
      documento_id: data.documento_id ?? null,
      usuario_id: data.usuario_id ?? null,
      observacao: data.observacao ?? null,
      data: data.data || new Date().toISOString(),
    };

    return db.transaction(async ({ query }) => {
      const produtoRes = await query(
        `SELECT id, name, COALESCE(estoque_minimo, 0) AS estoque_minimo
           FROM products WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL`,
        [produtoId, companyId],
      );
      if (!produtoRes.rows.length) {
        throw domainError("Produto não encontrado nesta empresa.");
      }
      const produto = produtoRes.rows[0];

      const saldoOrigem = await this._loadSaldo(query, companyId, produtoId, armazemId);
      const saldoOrigemAtual = {
        quantity: saldoOrigem ? saldoOrigem.quantity : 0,
        reserved_quantity: saldoOrigem ? saldoOrigem.reserved_quantity : 0,
      };
      const tipoEfeitoOrigem = tipo === "transferencia" ? "saida" : tipo;
      const proximoOrigem = applyMovement({
        tipo: tipoEfeitoOrigem,
        quantidade,
        ...saldoOrigemAtual,
      });

      const movimento = await this._insertMovimento(query, {
        ...baseMovimento,
        quantidade: tipo === "transferencia" ? -Math.abs(quantidade) : quantidade,
        quantidade_anterior: Number(saldoOrigemAtual.quantity),
        quantidade_posterior: proximoOrigem.quantity,
        reservado_anterior: Number(saldoOrigemAtual.reserved_quantity),
        reservado_posterior: proximoOrigem.reserved_quantity,
      });

      await this._saveSaldo(query, {
        companyId,
        produtoId,
        armazemId,
        saldoAtual: saldoOrigem,
        proximo: proximoOrigem,
        minStock: produto.estoque_minimo,
      });

      let saldoDestinoProximo = null;
      if (tipo === "transferencia") {
        const saldoDestino = await this._loadSaldo(
          query,
          companyId,
          produtoId,
          armazemDestinoId,
        );
        const saldoDestinoAtual = {
          quantity: saldoDestino ? saldoDestino.quantity : 0,
          reserved_quantity: saldoDestino ? saldoDestino.reserved_quantity : 0,
        };
        saldoDestinoProximo = applyMovement({
          tipo: "entrada",
          quantidade: Math.abs(quantidade),
          ...saldoDestinoAtual,
        });
        await this._insertMovimento(query, {
          ...baseMovimento,
          armazem_id: armazemDestinoId,
          armazem_destino_id: null,
          quantidade: Math.abs(quantidade),
          quantidade_anterior: Number(saldoDestinoAtual.quantity),
          quantidade_posterior: saldoDestinoProximo.quantity,
          reservado_anterior: Number(saldoDestinoAtual.reserved_quantity),
          reservado_posterior: saldoDestinoProximo.reserved_quantity,
        });
        await this._saveSaldo(query, {
          companyId,
          produtoId,
          armazemId: armazemDestinoId,
          saldoAtual: saldoDestino,
          proximo: saldoDestinoProximo,
          minStock: produto.estoque_minimo,
        });
      }

      return {
        movimento: {
          id: movimento.rows[0]?.id ?? null,
          tipo,
          quantidade,
        },
        saldo: proximoOrigem,
        saldo_destino: saldoDestinoProximo,
        produto: { id: produto.id, name: produto.name },
      };
    });
  },

  /**
   * Produtos com disponível abaixo do estoque mínimo.
   * Fonte única usada por notificações, sugestão de compra e IA.
   */
  async listAbaixoMinimo(companyId) {
    const scope = requireCompanyId(companyId, "consultar estoque mínimo");
    const { rows } = await db.query(
      `SELECT TOP (200) p.id, p.name,
              COALESCE(p.estoque_minimo, 0) AS estoque_minimo,
              (COALESCE(s.quantity, 0) - COALESCE(s.reserved_quantity, 0)) AS disponivel
       FROM products p
       LEFT JOIN saldos_estoque s ON s.product_id = p.id AND s.deleted_at IS NULL
       WHERE p.deleted_at IS NULL
         AND p.company_id = $1
         AND COALESCE(p.estoque_minimo, 0) > 0
         AND (COALESCE(s.quantity, 0) - COALESCE(s.reserved_quantity, 0)) < COALESCE(p.estoque_minimo, 0)
       ORDER BY (COALESCE(s.quantity, 0) - COALESCE(s.reserved_quantity, 0)) ASC`,
      [scope],
    );
    return rows;
  },

  /** Saldo, mínimo, custo e consumo do período — base da sugestão de compra. */
  async listConsumoParaCompra(companyId, dias = 30) {
    const scope = requireCompanyId(companyId, "analisar consumo para compra");
    const janela = Math.min(Math.max(Number.parseInt(dias, 10) || 30, 1), 365);
    const { rows } = await db.query(
      `SELECT p.id, p.name,
              COALESCE(p.estoque_minimo, 0) AS estoque_minimo,
              COALESCE(p.preco_custo, 0) AS preco_custo,
              (COALESCE(s.quantity, 0) - COALESCE(s.reserved_quantity, 0)) AS disponivel,
              COALESCE((
                SELECT SUM(oi.quantity)
                  FROM order_items oi
                  JOIN tasks t ON t.id = oi.task_id
                 WHERE oi.product_id = p.id
                   AND t.deleted_at IS NULL
                   AND t.company_id = p.company_id
                   AND t.created_at >= DATEADD(day, -$2, GETDATE())
              ), 0) AS consumo_periodo
       FROM products p
       LEFT JOIN saldos_estoque s ON s.product_id = p.id AND s.deleted_at IS NULL
       WHERE p.deleted_at IS NULL AND p.company_id = $1
       ORDER BY p.name ASC`,
      [scope, janela],
    );
    return { janela_dias: janela, itens: rows };
  },

  /** Saldo atual de um produto em um depósito (ou null se nunca movimentado).
   * Usa UPDLOCK, ROWLOCK para garantir que a leitura do saldo bloqueie outras
   * tentativas de modificação até o fim da transação.
   */
  async _loadSaldo(scopedQuery, companyId, produtoId, armazemId) {
    const { rows } = await scopedQuery(
      `SELECT TOP (1) * FROM saldos_estoque WITH (UPDLOCK, ROWLOCK)
         WHERE company_id = $1 AND product_id = $2 AND armazem_id = $3 AND deleted_at IS NULL
         ORDER BY id DESC`,
      [companyId, produtoId, armazemId],
    );
    return rows[0] || null;
  },
  async _saveSaldo(scopedQuery, { companyId, produtoId, armazemId, saldoAtual, proximo, minStock = 0 }) {
    if (saldoAtual && saldoAtual.id) {
      await scopedQuery(
        `UPDATE saldos_estoque
            SET quantity = $1, reserved_quantity = $2, available_quantity = $3,
                updated_at = GETDATE()
          WHERE id = $4 AND company_id = $5`,
        [
          proximo.quantity,
          proximo.reserved_quantity,
          proximo.available_quantity,
          saldoAtual.id,
          companyId,
        ],
      );
      return;
    }
    await scopedQuery(
      `INSERT INTO saldos_estoque
        (company_id, product_id, armazem_id, quantity, reserved_quantity, available_quantity, min_stock, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,GETDATE(),GETDATE())`,
      [
        companyId,
        produtoId,
        armazemId,
        proximo.quantity,
        proximo.reserved_quantity,
        proximo.available_quantity,
        minStock,
      ],
    );
  },

  _insertMovimento(scopedQuery, movimento) {
    return scopedQuery(
      `INSERT INTO movimentos_estoque
        (company_id, product_id, armazem_id, armazem_destino_id, tipo, quantidade,
         quantidade_anterior, quantidade_posterior, reservado_anterior, reservado_posterior,
         custo_unitario, origem_tipo, origem_id, documento_id, usuario_id, observacao, data, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,GETDATE())
       RETURNING id, created_at`,
      [
        movimento.company_id,
        movimento.product_id,
        movimento.armazem_id,
        movimento.armazem_destino_id ?? null,
        movimento.tipo,
        movimento.quantidade,
        movimento.quantidade_anterior,
        movimento.quantidade_posterior,
        movimento.reservado_anterior,
        movimento.reservado_posterior,
        movimento.custo_unitario ?? 0,
        movimento.origem_tipo || "manual",
        movimento.origem_id ?? null,
        movimento.documento_id ?? null,
        movimento.usuario_id ?? null,
        movimento.observacao ?? null,
        movimento.data || new Date().toISOString(),
      ],
    );
  },

  // ==========================================================================
  // Balanço de estoque (Passo 4): contagem → conferência → aplicação.
  // ==========================================================================

  /** Cria o balanço (EM_CONTAGEM) com os itens e o snapshot do sistema. */
  async createBalanco(data) {
    const companyId = requireCompanyId(data.company_id, "criar balanço");
    const armazemId = Number(data.armazem_id);
    if (!armazemId) {
      throw domainError("Depósito do balanço é obrigatório.");
    }
    const itens = Array.isArray(data.itens) ? data.itens : [];
    if (!itens.length) {
      throw domainError("O balanço precisa de ao menos um item contado.");
    }

    return db.transaction(async ({ query }) => {
      const { rows } = await query(
        `INSERT INTO balancos (company_id, armazem_id, status, criado_por, observacoes, created_at, updated_at)
         VALUES ($1, $2, 'EM_CONTAGEM', $3, $4, GETDATE(), GETDATE()) RETURNING *`,
        [
          companyId,
          armazemId,
          data.criado_por ?? null,
          data.observacoes ?? null,
        ],
      );
      const balanco = rows[0];

      for (const item of itens) {
        await query(
          `INSERT INTO balancos_itens (balanco_id, company_id, product_id, quantidade_sistema, quantidade_contada, created_at)
           VALUES ($1, $2, $3, $4, $5, GETDATE())`,
          [
            balanco.id,
            companyId,
            Number(item.product_id),
            Number(item.quantidade_sistema || 0),
            Number(item.quantidade_contada || 0),
          ],
        );
      }
      return balanco;
    });
  },

  async listBalancos(companyId, filters = {}) {
    const scope = requireCompanyId(companyId, "listar balanços");
    const params = [scope];
    let sqlText = `SELECT b.*, a.nome AS armazem_nome,
        (SELECT COUNT(*) FROM balancos_itens bi WHERE bi.balanco_id = b.id) AS total_itens,
        (SELECT COUNT(*) FROM balancos_itens bi WHERE bi.balanco_id = b.id AND bi.quantidade_contada <> bi.quantidade_sistema) AS itens_com_diferenca
      FROM balancos b
      LEFT JOIN armazens a ON a.id = b.armazem_id
      WHERE b.deleted_at IS NULL AND b.company_id = $1`;
    if (filters.status) {
      params.push(String(filters.status).trim().toUpperCase());
      sqlText += ` AND b.status = $${params.length}`;
    }
    if (filters.armazem_id) {
      params.push(Number(filters.armazem_id));
      sqlText += ` AND b.armazem_id = $${params.length}`;
    }
    sqlText += " ORDER BY b.created_at DESC, b.id DESC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async findBalancoById(id, companyId) {
    const scope = requireCompanyId(companyId, "consultar balanço");
    const { rows } = await db.query(
      `SELECT b.*, a.nome AS armazem_nome FROM balancos b
        LEFT JOIN armazens a ON a.id = b.armazem_id
        WHERE b.id = $1 AND b.company_id = $2 AND b.deleted_at IS NULL`,
      [id, scope],
    );
    const balanco = rows[0] || null;
    if (!balanco) return null;
    const { rows: itens } = await db.query(
      `SELECT bi.*, p.name AS product_name
         FROM balancos_itens bi
         LEFT JOIN products p ON p.id = bi.product_id
        WHERE bi.balanco_id = $1 AND bi.company_id = $2
        ORDER BY bi.id ASC`,
      [balanco.id, scope],
    );
    return { ...balanco, itens };
  },

  /**
   * Transição de status com guarda: só muda se o status atual estiver
   * na lista esperada. Devolve false quando o balanço não está no
   * estado esperado (o service transforma em 409 com o status atual).
   */
  async transicionarBalanco(id, companyId, deStatus, paraStatus, extra = {}) {
    const scope = requireCompanyId(companyId, "transicionar balanço");
    const params = [paraStatus];
    const sets = ["status = $1", "updated_at = GETDATE()"];
    if (extra.conferido_por !== undefined) {
      params.push(extra.conferido_por);
      sets.push(`conferido_por = $${params.length}`);
    }
    const placeholders = (Array.isArray(deStatus) ? deStatus : [deStatus]).map(
      (status) => {
        params.push(String(status).trim().toUpperCase());
        return `$${params.length}`;
      },
    );
    params.push(Number(id), scope);
    const { rowCount } = await db.query(
      `UPDATE balancos SET ${sets.join(", ")}
        WHERE id = $${params.length - 1} AND company_id = $${params.length}
          AND deleted_at IS NULL AND status IN (${placeholders.join(", ")})`,
      params,
    );
    return rowCount > 0;
  },

  /**
   * Reivindica o balanço para aplicação: trava a linha (UPDLOCK,
   * ROWLOCK) e muda EM_CONFERENCIA (ou APLICANDO, na retomada) para
   * APLICANDO, na mesma transação. Devolve null quando o balanço não
   * está em estado aplicável — o service lê o status atual para o erro.
   */
  async claimBalancoParaAplicacao(id, companyId) {
    const scope = requireCompanyId(companyId, "aplicar balanço");
    return db.transaction(async ({ query }) => {
      const { rows } = await query(
        `SELECT TOP (1) * FROM balancos WITH (UPDLOCK, ROWLOCK)
           WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL`,
        [Number(id), scope],
      );
      const balanco = rows[0] || null;
      if (!balanco) return null;
      if (
        balanco.status !== "EM_CONFERENCIA" &&
        balanco.status !== "APLICANDO"
      ) {
        return null;
      }
      await query(
        `UPDATE balancos SET status = 'APLICANDO', updated_at = GETDATE()
          WHERE id = $1 AND company_id = $2`,
        [Number(id), scope],
      );
      const { rows: itens } = await query(
        `SELECT bi.*, p.name AS product_name
           FROM balancos_itens bi
           LEFT JOIN products p ON p.id = bi.product_id
          WHERE bi.balanco_id = $1 AND bi.company_id = $2
          ORDER BY bi.id ASC`,
        [Number(id), scope],
      );
      return { ...balanco, status: "APLICANDO", itens };
    });
  },

  async marcarBalancoAplicado(id, companyId, aplicadoPor) {
    const scope = requireCompanyId(companyId, "aplicar balanço");
    const { rowCount } = await db.query(
      `UPDATE balancos
          SET status = 'APLICADO', aplicado_em = GETDATE(), aplicado_por = $1,
              updated_at = GETDATE()
        WHERE id = $2 AND company_id = $3 AND deleted_at IS NULL`,
      [aplicadoPor ?? null, Number(id), scope],
    );
    return rowCount > 0;
  },

  /**
   * Corrige a contagem de um item — só enquanto o balanço está em
   * EM_CONTAGEM (a guarda vive no WHERE, via EXISTS).
   */
  async updateBalancoItem(itemId, balancoId, companyId, quantidadeContada) {
    const scope = requireCompanyId(companyId, "editar contagem do balanço");
    const { rowCount } = await db.query(
      `UPDATE balancos_itens SET quantidade_contada = $1
        WHERE id = $2 AND balanco_id = $3 AND company_id = $4
          AND EXISTS (
            SELECT 1 FROM balancos b
             WHERE b.id = $3 AND b.company_id = $4
               AND b.deleted_at IS NULL AND b.status = 'EM_CONTAGEM'
          )`,
      [Number(quantidadeContada), Number(itemId), Number(balancoId), scope],
    );
    return rowCount > 0;
  },

  // ==========================================================================
  // Reprocessamento de estoque (Passo 4): saldos refeitos dos movimentos.
  // ==========================================================================

  /**
   * Recalcula `saldos_estoque` a partir de `movimentos_estoque` (tudo ou
   * um produto/depósito). A trava é dupla: sp_getapplock (entre
   * instâncias, dono = transação) + a trava em memória do service
   * (nesta instância). Só os saldos divergentes são regravados; o
   * retorno traz o antes/depois de cada saldo avaliado.
   */
  async reprocessarEstoque(companyId, { produtoId = null, armazemId = null } = {}) {
    const scope = requireCompanyId(companyId, "reprocessar estoque");
    const {
      recomputeSaldos,
      diffSaldos,
      buildReprocessamentoLockKey,
    } = require("./reprocessamento");
    const lockKey = buildReprocessamentoLockKey(scope, produtoId, armazemId);

    return db.transaction(async ({ query }) => {
      const lockRes = await query(
        `DECLARE @r INT;
         EXEC @r = sp_getapplock @Resource = $1, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 5000;
         SELECT @r AS r`,
        [lockKey],
      );
      const lockResult = Number(lockRes.rows[0] && lockRes.rows[0].r);
      if (lockResult < 0) {
        throw Object.assign(
          new Error(
            "Já existe um reprocessamento de estoque em andamento para este escopo. Tente novamente em instantes.",
          ),
          { statusCode: 409 },
        );
      }

      const params = [scope];
      let sqlMovimentos = `SELECT id, product_id, armazem_id, armazem_destino_id, tipo, quantidade
        FROM movimentos_estoque WHERE company_id = $1`;
      if (produtoId) {
        params.push(Number(produtoId));
        sqlMovimentos += ` AND product_id = $${params.length}`;
      }
      if (armazemId) {
        params.push(Number(armazemId));
        sqlMovimentos += ` AND armazem_id = $${params.length}`;
      }
      sqlMovimentos += " ORDER BY id ASC";
      const { rows: movimentos } = await query(sqlMovimentos, params);

      const { saldos: calculados, ignorados } = recomputeSaldos(movimentos);

      const paramsSaldos = [scope];
      let sqlSaldos = `SELECT product_id, armazem_id, quantity, reserved_quantity, available_quantity
        FROM saldos_estoque WHERE company_id = $1 AND deleted_at IS NULL`;
      if (produtoId) {
        paramsSaldos.push(Number(produtoId));
        sqlSaldos += ` AND product_id = $${paramsSaldos.length}`;
      }
      if (armazemId) {
        paramsSaldos.push(Number(armazemId));
        sqlSaldos += ` AND armazem_id = $${paramsSaldos.length}`;
      }
      const { rows: atuais } = await query(sqlSaldos, paramsSaldos);

      const divergencias = diffSaldos(calculados, atuais);

      let corrigidos = 0;
      for (const divergencia of divergencias) {
        if (!divergencia.divergente) continue;
        const { rows: prodRows } = await query(
          `SELECT COALESCE(estoque_minimo, 0) AS estoque_minimo FROM products
            WHERE id = $1 AND company_id = $2`,
          [divergencia.product_id, scope],
        );
        const minStock = prodRows[0]
          ? Number(prodRows[0].estoque_minimo || 0)
          : 0;
        const saldoAtual = await this._loadSaldo(
          query,
          scope,
          divergencia.product_id,
          divergencia.armazem_id,
        );
        await this._saveSaldo(query, {
          companyId: scope,
          produtoId: divergencia.product_id,
          armazemId: divergencia.armazem_id,
          saldoAtual,
          proximo: divergencia.depois,
          minStock,
        });
        corrigidos += 1;
      }

      return {
        escopo: { produto_id: produtoId, armazem_id: armazemId },
        movimentos_reprocessados: movimentos.length,
        movimentos_ignorados: ignorados,
        saldos_avaliados: divergencias.length,
        saldos_corrigidos: corrigidos,
        divergencias,
      };
    });
  },
};

module.exports = EstoqueRepository;
module.exports.PRODUTO_SELECT = PRODUTO_SELECT;
