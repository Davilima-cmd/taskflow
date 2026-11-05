/**
 * Pricing Engine
 * Motor genérico de cálculo de preços (venda, compra, desconto)
 */
const db = require("../../../db");

class PricingEngine {
  /**
   * Calcula preço final considerando múltiplas regras
   * @param {Object} params
   * @param {number} params.productId - ID do produto
   * @param {number} params.quantity - Quantidade
   * @param {number} params.customerId - ID do cliente (opcional, para tabela de preço)
   * @param {number} params.companyId - ID da empresa
   * @param {string} params.context - 'venda' ou 'compra'
   * @returns {Object} Resultado com preço, descontos, total
   */
  async calculate(params) {
    const {
      productId,
      quantity,
      customerId,
      companyId,
      context = 'venda'
    } = params;

    // 1. Buscar preço base do produto
    const product = await this._getProduct(productId, companyId);
    if (!product) {
      throw new Error(`Produto ${productId} não encontrado`);
    }

    const basePrice = context === 'venda' ? product.preco_venda : product.preco_custo;
    if (basePrice === null || basePrice === undefined) {
      throw new Error(`Preço de ${context} não configurado para produto ${productId}`);
    }

    let discounts = {};
    let rulesApplied = [];

    // 2. Aplicar tabela de preço (se venda e cliente fornecido)
    if (context === 'venda' && customerId) {
      const tableDiscount = await this._getPriceTableDiscount(
        customerId,
        productId,
        companyId
      );
      if (tableDiscount > 0) {
        discounts.tableDiscount = tableDiscount;
        rulesApplied.push('priceTable');
      }
    }

    // 3. Aplicar desconto por quantidade
    const quantityDiscount = this._getQuantityDiscount(quantity);
    if (quantityDiscount > 0) {
      discounts.quantityDiscount = quantityDiscount;
      rulesApplied.push('quantityDiscount');
    }

    // 4. Aplicar desconto por promoção (data)
    if (context === 'venda') {
      const promoDiscount = await this._getPromotionalDiscount(productId, companyId);
      if (promoDiscount > 0) {
        discounts.promotionalDiscount = promoDiscount;
        rulesApplied.push('promotionalDiscount');
      }
    }

    // 5. Calcular desconto combinado (multiplicativo)
    const totalDiscount = this._combineDiscounts(Object.values(discounts));

    // 6. Calcular preço final
    const finalPrice = basePrice * (1 - totalDiscount);
    const total = finalPrice * quantity;

    return {
      basePrice: parseFloat(basePrice.toFixed(2)),
      quantity,
      discounts,
      totalDiscount: parseFloat((totalDiscount * 100).toFixed(2)),
      finalPrice: parseFloat(finalPrice.toFixed(2)),
      total: parseFloat(total.toFixed(2)),
      rulesApplied,
      context,
      calculatedAt: new Date()
    };
  }

  /**
   * Obter desconto da tabela de preço do cliente
   */
  async _getPriceTableDiscount(customerId, productId, companyId) {
    // TODO: Implementar query para tabela de preço do cliente
    // Por enquanto retorna 0 (sem desconto de tabela)
    return 0;
  }

  /**
   * Calcular desconto por quantidade
   * Regras padrão:
   * - 50-99 unidades: 2%
   * - 100-499 unidades: 5%
   * - 500+ unidades: 10%
   */
  _getQuantityDiscount(quantity) {
    if (quantity >= 500) return 0.10;
    if (quantity >= 100) return 0.05;
    if (quantity >= 50) return 0.02;
    return 0;
  }

  /**
   * Obter desconto por promoção (data vigente)
   */
  async _getPromotionalDiscount(productId, companyId) {
    // TODO: Implementar query para promoções ativas
    return 0;
  }

  /**
   * Combinar múltiplos descontos (multiplicativo)
   * Exemplo: -10% + -5% = 1 - (1-0.10)*(1-0.05) = 14.5%
   */
  _combineDiscounts(discountArray) {
    if (!discountArray || discountArray.length === 0) return 0;

    let combined = 1;
    for (const discount of discountArray) {
      combined *= (1 - discount);
    }

    return 1 - combined;
  }

  /**
   * Buscar produto por ID
   */
  async _getProduct(productId, companyId) {
    const result = await db.query(
      `SELECT id, name, preco_venda, preco_custo 
       FROM products 
       WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL`,
      [productId, companyId]
    );

    return result.rows[0] || null;
  }
}

module.exports = new PricingEngine();
