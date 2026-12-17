# Auditoria P0 inicial | TaskFlow

**Método:** inspeção estática de arquivos do ramo `main` (sem ambiente Azure, banco de testes ou execução do pipeline). Observações abaixo são fatos do código lido ou riscos a validar, não comprovação de exploração.

## #7 | Testes e CI

1. **Disparidade na descoberta de testes:** o script da raiz era `node --test ./tests/**/*.test.js`. Essa expressão depende de expansão de glob na shell (em Linux, `**` sem `globstar` não equivale a cobertura recursiva em todos os níveis). Há vários `tests/*.test.js` na raiz de `tests/` que podem ficar de fora. **Proposta no PR:** usar `node --test`, com descoberta nativa do test runner.
2. **Dependências do backend:** `.github/workflows/node.js.yml` fazia `npm ci` apenas na raiz, mas `server/package.json` contém dependências como Express, bcrypt, Socket.IO e jsonwebtoken. **Proposta no PR:** instalar também lockfile do servidor com `npm ci --prefix server`.
3. **Sem execução comprovada:** requer validação no GitHub Actions após abertura do PR. Comandos a conferir: `npm test`, checks `node --check` e `cd client && npm run build`.

## #6 | Isolamento, RBAC e Socket.IO

1. **JWT e isolamento de salas existem:** `server/index.js` valida JWT no handshake Socket.IO, rejeita ausência de `company_id` e define salas `company:<id>`. Precisam de testes de regressão com duas empresas.
2. **Consulta e autorização dos usuários merecem revisão:** em `server/routes/auth.js`, o GET `/users` só adiciona filtro por empresa quando `!req.user.is_admin && req.user.company_id`. Já o middleware `server/middleware/requireAuth.js` mapeia `is_admin` a partir do JWT ou cargo `ADMIN`; verificar se admins pertencentes a empresas devem mesmo receber listagem global. Não assumir que todo `ADMIN` é operador global.
3. **Rotas do painel de permissões:** GET e PUT `/users/:id/permissoes` também ignoram barreira entre empresas para `is_admin`. Verificar intenção de produto, testar cenário de admin local e corrigir separação entre admin de empresa e superadmin se necessário.
4. **Sessões antigas:** a documentação de `server/routes/auth.js` diz que permissões alteradas valem só no próximo login e que JWTs podem durar até sete dias. Avaliar revogação de acesso crítico e duração de sessão; não afirmar vulnerabilidade sem prova.
5. **Chat:** `server/index.js` usa `DELETE FROM messages WHERE id = $1 AND user_id = $2 AND company_id = $3`, porém emite `chat:deleted` mesmo se nenhuma linha corresponder, e usa o canal recebido do cliente no evento. Testar se há notificações falsas ou inconsistência de canais; corrigir com confirmação da linha atingida e canal real.
6. **Filtro de exclusão lógica:** o README exige `deleted_at IS NULL` nas tabelas aplicáveis. Em consultas de usuários (`auth.js`), o filtro não está visível; confirmar se a tabela `users` possui tal coluna antes de propor SQL.

## Próximos PRs sugeridos

- Testes negativos para administrador de empresa A tentando listar/gerir usuários da empresa B.
- Testes para chat `delete` inexistente, de outro usuário e de outra empresa, com validação dos eventos emitidos.
- Testes para autenticação inválida, ausência de tenant e autorização dos endpoints públicos.

## Restrições

Não foi acessado banco de produção, nenhuma migração foi executada, nenhuma credencial foi acessada nem foram realizados testes de invasão. **Este documento não encerra a Issue #6** e as correções de CI propostas precisam passar pelo workflow real antes de encerrar a Issue #7.
