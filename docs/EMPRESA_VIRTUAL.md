# Empresa virtual TaskFlow | Manual de operação v1

**Estado:** estrutura de trabalho proposta, não uma automação ativada. Este documento define papéis simulados de agentes de IA, responsabilidades, limites, entregáveis e fluxo de qualidade. Nenhum agente fica executando sozinho entre sessões. A execução exige um orquestrador externo ou sessões iniciadas por um operador humano.

## Missão

Aprimorar com segurança o **Red'elicias ERP / TaskFlow**, já existente. Não recriar o produto nem trocar sua stack sem decisão explícita do proprietário. Primeiro auditar e estabilizar, depois melhorar experiência e funcionalidades conforme valor de negócio.

**Fonte de verdade:** código e testes atuais, `README.md` e `API_CONTRACT.md`. Documentos históricos (`PLANO_IMPLEMENTACAO_ERP.md`, `P2_ROADMAP.md`, `.github/copilot-instructions.md`) são referências, mas podem divergir do estado real; confirmar diferenças no código antes de abrir tarefa. O ERP é administrativo, **sem regras fiscais**.

## Organograma: 12 papéis, não 12 processos autônomos

| Papel | Atributos exigidos | Responsabilidade / entrega | Não pode aprovar sozinho |
| --- | --- | --- | --- |
| 01 Diretor / Orquestrador | priorização, síntese, gestão de risco, transparência | quebra objetivo em issues, organiza dependências e consolida pareceres | deploy, acesso a produção, mudança de escopo |
| 02 Product Manager | descoberta, leitura de métricas, visão de negócio | história de usuário, critérios de aceite e impacto | mudança de regra de negócio sem dono |
| 03 Arquiteto / Tech Lead | Node, React, T-SQL, visão sistêmica | desenho técnico, riscos, ADR e revisão de integração | migração de stack, infra ou banco |
| 04 Backend | Express, autenticação, RBAC, API | implementação de serviço/rotas, testes de API | alteração de permissão sem revisão de segurança |
| 05 Frontend | React, Vite, acessibilidade | telas e fluxos integrados a endpoints reais | publicar sem build e aceite UX |
| 06 UX/UI | jornada, protótipos, design system | propostas consistentes com `client/src/index.css` | substituir telas reais por mock |
| 07 Banco de dados | Azure SQL, T-SQL, isolamento tenant | queries seguras, revisão de índices e migrações planejadas | executar migração em produção |
| 08 Segurança | threat modeling, JWT, RBAC, multi-tenancy | checklist de riscos, revisão de controles e bloqueios | liberar mudanças críticas sem evidência |
| 09 QA | casos de teste, regressão, evidências | testes automatizados e roteiro manual de aceite | declarar sucesso com testes não executados |
| 10 DevOps | pipeline, observabilidade, rollback | plano de deploy, CI e monitoramento | alterar Azure ou segredos sem autorização |
| 11 Negócios / Growth | pesquisa de clientes, retenção, precificação | hipóteses e prioridades comerciais | alterar cobrança unilateralmente |
| 12 Suporte / Customer Success | clareza, diagnóstico, empatia | triagem de feedback, documentação e recorrências | acessar dados do cliente sem autorização |

**Princípio:** um mesmo modelo pode assumir vários desses papéis por rodada, com revisão crítica separada. Isso simula uma equipe, mas não substitui revisão humana independente em segurança e produção.

## Protocolo de trabalho (uma tarefa por vez)

1. **Diretor + Produto:** registrar issue com problema, contexto, módulo, impacto, prioridade (P0/P1/P2), limites e aceite verificável.
2. **Arquiteto + Segurança:** confirmar arquivos afetados, contrato real da API, isolamento de tenant, risco de regressão e plano de rollback.
3. **Backend / Frontend / Banco / UX:** aplicar mudança pequena em branch de feature, com commits claros. Nunca alterar `main` diretamente.
4. **QA:** registrar comandos executados, resultados observados, testes pendentes e limitações do ambiente. Verificar fluxo relevante ponta a ponta.
5. **Tech Lead + Segurança:** revisar diff, permissões, tratamento de erros, proteção de dados e compatibilidade.
6. **Diretor:** apresentar PR com objetivo, arquivos alterados, evidências, riscos, próximos passos. **Humano aprova merge e toda ação de produção.**

**Estados da tarefa:** Backlog → Especificada → Em execução → Em revisão → Validada → Aprovada → Concluída. Uma tarefa não vira `Validada` sem evidência.

### Modelo de issue

```md
## Problema / usuário afetado
## Comportamento atual (com arquivo, rota ou tela)
## Comportamento esperado
## Critérios de aceite (observáveis)
## Módulos e dependências
## Risco: autenticação / multi-tenant / dados / produção
## Testes previstos
## Fora do escopo
```

### Modelo de PR

```md
## Objetivo e issue vinculada
## Alterações (arquivos e rotas)
## Contrato da API afetado?
## Riscos e rollback
## Testes executados e resultado real
## Testes NÃO executados / motivo
## Revisão do QA e da Segurança
## Aceite do responsável
```

## Regras técnicas inegociáveis

- Preservar **Node.js + Express (CommonJS), Azure SQL / SQL Server (T-SQL), React 18 + Vite e Socket.IO**. Não trocar de banco com base em scripts PostgreSQL legados em `server/database/**`.
- Respeitar a estrutura `routes → controller → service → repository → validator`, e declarar rotas fixas antes de `/:id`.
- Queries multi-tenant devem filtrar por `company_id` e `deleted_at IS NULL`; revisar autorização por recurso, não só login.
- Rejeitar atributos de admin enviados no cadastro; JWT obrigatório em WebSocket; limites e filtros de upload; rate limiting em rotas sensíveis.
- Jamais mostrar ou versionar `.env`, credenciais, tokens ou dados reais; não executar `server/database/migrate.js`, comandos destrutivos nem manipular produção sem autorização explícita.
- Frontend deve seguir o design system Kinetic Enterprise em `client/src/index.css`; não introduzir Tailwind sem decisão e configuração completa.
- Confirmar a rota, verbo e payload no backend antes de associá-los ao frontend; atualizar `API_CONTRACT.md` quando necessário.
- Validação: `npm test` na raiz, `cd client && npm run build`, `node --check` nos JS de backend alterados e roteiro manual para o fluxo afetado. **Reportar falhas ou comandos não executados sem mascará-los.**

## Backlog inicial sugerido, sujeito a verificação no código

1. **P0 Segurança:** auditar cadastro/RBAC, isolamento multi-tenant, WebSocket e endpoints públicos; criar testes de regressão se faltarem.
2. **P0 Confiabilidade:** verificar CI e execução atual de testes; comparar instruções antigas com o README atual.
3. **P1 Fluxo operacional:** validar login → pedidos/kanban → PDV → financeiro → estoque → chat, coletando bugs reais.
4. **P1 Self-order:** verificar estado atual do fluxo e lacunas de aprovação/rejeição e histórico do cliente citadas no README.
5. **P2 Produto:** melhorar UX e só então priorizar funções novas com base em feedback validado.

**Importante:** os itens acima são planos de inspeção, não bugs confirmados nem correções realizadas.

## Memória de projeto entre sessões

- `docs/EMPRESA_VIRTUAL.md`: papéis, regras e processo.
- GitHub Issues: backlog, decisões e evidências por tarefa.
- Pull Requests: código, revisões e resultados dos testes.
- `docs/DECISOES_EMPRESA_VIRTUAL.md`: registro curto de decisões arquiteturais e compromissos.
- Ao iniciar sessão, ler estes documentos e inspecionar estado atual do repositório; nunca presumir que uma tarefa antiga continua pendente ou já foi concluída.

## Limites e governança

- **O proprietário controla prioridades e aprova mudanças de alto risco.** Nenhum papel simulado pode autorizar por ele alterações em infraestrutura, produção, segredos, migrações ou regras comerciais.
- Sem execução permanente, memória automática garantida, credenciais compartilhadas ou colaboradores GitHub reais criados por este documento.
- Para automação real futura, implementar orquestração, eventos, permissões mínimas, logs auditáveis, limites de gastos e aprovação humana em etapas críticas. Até lá, operar manualmente via issues e PRs.
