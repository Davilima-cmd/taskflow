# Operação de loja — PDV de balcão + chat interno

> **Status: isolado, não removido. Decisão pendente para o Davi** (ver
> [Decisão pendente](#decisão-pendente) abaixo).
>
> Passo 9 do plano de realinhamento (`ANALISE-TASKFLOW.md`, seções 4.1 e
> 4.6 e Passo 9 da seção 7). Este documento registra o isolamento; ele não
> muda comportamento e não remove nada.

## O que é a operação de loja

A "operação de loja" é a camada de venda presencial e comunicação interna
que o projeto ganhou por cima do sistema de controle de produção. Ela é
formada por dois módulos do backend:

### PDV de balcão — `server/modules/pdv/`

Venda presencial no balcão. Arquivos: `index.js`, `routes.js`,
`controller.js`, `service.js`, `repository.js`. Montado em `/api/pdv`
(`server/index.js`).

| Rota | O que faz |
|---|---|
| `GET /api/pdv/products` | Produtos do catálogo para a venda |
| `GET /api/pdv/customers` · `POST /api/pdv/customers` | Clientes (lê/escreve `clientes`, o cadastro único da Integração) |
| `GET /api/pdv/sellers` | Vendedores |
| `GET /api/pdv/summary` | Resumo do caixa do dia (pedidos com `source = 'pdv'`) |
| `POST /api/pdv/orders` | Checkout: cria o pedido via `PedidosService.createOrder` (`source: "pdv"`) e emite o evento `pdv_venda_realizada` |
| `POST /api/pdv/orders/:id/pay` | Registra o pagamento: marca o pedido como pago, dá a baixa no financeiro (`FinanceiroService.processaBaixaReceber`) e emite `pdv_pedido_pago` |

Tela: `client/src/pages/Pdv.jsx`.

### Chat interno — `server/modules/chat/`

Comunicação da equipe em tempo real. Arquivos: `index.js`, `routes.js`,
`controller.js`, `service.js`, `repository.js`. Montado em `/api/chat`
(`server/index.js`).

| Rota / evento | O que faz |
|---|---|
| `GET /api/chat/:channel/history` | Histórico do canal (tabela `messages`, restrito à empresa) |
| `DELETE /api/chat/messages/:id` | Apaga mensagem do próprio usuário |
| Socket `chat:message` / `chat:delete` | Transporte em tempo real — **vive em `server/index.js`, não neste módulo** (grava/lê direto na tabela `messages`) |

Tela: `client/src/pages/Chat.jsx`.

## Por que está isolada

A ideia original do sistema é **controle de produção**: pedido de venda →
ordem de produção → doc. saída → entrega (OMS), com autoatendimento pelo
Instagram e um modelo de IA gratuito gerindo as rotinas. Depois da revisão
de 2026-12-09, OMS, IA e autoatendimento foram reclassificados como ideia
original — o que é de fato estranho a ela se resume a estes dois módulos:

- **PDV de balcão**: a ideia original vende por pedido (com reserva de
  estoque, ordem de produção e doc. saída), não por venda presencial de
  balcão. O checkout do PDV cria o pedido pelo mesmo `createOrder` dos
  demais fluxos, mas é um fluxo de venda à parte, sem relação com produção.
- **Chat interno**: comunicação da equipe. Não tem relação com produção,
  entrega ou atendimento ao cliente (o atendimento ao cliente pelo
  Messenger, esse sim, é ideia original — e é outra coisa, ainda não
  implementada).

Isolar — e não remover de imediato — foi a decisão do Passo 9: os dois
módulos continuam funcionando exatamente como estão, mas marcados como
"operação de loja", separados do núcleo de produção, para que a decisão
sobre o destino deles seja explícita e tomada pelo Davi, não pelo código.

## Como ficou o isolamento (Passo 9)

- **Marcação, sem mudança de comportamento.** Todos os arquivos de
  `server/modules/pdv/` e `server/modules/chat/` ganharam um cabeçalho
  `OPERACAO DE LOJA` identificando o módulo como isolado e apontando para
  este documento. Nenhuma rota, URL, regra ou retorno mudou.
- **Montagem inalterada.** As rotas continuam montadas em `server/index.js`
  (`/api/pdv` e `/api/chat`). Uma seção própria na montagem de rotas é
  trabalho do coordenador — este passo não tocou em `server/index.js`.
- **Testes.** `tests/fluxo-operacao-loja.test.js` confere que PDV e chat
  seguem montados, que os arquivos carregam a marcação e que o pedido sem
  campos de chocolate é aceito (ver abaixo).

## Acoplamentos conhecidos (levantados neste passo)

Registrados aqui em vez de desfeitos — desfazê-los é consequência da
decisão pendente, não deste passo.

1. **Nenhum outro módulo importa PDV ou chat.** As únicas referências a
   `modules/pdv` e `modules/chat` no backend são a montagem em
   `server/index.js` e os testes. `PdvService` só é usado pelo próprio
   `PdvController`; `ChatService` só pelo próprio `ChatController`.
2. **O PDV depende do núcleo — o núcleo não depende dele.** O checkout
   chama `PedidosService.createOrder` e o pagamento chama
   `FinanceiroService.processaBaixaReceber`. Remover o PDV não quebra
   pedidos nem financeiro; remover pedidos/financeiro quebra o PDV.
3. **Eventos do PDV sem ouvinte.** O PDV emite `pdv_venda_realizada` (no
   checkout) e `pdv_pedido_pago` (no pagamento), mas
   `server/modules/_eventListeners.js` não tem listener para nenhum dos
   dois — hoje esses eventos não produzem efeito. (O listener que existe é
   o de `pedido_pago`, evento com outro nome, que o PDV não emite.)
4. **O tempo real do chat vive fora do módulo de chat.** Os handlers de
   socket `chat:message` / `chat:delete` estão em `server/index.js` e
   escrevem direto na tabela `messages`, sem passar por
   `ChatRepository.insert`. Remover o chat exige remover também esses
   handlers e a tabela `messages`.
5. **Dados com origem na loja.** Pedidos criados pelo PDV ficam na tabela
   `tasks` com `source = 'pdv'`; mensagens ficam em `messages`. Qualquer
   remoção precisa decidir o destino desses registros.

## Campos de chocolate no pedido

Os campos `sabor`, `tipo_casca`, `qtd_casca` (no pedido) e `cascas` (no
produto) são **especialização do produto, não desvio** — mas o pedido não
deve exigi-los para produtos que não são chocolate.

- **Validador** (`server/modules/pedidos/validator.js`, Passo 9): os três
  campos do pedido são opcionais. Quando informados, são validados
  (`sabor` e `tipo_casca` devem ser texto; `qtd_casca` deve ser inteiro
  maior ou igual a zero); quando ausentes, o pedido passa sem erro.
- **Pendente, fora deste passo:** `server/modules/pedidos/service.js`
  (`createOrder`) ainda aplica os padrões de chocolate quando os campos
  não vêm no payload (`sabor: "Outro"`, `tipo_casca: "Preto"`,
  `qtd_casca: 1`) — ou seja, hoje todo pedido nasce carimbado como
  chocolate mesmo sem os campos. Tirar esses padrões é mudança em
  `pedidos/service.js`, fora da fronteira do Passo 9, e fica para o
  responsável por aquele módulo. O `autoatendimento/service.js` fixa os
  mesmos padrões na criação do pedido público.
- **Regra por tipo de produto:** só dá para exigir os campos quando o
  produto for chocolate depois que o produto tiver o campo `tipo`
  (produzido, matéria-prima, insumo etc.) — que é o Passo 4, ainda em
  andamento. Até lá, a regra é "opcional para todos". `cascas` é campo do
  produto (tabela `products`) e não passa pelo validador do pedido.

## Decisão pendente

**Para o Davi — não é uma decisão técnica.** As duas opções:

### Opção A — Manter isolada como operação de loja

- PDV e chat continuam funcionando como estão, marcados e separados do
  núcleo de produção.
- Implica: o sistema passa a ter oficialmente dois modos — produção +
  entrega (o alvo original) e operação de loja (balcão + chat). O PDV
  segue como um segundo fluxo de venda ao lado do pedido; a manutenção
  (telas `Pdv.jsx`/`Chat.jsx`, rotas, tabela `messages`) continua.
- Implica também: quando o fluxo de produção estiver completo (ordem de
  produção + doc. saída), será preciso decidir como o PDV se relaciona
  com ele — hoje o checkout do PDV cria pedido sem passar por doc. saída.

### Opção B — Remover PDV e chat

- Implica remover: `server/modules/pdv/` e `server/modules/chat/`
  inteiros; as montagens `/api/pdv` e `/api/chat` e os handlers de socket
  de chat em `server/index.js`; as telas `client/src/pages/Pdv.jsx` e
  `Chat.jsx` (e suas rotas em `App.jsx`); a tabela `messages`.
- Implica decidir o destino dos dados: pedidos existentes com
  `source = 'pdv'` (viram pedidos comuns? são mantidos como histórico?) e
  mensagens existentes (apagar junto ou arquivar?).
- Implica perder a venda de balcão: sem PDV, toda venda passa pelo fluxo
  de pedido — o que é coerente com a ideia original, mas muda a operação
  de quem vende no balcão hoje.

**Enquanto a decisão não vem, nada é removido e nada muda de
comportamento.** Quando o Davi decidir, a remoção (Opção B) ou a
consolidação (Opção A) vira um passo próprio, com os arquivos e dados
listados acima como ponto de partida.

## O que este passo NÃO fez

- Não editou `server/index.js` (montagem de rotas e sockets de chat
  intactos), `client/src/App.jsx`, nem nenhuma URL de rota.
- Não tocou em estoque, financeiro, indústria, OMS, IA,
  autoatendimento, autenticação ou permissões.
- Não criou migration nem mudou o banco.
- Não mudou o comportamento do PDV, do chat ou do pedido — só a marcação,
  a documentação e a validação opcional dos campos de chocolate.
