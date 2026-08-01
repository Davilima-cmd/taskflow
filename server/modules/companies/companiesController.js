const companiesService = require('./companiesService');

class CompaniesController {
  async index(req, res) {
    try {
      const companies = await companiesService.getAllCompanies();
      return res.status(200).json(companies);
    } catch (error) {
      return res.status(error.statusCode || 500).json({ error: error.message });
    }
  }

  async show(req, res) {
    try {
      const { id } = req.params;
      const company = await companiesService.getCompanyById(id);
      return res.status(200).json(company);
    } catch (error) {
      return res.status(error.statusCode || 500).json({ error: error.message });
    }
  }

  async store(req, res) {
    try {
      const company = await companiesService.createCompany(req.body);
      return res.status(201).json(company);
    } catch (error) {
      return res.status(error.statusCode || 400).json({ error: error.message });
    }
  }

  async update(req, res) {
    try {
      const { id } = req.params;
      const company = await companiesService.updateCompany(id, req.body);
      return res.status(200).json(company);
    } catch (error) {
      return res.status(error.statusCode || 400).json({ error: error.message });
    }
  }

  async destroy(req, res) {
    try {
      const { id } = req.params;
      await companiesService.deleteCompany(id);
      return res.status(200).json({ message: 'Empresa removida com sucesso.' });
    } catch (error) {
      return res.status(error.statusCode || 400).json({ error: error.message });
    }
  }
}

module.exports = new CompaniesController();
