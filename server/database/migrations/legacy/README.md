# Migrations legadas (histórico — NÃO executar)

Os arquivos deste diretório são o **histórico** das tentativas anteriores de schema e **não fazem parte** do runner de migrations do produto (`server/database/runMigrations.js`).

| Arquivo | Origem | Por que está aqui |
| --- | --- | --- |
| `001_initial_structure.js`, `002_create_companies.js`, `003_update_users_for_companies.js` | Runner antigo `migrate.js` | Escritos em **PostgreSQL puro** (`SERIAL`, `ON CONFLICT`, `CREATE EXTENSION`), incompatíveis com o SQL Server oficial do produto |
| `004-company-id-fk.sql` | Manual (21/09/2026) | FKs/indexes de `company_id` aplicados manualmente; contém `CREATE INDEX ... ON tasks(status)` que não existe (coluna real: `status_pagamento`) e `CREATE INDEX` sem guarda de idempotência |
| `005-integracao-module.sql` | Manual (21/09/2026) | Tabelas `grupos`/`grupo_fornecedor` já recriadas de forma idempotente dentro da baseline `001_baseline_schema.sql`; a versão original tem `UNIQUE (...) WHERE` inline (sintaxe inválida em `CREATE TABLE`) |

**Schema oficial do produto:** `001_baseline_schema.sql` (+ migrações `NNN_*.sql` numeradas) aplicadas por `server/database/runMigrations.js`.

**Runner antigo:** `server/database/migrate.js` foi movido para `server/database/legacy/migrate-postgres.js` (PostgreSQL, desconectado do boot). Nunca executá-lo.

Ver: `server/ARCHITECTURE.md` — seção 0, "Banco de dados — decisão definitiva".
