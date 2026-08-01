class CompaniesValidator {
  validateCreate(req, res, next) {
    const { name } = req.body;

    if (!name || typeof name !== 'string' || name.trim() === '') {
      return res.status(400).json({ error: 'O nome da empresa é obrigatório.' });
    }

    next();
  }

  validateUpdate(req, res, next) {
    const { name } = req.body;

    if (name !== undefined && (typeof name !== 'string' || name.trim() === '')) {
      return res.status(400).json({ error: 'O nome da empresa não pode ser vazio.' });
    }

    next();
  }
}

module.exports = new CompaniesValidator();
