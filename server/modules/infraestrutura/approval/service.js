/**
 * Approval Service
 * Motor genérico de aprovação para qualquer entidade
 */

const config = require('./config');

class ApprovalService {
  /**
   * Verifica se uma entidade requer aprovação
   * @param {string} entityType - Tipo da entidade (ex: 'solicitacao_compra')
   * @param {number} value - Valor da entidade para comparar com regras
   * @param {string} userRole - Role do usuário que criou
   * @returns {boolean} true se requer aprovação
   */
  async checkRequired(entityType, value, userRole) {
    const rules = config.RULES[entityType];
    
    if (!rules) {
      // Se não tem regra definida, não requer aprovação
      return false;
    }
    
    // Encontrar regra aplicável (a primeira que o valor caber)
    const applicableRule = rules.find(r => value <= r.maxValue);
    
    if (!applicableRule) {
      // Valor acima de todas as regras — requer aprovação máxima
      return true;
    }
    
    // Comparar hierarchy do usuário com hierarchy requerida
    const userHierarchy = config.ROLE_HIERARCHY[userRole] || 0;
    const requiredHierarchy = config.ROLE_HIERARCHY[applicableRule.requiredRole];
    
    // Se usuário tem poder suficiente, não requer aprovação externa
    return userHierarchy < requiredHierarchy;
  }

  /**
   * Verifica se uma CATEGORIA exige aprovação (ex.: fornecedor CRÍTICO).
   * @returns {{ required: boolean, requiredRole: string|null }}
   */
  requiresApprovalForCategory(entityType, category, userRole) {
    const rules = config.CATEGORY_APPROVALS[entityType];
    if (!rules) return { required: false, requiredRole: null };

    const normalizedCategory = String(category || '').trim().toUpperCase();
    const requiredRole = rules[normalizedCategory];
    if (!requiredRole) return { required: false, requiredRole: null };

    const userHierarchy = config.ROLE_HIERARCHY[String(userRole || '').toUpperCase()] || 0;
    const requiredHierarchy = config.ROLE_HIERARCHY[requiredRole] || 0;

    return {
      required: userHierarchy < requiredHierarchy,
      requiredRole,
    };
  }

  /**
   * Retorna lista de aprovadores elegíveis
   * @param {string} entityType - Tipo da entidade
   * @param {number} value - Valor para determinar quem pode aprovar
   * @param {number} companyId - Empresa
   * @returns {Array} Array de usuários que podem aprovar
   */
  async getApprovers(entityType, value, companyId) {
    const rules = config.RULES[entityType];
    
    if (!rules) {
      return [];
    }
    
    // Encontrar regra aplicável
    const applicableRule = rules.find(r => value <= r.maxValue);
    
    if (!applicableRule) {
      // Se está acima de tudo, precisa de DIRETORIA
      return this._getUsersByRole('DIRETORIA', companyId);
    }
    
    // Buscar usuários com role >= requiredRole
    const requiredRole = applicableRule.requiredRole;
    const approvalRoles = this._getRolesAboveOrEqual(requiredRole);
    
    return this._getUsersByRoles(approvalRoles, companyId);
  }

  /**
   * Marca uma entidade como aprovada
   */
  async markApproved(entityTable, entityId, approverId, approvalNotes = '') {
    const db = require('../../db');
    
    await db.query(
      `UPDATE ${entityTable} SET 
        approved = 1, 
        approved_by = $1, 
        approved_at = GETDATE(),
        approval_notes = $2
      WHERE id = $3`,
      [approverId, approvalNotes, entityId]
    );
    
    return { status: 'approved', approvedBy: approverId, approvedAt: new Date() };
  }

  /**
   * Marca uma entidade como rejeitada
   */
  async markRejected(entityTable, entityId, rejectorId, rejectionReason = '') {
    const db = require('../../db');
    
    await db.query(
      `UPDATE ${entityTable} SET 
        approved = 0, 
        rejected_by = $1, 
        rejected_at = GETDATE(),
        rejection_reason = $2
      WHERE id = $3`,
      [rejectorId, rejectionReason, entityId]
    );
    
    return { status: 'rejected', rejectedBy: rejectorId, rejectedAt: new Date() };
  }

  /**
   * Helper: Obter usuários com role específica
   */
  async _getUsersByRole(role, companyId) {
    const db = require('../../db');
    
    const result = await db.query(
      `SELECT id, name, email, role 
       FROM users 
       WHERE company_id = $1 
       AND role = $2
       AND deleted_at IS NULL
       AND is_active = 1`,
      [companyId, role]
    );
    
    return result.rows;
  }

  /**
   * Helper: Obter usuários com role >= especificada
   */
  async _getUsersByRoles(roles, companyId) {
    const db = require('../../db');
    
    const placeholders = roles.map((_, i) => `$${i + 2}`);
    const result = await db.query(
      `SELECT id, name, email, role 
       FROM users 
       WHERE company_id = $1 
       AND role IN (${placeholders})
       AND deleted_at IS NULL
       AND is_active = 1`,
      [companyId, ...roles],
    );

    return result.rows;
  }

  /**
   * Helper: Retorna lista de roles que estão no mesmo nível ou acima
   */
  _getRolesAboveOrEqual(minRole) {
    const minHierarchy = config.ROLE_HIERARCHY[minRole];
    
    return Object.entries(config.ROLE_HIERARCHY)
      .filter(([_, hierarchy]) => hierarchy >= minHierarchy)
      .map(([role, _]) => role);
  }
}

module.exports = new ApprovalService();
