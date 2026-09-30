/**
 * Approval Configuration
 * Define regras de aprovação por entidade e valor
 */

module.exports = {
  /**
   * Regras de aprovação por tipo de entidade
   * Format: { maxValue, requiredRole }
   * - maxValue: valor máximo que a regra cobre
   * - requiredRole: role mínima necessária para auto-aprovar
   */
  RULES: {
    solicitacao_compra: [
      { maxValue: 5000, requiredRole: 'GERENTE' },
      { maxValue: 20000, requiredRole: 'ADMIN' },
      { maxValue: Infinity, requiredRole: 'DIRETORIA' }
    ],
    liberar_pedido: [
      { maxValue: 10000, requiredRole: 'GERENTE' },
      { maxValue: Infinity, requiredRole: 'ADMIN' }
    ],
    ajuste_estoque: [
      { maxValue: Infinity, requiredRole: 'ADMIN' }
    ],
    devolucao_cliente: [
      { maxValue: 5000, requiredRole: 'GERENTE' },
      { maxValue: Infinity, requiredRole: 'ADMIN' }
    ]
  },

  /**
   * Aprovação por CATEGORIA (não por valor).
   * Ex.: fornecedor de categoria CRÍTICO só pode ser criado/alterado por GERENTE+.
   * Estrutura: { entidade: { CATEGORIA: roleMinima } }
   */
  CATEGORY_APPROVALS: {
    fornecedor: {
      'CRÍTICO': 'GERENTE',
      'CRITICO': 'GERENTE',
    },
  },

  /**
   * Role Hierarchy
   * Número maior = privilégio maior
   */
  ROLE_HIERARCHY: {
    'VENDEDOR': 1,
    'GERENTE': 2,
    'SUPERVISOR': 2.5,
    'ADMIN': 3,
    'DIRETORIA': 4
  },

  /**
   * Default approval timeout (days)
   * Após esse período, solicitação expira se não aprovada
   */
  APPROVAL_TIMEOUT_DAYS: 7
};
