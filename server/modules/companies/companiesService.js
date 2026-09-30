const companiesRepository = require('./companiesRepository');

class CompaniesService {
  // 📋 Buscar todas as empresas (Filtra por empresa do usuário se não for Admin global)
  async getAllCompanies(user) {
    // Isolamento multi-tenant: usuário com empresa só vê a própria empresa.
    if (user && !user.is_admin && user.company_id) {
      const company = await companiesRepository.findById(user.company_id);
      return company ? [company] : [];
    }

    // Admin global (operador da plataforma) é o único autorizado a listar todas.
    if (user && (user.is_admin || String(user.role || "").toUpperCase() === "ADMIN")) {
      return await companiesRepository.findAll();
    }

    const error = new Error(
      "Usuário sem empresa vinculada. Solicite a um administrador o vínculo do usuário a uma empresa.",
    );
    error.statusCode = 403;
    throw error;
  }

  // 🔍 Buscar empresa por ID com checagem de permissão
  async getCompanyById(id, user) {
    const companyId = parseInt(id, 10);

    // Regra de segurança Multi-tenant: usuário não-admin só acessa a própria empresa
    if (user && !user.is_admin && user.company_id && user.company_id !== companyId) {
      const error = new Error('Acesso negado aos dados desta empresa.');
      error.statusCode = 403;
      throw error;
    }

    const company = await companiesRepository.findById(companyId);
    if (!company) {
      const error = new Error('Empresa não encontrada.');
      error.statusCode = 404;
      throw error;
    }
    return company;
  }

  // ➕ Criar nova empresa com validações de unicidade
  async createCompany(data, user) {
    if (!data.trade_name) {
      const error = new Error('O Nome Fantasia (trade_name) é obrigatório.');
      error.statusCode = 400;
      throw error;
    }

    if (!data.email) {
      const error = new Error('O e-mail da empresa é obrigatório.');
      error.statusCode = 400;
      throw error;
    }

    // Checagem de CNPJ duplicado
    if (data.cnpj) {
      const existingCnpj = await companiesRepository.findByCnpj(data.cnpj);
      if (existingCnpj) {
        const error = new Error('Já existe uma empresa cadastrada com este CNPJ.');
        error.statusCode = 400;
        throw error;
      }
    }

    // Checagem de E-mail duplicado
    const existingEmail = await companiesRepository.findByEmail(data.email);
    if (existingEmail) {
      const error = new Error('Já existe uma empresa cadastrada com este e-mail.');
      error.statusCode = 400;
      throw error;
    }

    return await companiesRepository.create(data);
  }

  // ✏️ Atualizar empresa existente
  async updateCompany(id, data, user) {
    const companyId = parseInt(id, 10);
    await this.getCompanyById(companyId, user);

    // Valida duplicidade de CNPJ em atualização
    if (data.cnpj) {
      const existingCnpj = await companiesRepository.findByCnpj(data.cnpj);
      if (existingCnpj && existingCnpj.id !== companyId) {
        const error = new Error('O CNPJ informado já está em uso por outra empresa.');
        error.statusCode = 400;
        throw error;
      }
    }

    // Valida duplicidade de E-mail em atualização
    if (data.email) {
      const existingEmail = await companiesRepository.findByEmail(data.email);
      if (existingEmail && existingEmail.id !== companyId) {
        const error = new Error('O e-mail informado já está em uso por outra empresa.');
        error.statusCode = 400;
        throw error;
      }
    }

    return await companiesRepository.update(companyId, data);
  }

  // 🗑️ Excluir (Soft Delete)
  async deleteCompany(id, user) {
    const companyId = parseInt(id, 10);
    await this.getCompanyById(companyId, user);
    return await companiesRepository.delete(companyId);
  }
}

module.exports = new CompaniesService();
