-- ============================================================================
-- 011_permissoes_financeiro_oms_balanco.sql
-- ----------------------------------------------------------------------------
-- Reconciliação (Passos 1–10): semear os códigos de permissão que faltavam
-- no catálogo — financeiro.*, estoque.balanco.*, estoque.reprocessar e
-- oms.* — junto com o enforcement nas rotas (server/modules/financeiro/
-- routes.js e server/modules/oms/routes.js).
--
-- A migration 009 dizia, de propósito, que `financeiro.*` ficava fora do
-- seed por falta de enforcement; com o enforcement aplicado, essa
-- ressalva não vale mais — a 009 NÃO é editada (já aplicada; o runner
-- só avisa checksum alterado), e os códigos chegam aqui.
--
-- Os códigos semeados aqui são os mesmos de `server/utils/permissoes.js`
-- (PERMISSION_CATALOG). O teste `fluxo-permissoes.test.js` confere que
-- todo código do catálogo está semeado em 009 ou 011.
--
-- Idempotente: só insere o código que ainda não existe
-- (INSERT ... WHERE NOT EXISTS). Nunca há DROP destrutivo.
-- Roda em transação (migrationRunner).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Seed do catálogo — financeiro (rotas com requirePermission na
-- reconciliação; antes, qualquer usuário autenticado da empresa operava
-- o financeiro). `financeiro.baixar` cobre dar baixa e cancelar títulos
-- (PAGO/CANCELADO só existem por baixa registrada).
-- ----------------------------------------------------------------------------
INSERT INTO permissoes (codigo, modulo, descricao)
SELECT v.codigo, v.modulo, v.descricao
FROM (VALUES
  (N'financeiro.visualizar', N'financeiro', N'Ver lançamentos e resumo'),
  (N'financeiro.criar', N'financeiro', N'Criar lançamentos'),
  (N'financeiro.editar', N'financeiro', N'Editar lançamentos'),
  (N'financeiro.remover', N'financeiro', N'Excluir lançamentos'),
  (N'financeiro.baixar', N'financeiro', N'Dar baixa e cancelar títulos'),
  (N'financeiro.conciliacao.visualizar', N'financeiro', N'Ver conciliação bancária'),
  (N'financeiro.conciliacao.importar', N'financeiro', N'Importar OFX'),
  (N'financeiro.conciliacao.confirmar', N'financeiro', N'Confirmar, rejeitar e reabrir casamentos'),
  (N'financeiro.relatorios.visualizar', N'financeiro', N'Ver relatórios financeiros')
) AS v(codigo, modulo, descricao)
WHERE NOT EXISTS (
  SELECT 1 FROM permissoes p WHERE p.codigo = v.codigo
);

-- ----------------------------------------------------------------------------
-- Seed do catálogo — balanço e reprocessamento de estoque. As rotas já
-- exigiam `estoque.balanco.*` / `estoque.reprocessar` (Passo 4), mas os
-- códigos não estavam no catálogo nem nos pacotes — na prática, só ADMIN
-- (via "*") passava; ESTOQUISTA tomava 403. Agora estão no catálogo e
-- no pacote ESTOQUISTA (ver server/utils/permissoes.js).
-- ----------------------------------------------------------------------------
INSERT INTO permissoes (codigo, modulo, descricao)
SELECT v.codigo, v.modulo, v.descricao
FROM (VALUES
  (N'estoque.balanco.visualizar', N'estoque', N'Ver balanços de estoque'),
  (N'estoque.balanco.criar', N'estoque', N'Criar e conferir balanços'),
  (N'estoque.balanco.aplicar', N'estoque', N'Aplicar balanços (movimento inventário)'),
  (N'estoque.reprocessar', N'estoque', N'Reprocessar saldos a partir dos movimentos')
) AS v(codigo, modulo, descricao)
WHERE NOT EXISTS (
  SELECT 1 FROM permissoes p WHERE p.codigo = v.codigo
);

-- ----------------------------------------------------------------------------
-- Seed do catálogo — OMS (módulo 6). As rotas passam a exigir `oms.*`
-- na reconciliação (antes, qualquer usuário autenticado da empresa
-- usava o OMS). ESTOQUISTA opera (visualizar/criar/editar); remover é
-- só ADMIN; GERENTE só visualiza (ver server/utils/permissoes.js).
-- ----------------------------------------------------------------------------
INSERT INTO permissoes (codigo, modulo, descricao)
SELECT v.codigo, v.modulo, v.descricao
FROM (VALUES
  (N'oms.visualizar', N'oms', N'Ver agenda, monitor, cozinha e rotas'),
  (N'oms.criar', N'oms', N'Criar zonas, rotas e ordens de separação'),
  (N'oms.editar', N'oms', N'Editar rotas, entregas e separação'),
  (N'oms.remover', N'oms', N'Excluir zonas, rotas e cadastros do OMS')
) AS v(codigo, modulo, descricao)
WHERE NOT EXISTS (
  SELECT 1 FROM permissoes p WHERE p.codigo = v.codigo
);
