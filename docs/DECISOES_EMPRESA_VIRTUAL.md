# Registro de decisões | Empresa Virtual TaskFlow

Este arquivo é a memória resumida de decisões do projeto. Não contém tokens, credenciais ou dados de clientes.

## Decisões propostas para validação do proprietário

| ID | Assunto | Estado | Motivo |
| --- | --- | --- | --- |
| EV-001 | Empresa virtual com 12 papéis especializados | Proposta | Cobrir produto, engenharia, segurança, QA, operação e negócio sem contratar 12 pessoas |
| EV-002 | Trabalho em branch e PR com aprovação humana | Proposta | Evitar alterações diretas na versão principal |
| EV-003 | Preservar a stack e a finalidade ERP administrativo | Proposta | Evitar reescrita e ampliação de escopo acidental |
| EV-004 | Revisão de segurança e testes antes de features | Proposta | Proteger dados e reduzir regressões |
| EV-005 | GitHub Issues e PRs como histórico operacional | Proposta | Continuidade entre sessões, mesmo sem memória persistente do agente |

## Decisões técnicas existentes a preservar

- A documentação atual em `README.md` identifica React/Vite, Node/Express e Azure SQL como stack do projeto.
- Multi-tenancy e RBAC são requisitos centrais; não remover verificações de autorização.
- ERP administrativo, sem implementação de regras fiscais por suposição.

## Log de execução

| Data | Atividade | Evidência | Resultado |
| --- | --- | --- | --- |
| 2026-12-17 | Preparação da estrutura documental da empresa virtual | `docs/EMPRESA_VIRTUAL.md` e este documento | Papéis e workflow definidos; nenhuma automação de agentes ou teste de código foi executado |

## Próxima inspeção recomendada

Conferir código e testes críticos de autenticação, isolamento SQL e WebSocket; registrar achados em Issues com referência a arquivo e linha. Não tratar documentação histórica como diagnóstico confirmado.
