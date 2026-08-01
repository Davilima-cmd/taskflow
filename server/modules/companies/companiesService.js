const companiesRepository = require('./companiesRepository');

class CompaniesService {
  async getAllCompanies() {
    return await companiesRepository.findAll();
  }

  async getCompanyById(id) {
    const company = await companiesRepository.findById(id);
    if (!company) {
      const error = new Error('Empresa não encontrada.');
      error.statusCode = 404;
      throw error;
    }
    return company;
  }

  async createCompany(data) {
    if (data.cnpj) {
      const existing = await companiesRepository.findByCnpj(data.cnpj);
      if (existing) {
        const error = new Error('Já existe uma empresa cadastrada com este CNPJ.');
        error.statusCode = 400;
        throw error;
      }
    }

    return await companiesRepository.create(data);
  }

  async updateCompany(id, data) {
    await this.getCompanyById(id);

    if (data.cnpj) {
      const existing = await companiesRepository.findByCnpj(data.cnpj);
      if (existing && existing.id !== parseInt(id, 10)) {
        const error = new Error('O CNPJ informado já está em uso por outra empresa.');
        error.statusCode = 400;
        throw error;
      }
    }

    return await companiesRepository.update(id, data);
  }

  async deleteCompany(id) {
    await this.getCompanyById(id);
    return await companiesRepository.delete(id);
  }
}

module.exports = new CompaniesService();
