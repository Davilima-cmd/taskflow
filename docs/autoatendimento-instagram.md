# Autoatendimento pelo Instagram — processo manual (passo 8)

> Estado: **manual no início**. O catálogo público (`/pedir`) já existe e
> o pedido do cliente já passa pelo fluxo normal (reserva + ordem de
> produção + doc. saída na validação do comprovante). O que este documento
> descreve é só a camada Instagram/Messenger por cima dele. A integração
> via API da Meta (postagem automática, leitura de DMs) fica para depois —
> não há app, token ou credencial criados neste passo.

## 1. O que configurar no sistema (uma vez)

As URLs do Instagram e do Messenger são **configuráveis e vazias por
padrão** — nenhum endereço real é inventado no código. Elas vivem na
tabela `settings` (mesmo mecanismo do `pix_qr` e do
`payment_instructions`), uma linha por chave, na empresa correta:

| Chave (`settings.key`) | Conteúdo | Exemplo de formato |
|---|---|---|
| `instagram_url` | URL do perfil da loja no Instagram | `https://www.instagram.com/<perfil-da-loja>/` |
| `messenger_url` | URL para abrir a conversa no Messenger | `https://m.me/<pagina-ou-usuario>` |

Enquanto as chaves não existirem (ou estiverem vazias), a página `/pedir`
simplesmente **não exibe** os links "Ver no Instagram" e "Falar no
Messenger". Depois de configurar, os links aparecem no topo do catálogo
sem precisar de deploy.

> Atenção: use o endereço real do perfil/página da loja. Não copie URLs
> de exemplo da internet — o link tem que levar o cliente ao perfil
> certo, senão o pedido vai parar no lugar errado.

## 2. Rotina diária (manual, ~5 minutos)

Todo dia, no mesmo horário (de preferência antes do horário de pico de
pedidos):

1. **Abra o Instagram** no celular da loja e crie um story novo.
2. **Foto/vídeo do dia:** o produto em destaque (o que tem pronta entrega
   ou o que precisa girar). Uma foto real do produto vende mais que arte
   pronta.
3. **Link do catálogo:** use o adesivo de link do story apontando para a
   URL pública do catálogo — a mesma URL da página `/pedir` publicada
   (ex.: `https://<dominio-da-loja>/pedir`). O cliente toca no link, monta
   o pedido no catálogo, paga por PIX e envia o comprovante por lá mesmo.
4. **Texto do story** (troque o produto e o preço todo dia):
   - `Cardápio de hoje no link 👆 — <produto> por R$ <preço>. Pedido direto pelo catálogo, sem fila.`
   - `Chegou <produto>! Peça pelo link 👆 e pague por PIX.`
   - `Últimas unidades de <produto> hoje — link no story 👆.`
5. **Fixe nos destaques** um story permanente chamado "Pedir" com o link
   do catálogo, para quem chegar ao perfil fora do horário do story do dia
   (stories somem em 24h; o destaque não).
6. **Responda quem chamar no Messenger/DM:** o link "Falar no Messenger"
   da página `/pedir` leva o cliente para a conversa. Atendimento por
   mensagem é manual: responda com o link do catálogo quando a dúvida for
   "como peço?", e com o número do pedido quando for "como está meu
   pedido?" (o cliente acompanha em `/pedir`, seção "Acompanhar meu
   pedido", com número do pedido + telefone).

## 3. Como medir se está funcionando

Sem API da Meta, a medição é indireta — mas dá para medir:

- **Pedidos com origem autoatendimento:** todo pedido feito pelo catálogo
  nasce com `source = 'autoatendimento'`. Compare a quantidade de pedidos
  dessa origem por dia/semana com os dias em que o story foi postado.
  Se o story do dia não foi postado, o número deveria cair — é o sinal de
  que o story está trazendo pedido.
- **Alcance do story:** o próprio Instagram mostra visualizações e toques
  no link do story (métricas do story, no app). Anote 1x por semana:
  visualizações, toques no link, pedidos do dia.
- **Perguntas no Messenger:** conte quantas conversas começam com dúvida
  de pedido por semana. Se muita gente pergunta "como peço?", o texto do
  story ou o link do catálogo precisa ficar mais claro.

Meta simples para o primeiro mês: **postar o story todos os dias úteis**
e anotar os três números acima 1x por semana. Só com esse histórico dá
para decidir se vale automatizar.

## 4. O que fica para depois (não neste passo)

- **Postagem automática via API da Meta:** exige criar um app na Meta for
  Developers, conectar a conta do Instagram (perfil profissional) e a
  Página do Facebook, pedir as permissões `instagram_basic` /
  `pages_manage_posts` e guardar um token de longa duração no servidor.
  Decisão do Davi antes de começar: vale o trabalho só se a rotina manual
  provar que o story traz pedido.
- **Atendimento por mensagem dentro do sistema:** ler e responder DMs do
  Messenger/Instagram pelo ERP (webhook da Meta + caixa de entrada).
  Hoje o atendimento é no app do Instagram/Messenger.
- **Pagamento processado (gateway):** o fechamento estilo Mercado Livre
  dentro do catálogo — confirmação automática do pagamento, sem
  comprovante manual — exige escolher um provedor (ex.: Mercado Pago,
  Stripe, PagSeguro) e implementar o checkout dele. Sem gateway, o PIX +
  comprovante + validação humana continua sendo o pagamento do
  autoatendimento. Ver relatório do passo 8.

## 5. Resumo do fluxo completo (cliente)

```
Instagram (story com link) → /pedir (catálogo) → pedido (reserva +
ordem de produção) → PIX + comprovante → operador autoriza →
doc. saída (reserva → saída, nasce o título) + recebimento (PAGO) →
cliente acompanha em /pedir (número + telefone)
```
