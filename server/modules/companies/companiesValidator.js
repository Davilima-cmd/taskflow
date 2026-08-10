class CompaniesValidator {
  // 🟢 Validação para CRIAÇÃO de Empresa
  validateCreate(req, res, next) {
    const { trade_name, legal_name, cnpj, email } = req.body;

    // 1. Validação do Nome Fantasia (trade_name)
    if (!trade_name || typeof trade_name !== 'string' || trade_name.trim() === '') {
      return res.status(400).json({ error: 'O Nome Fantasia (trade_name) da empresa é obrigatório.' });
    }

    // 2. Validação da Razão Social (legal_name)
    if (!legal_name || typeof legal_name !== 'string' || legal_name.trim() === '') {
      return res.status(400).json({ error: 'A Razão Social (legal_name) da empresa é obrigatória.' });
    }

    // 3. Validação do E-mail
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || typeof email !== 'string' || !emailRegex.test(email)) {
      return res.status(400).json({ error: 'Informe um e-mail válido para a empresa.' });
    }

    // 4. Validação simples do CNPJ (caso enviado)
    if (cnpj) {
      const cleanCnpj = String(cnpj).replace(/\D/g, '');
      if (cleanCnpj.length !== 14) {
        return res.status(400).json({ error: 'O CNPJ deve conter exatamente 14 dígitos numéricos.' });
      }
    }

    next();
  }

  // 🟡 Validação para ATUALIZAÇÃO de Empresa
  validateUpdate(req, res, next) {
    const { trade_name, legal_name, cnpj, email } = req.body;

    // Se enviado, trade_name não pode ser vazio
    if (trade_name !== undefined && (typeof trade_name !== 'string' || trade_name.trim() === '')) {
      return res.status(400).json({ error: 'O Nome Fantasia (trade_name) não pode ser vazio.' });
    }

    // Se enviado, legal_name não pode ser vazio
    if (legal_name !== undefined && (typeof legal_name !== 'string' || legal_name.trim() === '')) {
      return res.status(400).json({ error: 'A Razão Social (legal_name) não pode ser vazia.' });
    }

    // Se enviado, email deve ter formato válido
    if (email !== undefined) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (typeof email !== 'string' || !emailRegex.test(email)) {
        return res.status(400).json({ error: 'Informe um e-mail válido para a empresa.' });
      }
    }

    // Se enviado, cnpj deve ter 14 dígitos numéricos
    if (cnpj !== undefined && cnpj !== null) {
      const cleanCnpj = String(cnpj).replace(/\D/g, '');
      if (cleanCnpj.length !== 14) {
        return res.status(400).json({ error: 'O CNPJ deve conter exatamente 14 dígitos numéricos.' });
      }
    }

    next();
  }
}

module.exports = new CompaniesValidator();
