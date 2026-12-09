-- ============================================================================
-- 008_conciliacao_bancaria.sql
-- ----------------------------------------------------------------------------
-- Conciliação bancária (Passo 5) + baixa de contas a pagar.
--
-- ofx_imports / ofx_linhas: arquivo OFX exportado pelo banco e suas linhas.
--   Uma linha casa com um título de financial_records (contas a pagar /
--   receber). status da linha: PENDENTE (sem casamento), SUGERIDO (o
--   casamento automático encontrou um candidato provável, aguardando o
--   operador), CASADO (confirmado — e o título baixado) ou IGNORADO
--   (o operador rejeitou o casamento).
--   O casamento automático só baixa sozinho quando é exato (mesmo valor em
--   centavos + mesma data + direção compatível) ou por identificador
--   ("Pedido #N" no memo do banco); o resto vira sugestão manual.
--   financial_record_id só é preenchido no CASADO; a sugestão fica em
--   sugestao_financial_record_id. FITID é o identificador da linha no
--   banco — a unicidade (company_id, numero_conta, fitid) impede importar
--   o mesmo arquivo duas vezes.
--
-- pagamentos: espelho de `recebimentos` (migration 003) para o contas a
--   pagar. Até aqui um título DESPESA nunca podia virar PAGO: a baixa só
--   existia para RECEITA (registrarRecebimento rejeita DESPESA) e a edição
--   direta de status para PAGO é bloqueada no service. A partir desta
--   migration, PAGO de DESPESA só existe com uma linha aqui (ver
--   FinanceiroRepository.registrarPagamento) — simétrico ao recebimento.
--
-- Limpeza de duplicação clientes × customers (Passo 5, item 3):
--   `clientes` (módulo Integração) é o cadastro único; `customers` só era
--   usado pelo PDV. As linhas de `customers` sem equivalente em
--   `clientes` (mesmo nome + telefone, por empresa) são copiadas para
--   `clientes` e o PDV passa a ler/escrever `clientes`
--   (server/modules/pdv/repository.js). A tabela `customers` é mantida
--   (o runner proíbe DROP destrutivo) como legado, sem mais escritas.
--   Tabelas `grupos_fornecedor` e `grupos_colaborador` (plural) também não
--   têm nenhum uso em código — só existem no schema: `grupos_cliente` é o
--   grupo de cliente usado pela Integração e `grupos` + `grupo_fornecedor`
--   (singular) é o padrão polimórfico usado pelo cadastro de fornecedor.
--   Elas são mantidas como legado; a remoção fica para decisão do Davi
--   com o banco parado, não nesta migration.
--
-- Idempotente (pode rodar em banco novo ou legado):
--   * tabelas ofx_imports, ofx_linhas, pagamentos -> guardadas por
--     IF OBJECT_ID IS NULL
--   * índices e unicidade -> guardados por IF NOT EXISTS
--   * cópia customers -> clientes -> guardada por NOT EXISTS (não duplica
--     se a migration rodar de novo)
--
-- Nunca há DROP destrutivo. Roda em transação (migrationRunner).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Tabela ofx_imports
--   nome_arquivo:   arquivo enviado pelo operador
--   banco/conta:    lidos do <BANKACCTFROM> do OFX (podem vir vazios)
--   data_inicio/fim: <DTSTART>/<DTEND> do extrato, quando presentes
--   total_linhas:   linhas novas importadas (duplicadas por FITID não contam)
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.ofx_imports', N'U') IS NULL
BEGIN
  CREATE TABLE ofx_imports (
    id INT IDENTITY(1,1) PRIMARY KEY,
    company_id INT NOT NULL,
    nome_arquivo NVARCHAR(255) NULL,
    banco VARCHAR(50) NULL,
    conta VARCHAR(50) NULL,
    data_inicio DATETIME NULL,
    data_fim DATETIME NULL,
    total_linhas INT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    CONSTRAINT FK_ofx_imports_company FOREIGN KEY (company_id) REFERENCES companies(id)
  );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_ofx_imports_company')
BEGIN
  CREATE INDEX idx_ofx_imports_company
    ON ofx_imports (company_id, created_at DESC);
END;

-- ----------------------------------------------------------------------------
-- Tabela ofx_linhas
--   ofx_import_id:  importação de origem
--   numero_conta:   conta do extrato (copiada da importação; faz parte da
--                   unicidade do FITID — o mesmo FITID pode existir em
--                   contas diferentes)
--   fitid:          identificador da transação no banco (pode ser NULL em
--                   OFX sem FITID; nesse caso a linha nunca é considerada
--                   duplicada de outra)
--   tipo:           TRNTYPE do OFX (DEBIT, CREDIT, POS, ATM, FEE, ...)
--   data:           DTPOSTED
--   valor:          TRNAMT (negativo = saída, positivo = entrada)
--   descricao/memo: NAME / MEMO do OFX
--   status:         PENDENTE | SUGERIDO | CASADO | IGNORADO
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.ofx_linhas', N'U') IS NULL
BEGIN
  CREATE TABLE ofx_linhas (
    id INT IDENTITY(1,1) PRIMARY KEY,
    ofx_import_id INT NOT NULL,
    company_id INT NOT NULL,
    numero_conta VARCHAR(50) NULL,
    fitid VARCHAR(100) NULL,
    tipo VARCHAR(20) NULL,
    data DATETIME NULL,
    valor DECIMAL(18,2) NOT NULL DEFAULT 0,
    descricao NVARCHAR(500) NULL,
    memo NVARCHAR(MAX) NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDENTE',
    financial_record_id INT NULL,
    sugestao_financial_record_id INT NULL,
    sugestao_motivo NVARCHAR(255) NULL,
    conciliado_em DATETIME NULL,
    observacao NVARCHAR(MAX) NULL,
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    CONSTRAINT FK_ofx_linhas_import FOREIGN KEY (ofx_import_id) REFERENCES ofx_imports(id),
    CONSTRAINT FK_ofx_linhas_company FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT FK_ofx_linhas_titulo FOREIGN KEY (financial_record_id) REFERENCES financial_records(id),
    CONSTRAINT FK_ofx_linhas_sugestao FOREIGN KEY (sugestao_financial_record_id) REFERENCES financial_records(id)
  );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_ofx_linhas_company_status')
BEGIN
  CREATE INDEX idx_ofx_linhas_company_status
    ON ofx_linhas (company_id, status, data DESC);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_ofx_linhas_import')
BEGIN
  CREATE INDEX idx_ofx_linhas_import
    ON ofx_linhas (ofx_import_id, id);
END;

-- Uma linha do banco só é importada uma vez por conta: reimportar o mesmo
-- arquivo não duplica linhas (ver ConciliacaoRepository.fitidsExistentes).
-- Linhas sem FITID ficam fora da unicidade (o índice ignora NULL).
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'uq_ofx_linhas_fitid')
BEGIN
  CREATE UNIQUE INDEX uq_ofx_linhas_fitid
    ON ofx_linhas (company_id, numero_conta, fitid)
    WHERE fitid IS NOT NULL;
END;

-- ----------------------------------------------------------------------------
-- Tabela pagamentos
--   Espelho de `recebimentos` para o contas a pagar: a baixa de um título
--   DESPESA grava uma linha aqui e marca o título como PAGO na mesma
--   transação (ver FinanceiroRepository.registrarPagamento).
--   valor:           valor pago (= valor do título; baixa total)
--   forma_pagamento: como foi pago (PIX, boleto, débito...)
--   origem:          quem registrou a baixa (conciliacao, manual, ...)
--   pago_em:         quando o pagamento aconteceu
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.pagamentos', N'U') IS NULL
BEGIN
  CREATE TABLE pagamentos (
    id INT IDENTITY(1,1) PRIMARY KEY,
    financial_record_id INT NOT NULL,
    company_id INT NULL,
    valor DECIMAL(18,2) NOT NULL DEFAULT 0,
    forma_pagamento VARCHAR(100) NULL,
    origem VARCHAR(50) NOT NULL DEFAULT 'manual',
    observacao NVARCHAR(MAX) NULL,
    pago_em DATETIME NOT NULL DEFAULT GETDATE(),
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    CONSTRAINT FK_pagamentos_financial_record FOREIGN KEY (financial_record_id) REFERENCES financial_records(id),
    CONSTRAINT FK_pagamentos_company FOREIGN KEY (company_id) REFERENCES companies(id)
  );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_pagamentos_financial_record')
BEGIN
  CREATE INDEX idx_pagamentos_financial_record
    ON pagamentos (financial_record_id, company_id);
END;

-- ----------------------------------------------------------------------------
-- Unificação clientes × customers: copia os clientes do PDV (tabela
-- `customers`, legada) que ainda não existem em `clientes`.
--   Equivalência: mesmo nome + mesmo telefone, na mesma empresa, sem
--   soft-delete. tenant_id recebe o company_id (mesmo padrão do
--   cadastro de cliente da Integração).
--   Idempotente: o NOT EXISTS impede duplicar numa segunda execução.
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.customers', N'U') IS NOT NULL
   AND OBJECT_ID(N'dbo.clientes', N'U') IS NOT NULL
BEGIN
  INSERT INTO clientes (
    tenant_id, company_id, nome, email, telefone, observacoes, status,
    created_at, updated_at
  )
  SELECT
    cu.company_id,
    cu.company_id,
    cu.name,
    cu.email,
    cu.phone,
    cu.notes,
    'ativo',
    GETDATE(),
    GETDATE()
  FROM customers cu
  WHERE cu.deleted_at IS NULL
    AND cu.company_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1
      FROM clientes c
      WHERE c.company_id = cu.company_id
        AND c.deleted_at IS NULL
        AND c.nome = cu.name
        AND ISNULL(c.telefone, '') = ISNULL(cu.phone, '')
    );
END;
