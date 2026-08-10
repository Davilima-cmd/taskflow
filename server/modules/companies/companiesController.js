const companiesService = require('./companiesService');

class CompaniesController {
  // 📋 Listar todas as empresas vinculadas ao usuário logado
  async index(req, res) {
    try {
      const user = req.user; // Dados do usuário autenticado injetados pelo middleware
      const companies = await companiesService.getAllCompanies(user);
      
      return res.status(200).json(companies);
    } catch (error) {
      console.error('❌ [CompaniesController.index]:', error);
      return res.status(error.statusCode || 500).json({ 
        error: error.message || 'Erro ao buscar empresas.' 
      });
    }
  }

  // 🔍 Obter detalhes de uma empresa específica
  async show(req, res) {
    try {
      const { id } = req.params;
      const user = req.user;
      
      const company = await companiesService.getCompanyById(id, user);
      return res.status(200).json(company);
    } catch (error) {
      console.error('❌ [CompaniesController.show]:', error);
      return res.status(error.statusCode || 404).json({ 
        error: error.message || 'Empresa não encontrada.' 
      });
    }
  }

  // ➕ Cadastrar nova empresa
  async store(req, res) {
    try {
      if (!req.body || Object.keys(req.body).length === 0) {
        return res.status(400).json({ error: 'Dados da empresa são obrigatórios.' });
      }

      const user = req.user;
      
      // Associa a nova empresa aos dados do criador
      const companyData = {
        ...req.body,
        created_by: user?.id,
      };

      const company = await companiesService.createCompany(companyData, user);
      return res.status(201).json(company);
    } catch (error) {
      console.error('❌ [CompaniesController.store]:', error);
      return res.status(error.statusCode || 400).json({ 
        error: error.message || 'Erro ao cadastrar empresa.' 
      });
    }
  }

  // ✏️ Atualizar dados da empresa
  async update(req, res) {
    try {
      const { id } = req.params;
      const user = req.user;

      if (!req.body || Object.keys(req.body).length === 0) {
        return res.status(400).json({ error: 'Nenhum dado informado para atualização.' });
      }

      const company = await companiesService.updateCompany(id, req.body, user);
      return res.status(200).json(company);
    } catch (error) {
      console.error('❌ [CompaniesController.update]:', error);
      return res.status(error.statusCode || 400).json({ 
        error: error.message || 'Erro ao atualizar empresa.' 
      });
    }
  }

  // 🗑️ Excluir / Desativar empresa
  async destroy(req, res) {
    try {
      const { id } = req.params;
      const user = req.user;

      await companiesService.deleteCompany(id, user);
      return res.status(200).json({ message: 'Empresa removida com sucesso.' });
    } catch (error) {
      console.error('❌ [CompaniesController.destroy]:', error);
      return res.status(error.statusCode || 400).json({ 
        error: error.message || 'Erro ao remover empresa.' 
      });
    }
  }
}

module.exports = new CompaniesController();
