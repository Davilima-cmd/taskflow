const companiesService = require('./companiesService');

class CompaniesController {
  // 📋 Listar todas as empresas do usuário logado
  async index(req, res) {
    try {
      const userId = req.user?.id; // Injetado pelo middleware de autenticação JWT
      const companies = await companiesService.getAllCompanies(userId);
      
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
      const userId = req.user?.id;
      
      const company = await companiesService.getCompanyById(id, userId);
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
      const userId = req.user?.id;
      
      // Associa a nova empresa ao usuário que está criando
      const companyData = {
        ...req.body,
        user_id: userId
      };

      const company = await companiesService.createCompany(companyData);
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
      const userId = req.user?.id;

      const company = await companiesService.updateCompany(id, req.body, userId);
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
      const userId = req.user?.id;

      await companiesService.deleteCompany(id, userId);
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
