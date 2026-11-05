const { query } = require('./db');

async function fixDatabase() {
  try {
    // Verificar se existe alguma empresa
    const companies = await query("SELECT id, trade_name FROM companies");
    console.log("Empresas:", companies.rows);

    let companyId;
    if (companies.rows.length === 0) {
      // Criar empresa padrão
      const result = await query(
        "INSERT INTO companies (trade_name, legal_name, cnpj, email, status) VALUES ($1, $2, $3, $4, $5) RETURNING id",
        ['Redelicias ERP', 'Redelicias ERP Ltda', '00.000.000/0001-00', 'contato@redelicias.com', 'ativo']
      );
      companyId = result.rows[0].id;
      console.log("Empresa criada com ID:", companyId);
    } else {
      companyId = companies.rows[0].id;
      console.log("Usando empresa existente ID:", companyId);
    }

    // Atualizar usuários admin para ter company_id
    await query(
      "UPDATE users SET company_id = $1 WHERE role = 'ADMIN' AND (company_id IS NULL OR company_id = 0)",
      [companyId]
    );
    console.log("Usuários admin atualizados com company_id:", companyId);

    // Verificar usuários
    const users = await query("SELECT id, name, email, role, company_id FROM users");
    console.log("Usuários:", users.rows);

    process.exit(0);
  } catch (err) {
    console.error("Erro:", err.message);
    process.exit(1);
  }
}

fixDatabase();
