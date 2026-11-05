# 🚀 Novas Implementações e Melhorias Sugeridas

Este documento consolida sugestões de novas implementações e melhorias para o TaskFlow ERP, baseadas na análise dos arquivos .md do projeto.

---

## 1. Módulo Estoque — Event-Sourcing (Próximo passo imediato)

### 1.1 Nova Estrutura de Tabelas

Criar migration `003-estoque-event-sourcing.sql`:

```sql
-- Tabela de armazéns
CREATE TABLE armazens (
  id INT PRIMARY KEY IDENTITY(1,1),
  nome VARCHAR(255) NOT NULL,
  descricao VARCHAR(500),
  endereco VARCHAR(500),
  company_id BIGINT NOT NULL,
  deleted_at DATETIME NULL,
  created_at DATETIME DEFAULT GETDATE(),
  updated_at DATETIME DEFAULT GETDATE(),
  FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
);
CREATE INDEX idx_armazens_company ON armazens(company_id);

-- Movimentos de estoque (imutável, event-sourcing)
CREATE TABLE movimentos_estoque (
  id INT PRIMARY KEY IDENTITY(1,1),
  produto_id INT NOT NULL,
  armazem_id INT NOT NULL,
  tipo VARCHAR(20) NOT NULL, -- 'entrada', 'saida', 'reserva', 'cancelamento', 'ajuste'
  quantidade DECIMAL(18,4) NOT NULL,
  preco_unitario DECIMAL(18,4),
  documento_referencia_id INT,
  documento_referencia_tipo VARCHAR(50),
  empresa_id BIGINT NOT NULL,
  data_movimento DATETIME DEFAULT GETDATE(),
  usuario_id INT,
  observacao VARCHAR(500),
  created_at DATETIME DEFAULT GETDATE(),
  deleted_at DATETIME NULL,
  FOREIGN KEY (empresa_id) REFERENCES companies(id) ON DELETE CASCADE,
  FOREIGN KEY (produto_id) REFERENCES products(id),
  FOREIGN KEY (armazem_id) REFERENCES armazens(id)
);
CREATE INDEX idx_movimentos_produto ON movimentos_estoque(produto_id, deleted_at);
CREATE INDEX idx_movimentos_empresa ON movimentos_estoque(empresa_id, deleted_at);

-- Saldo derivado (view materializada ou tabela de cache)
CREATE TABLE saldos_estoque (
  id INT PRIMARY KEY IDENTITY(1,1),
  produto_id INT NOT NULL,
  armazem_id INT NOT NULL,
  quantidade_disponivel DECIMAL(18,4) DEFAULT 0,
  quantidade_reservada DECIMAL(18,4) DEFAULT 0,
  quantidade_fisica DECIMAL(18,4) DEFAULT 0,
  empresa_id BIGINT NOT NULL,
  updated_at DATETIME DEFAULT GETDATE(),
  deleted_at DATETIME NULL,
  FOREIGN KEY (empresa_id) REFERENCES companies(id) ON DELETE CASCADE,
  FOREIGN KEY (produto_id) REFERENCES products(id),
  FOREIGN KEY (armazem_id) REFERENCES armazens(id),
  CONSTRAINT uq_saldo_produto_armazem UNIQUE (produto_id, armazem_id, empresa_id)
);
CREATE INDEX idx_saldos_empresa ON saldos_estoque(empresa_id);
```

### 1.2 Service de Estoque com Event-Sourcing

Criar `server/modules/estoque/service.js`:

```javascript
class EstoqueService {
  async registrarEntrada({ produto_id, armazem_id, quantidade, preco_unitario, empresa_id, documento_referencia_id, usuario_id }) {
    const movimento = await movimentoRepository.create({
      tipo: 'entrada',
      produto_id,
      armazem_id,
      quantidade,
      preco_unitario,
      empresa_id,
      documento_referencia_id,
      usuario_id,
    });

    await this._atualizarSaldo(produto_id, armazem_id, empresa_id, quantidade);

    eventBus.emit('estoque_entrada_registrada', {
      movimento_id: movimento.id,
      produto_id,
      armazem_id,
      quantidade,
      empresa_id,
    });

    return movimento;
  }

  async registrarSaida({ produto_id, armazem_id, quantidade, empresa_id, usuario_id, documento_referencia_id }) {
    const saldo = await saldoRepository.getByProdutoAndArmazem(produto_id, armazem_id, empresa_id);

    if (saldo.quantidade_disponivel < quantidade) {
      throw new Error('Estoque insuficiente');
    }

    const movimento = await movimentoRepository.create({
      tipo: 'saida',
      produto_id,
      armazem_id,
      quantidade: -quantidade,
      empresa_id,
      usuario_id,
      documento_referencia_id,
    });

    await this._atualizarSaldo(produto_id, armazem_id, empresa_id, -quantidade);

    eventBus.emit('estoque_saida_registrada', {
      movimento_id: movimento.id,
      produto_id,
      armazem_id,
      quantidade,
      empresa_id,
    });

    return movimento;
  }

  async reservar({ produto_id, armazem_id, quantidade, empresa_id, usuario_id, pedido_id }) {
    const saldo = await saldoRepository.getByProdutoAndArmazem(produto_id, armazem_id, empresa_id);

    if (saldo.quantidade_disponivel < quantidade) {
      throw new Error('Estoque insuficiente para reserva');
    }

    const movimento = await movimentoRepository.create({
      tipo: 'reserva',
      produto_id,
      armazem_id,
      quantidade,
      empresa_id,
      usuario_id,
      documento_referencia_id: pedido_id,
      documento_referencia_tipo: 'pedido',
    });

    await this._atualizarSaldoReserva(produto_id, armazem_id, empresa_id, quantidade);

    return movimento;
  }

  async cancelarReserva({ movimento_id, empresa_id, usuario_id }) {
    const movimento = await movimentoRepository.getById(movimento_id, empresa_id);

    if (movimento.tipo !== 'reserva') {
      throw new Error('Apenas reservas podem ser canceladas');
    }

    await movimentoRepository.update(movimento_id, {
      tipo: 'cancelamento',
      quantidade: -movimento.quantidade,
    });

    await this._atualizarSaldoReserva(movimento.produto_id, movimento.armazem_id, empresa_id, -movimento.quantidade);

    eventBus.emit('estoque_reserva_cancelada', {
      movimento_id,
      produto_id: movimento.produto_id,
      empresa_id,
    });

    return movimento;
  }

  async _atualizarSaldo(produto_id, armazem_id, empresa_id, quantidade) {
    const saldo = await saldoRepository.getByProdutoAndArmazem(produto_id, armazem_id, empresa_id);

    if (!saldo) {
      await saldoRepository.create({
        produto_id,
        armazem_id,
        empresa_id,
        quantidade_fisica: quantidade,
        quantidade_disponivel: quantidade,
      });
    } else {
      await saldoRepository.update(saldo.id, {
        quantidade_fisica: saldo.quantidade_fisica + quantidade,
        quantidade_disponivel: saldo.quantidade_disponivel + quantidade,
        updated_at: new Date(),
      });
    }
  }

  async _atualizarSaldoReserva(produto_id, armazem_id, empresa_id, quantidadeReserva) {
    const saldo = await saldoRepository.getByProdutoAndArmazem(produto_id, armazem_id, empresa_id);

    if (saldo) {
      await saldoRepository.update(saldo.id, {
        quantidade_reservada: saldo.quantidade_reservada + quantidadeReserva,
        quantidade_disponivel: saldo.quantidade_disponivel - quantidadeReserva,
        updated_at: new Date(),
      });
    }
  }
}

module.exports = new EstoqueService();
```

---

## 2. Módulo Compras — State Machine + Alçada

### 2.1 State Machine de Compras

Criar `server/modules/compras/stateMachine.js`:

```javascript
const TRANSICOES_VALIDAS = {
  DRAFT: ['PENDING_APPROVAL', 'ERROR'],
  PENDING_APPROVAL: ['APPROVED', 'REJECTED'],
  APPROVED: ['ORDERED'],
  ORDERED: ['RECEIVED'],
  RECEIVED: ['INVOICED'],
  INVOICED: ['CLOSED'],
};

class CompraStateMachine {
  static podeTransicionar(statusAtual, novoStatus) {
    const permitidos = TRANSICOES_VALIDAS[statusAtual];
    return permitidos && permitidos.includes(novoStatus);
  }

  static async transicionar(compra, novoStatus, usuarioId) {
    if (!this.podeTransicionar(compra.status, novoStatus)) {
      throw new Error(`Transição inválida: ${compra.status} → ${novoStatus}`);
    }

    await compraRepository.update(compra.id, {
      status: novoStatus,
      updated_at: new Date(),
      updated_by: usuarioId,
    });

    eventBus.emit(`compra_status_alterado`, {
      compra_id: compra.id,
      status_anterior: compra.status,
      status_novo: novoStatus,
      usuario_id: usuarioId,
      company_id: compra.company_id,
    });

    return { ...compra, status: novoStatus };
  }
}

module.exports = CompraStateMachine;
```

### 2.2 Motor de Alçada

Criar `server/modules/infraestrutura/approval/alca.js`:

```javascript
class AlcaCompra {
  static async verificarAlca({ valor, empresa_id, solicitante_role }) {
    const regras = [
      { maxValor: 5000, papel_minimo: 'GERENTE' },
      { maxValor: 50000, papel_minimo: 'ADMIN' },
      { maxValor: Infinity, papel_minimo: 'DIRETORIA' },
    ];

    const hierarquia = { VENDEDOR: 1, GERENTE: 2, ADMIN: 3, DIRETORIA: 4 };
    const nivelSolicitante = hierarquia[solicitante_role] || 0;

    const regra = regras.find(r => valor <= r.maxValor);
    if (!regra) return { requerAprovacao: false };

    const nivelRequerido = hierarquia[regra.papel_minimo];
    const requerAprovacao = nivelSolicitante < nivelRequerido;

    if (!requerAprovacao) {
      return { requerAprovacao: false, aprovacaoAutomatica: true };
    }

    const aprovadores = await db.query(
      `SELECT id, name, email FROM users
       WHERE company_id = $1
       AND role IN ('${regra.papel_minimo}', 'DIRETORIA')
       AND deleted_at IS NULL`,
      [empresa_id]
    );

    return {
      requerAprovacao: true,
      nivelRequerido: regra.papel_minimo,
      aprovadores: aprovadores.rows,
    };
  }
}

module.exports = AlcaCompra;
```

---

## 3. Melhorias de Segurança (P2.7, P2.8)

### 3.1 Helmet.js

Instalar e configurar em `server/index.js`:

```bash
npm install helmet
```

```javascript
const helmet = require('helmet');
app.use(helmet());
app.use(helmet.contentSecurityPolicy({
  directives: {
    defaultSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'"],
    scriptSrc: ["'self'"],
    imgSrc: ["'self'", "data:"],
  },
}));
```

### 3.2 Limitação de Tamanho de Payload

```javascript
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));
```

---

## 4. Otimização do Bundle Frontend (P2.4)

### 4.1 Code-splitting por rota

Em `client/src/App.jsx`:

```javascript
import { lazy, Suspense } from 'react';

const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Chat = lazy(() => import('./pages/Chat.jsx'));
const Board = lazy(() => import('./pages/Board.jsx'));
const Catalogo = lazy(() => import('./pages/Catalogo.jsx'));
const Financeiro = lazy(() => import('./pages/Financeiro.jsx'));
const Pedidos = lazy(() => import('./pages/Pedidos.jsx'));

// Wrap rotas com Suspense
<Suspense fallback={<Loading />}>
  <Routes>
    <Route path="/" element={<Dashboard />} />
    <Route path="/chat" element={<Chat />} />
    {/* etc */}
  </Routes>
</Suspense>
```

### 4.2 Lazy import do exceljs

```javascript
const exportarExcel = async (dados) => {
  const { Workbook } = await import('exceljs');
  const wb = new Workbook();
  // ...
};
```

---

## 5. Documentação do Protocolo de Chat (P2.5)

Criar `CHAT_PROTOCOL.md`:

```markdown
# Protocolo de Chat — REST vs WebSocket

## Quando usar REST
- Histórico inicial: GET /api/chat/history
- Paginação e busca de mensagens
- Sincronização após reconexão

## Quando usar WebSocket
- Stream de novos eventos em tempo real
- chat:send — enviar mensagem
- chat:delete — deletar mensagem

## Reconciliação
Ao reconectar:
1. Fetch últimos 30s via REST
2. Subscribe no WebSocket para novos eventos

## Exemplos de código cliente
- React hooks para chat
- Gerenciamento de reconexão
- Estratégia de caching
```

---

## 6. Testes E2E para Autoatendimento (P2.6)

Criar `tests/e2e/autoatendimento.spec.js` (Playwright):

```javascript
const { test, expect } = require('@playwright/test');

test('fluxo completo de autoatendimento', async ({ page }) => {
  await page.goto('/autoatendimento');
  await page.click('[data-testid="produto-1"]');
  await expect(page.locator('[data-testid="total"]')).toContain('R$');
  await page.click('[data-testid="adicionar-carrinho"]');
  await page.fill('[name="customerName"]', 'Cliente Teste');
  await page.click('[data-testid="submeter-pedido"]');
  await expect(page.locator('[data-testid="numero-pedido"]')).toBeVisible();
});
```

---

## 7. Melhorias no Módulo Integração

### 7.1 Especialização Cliente (tipo=CLIENTE)

Criar `grupo_cliente` com campos específicos:
- `cpf_cnpj`
- `data_nascimento`
- `tipo_pessoa` (FÍSICA/JURÍDICA)

### 7.2 Especialização Transportadora

Criar `grupo_transportadora` com campos:
- `placa_veiculo`
- `motorista_responsavel`
- `frete_padrao`

---

## 8. Dashboard com KPIs Agregados

Criar endpoint `GET /api/dashboard/kpis`:

```javascript
{
  faturamento_mes: 15000.00,
  pedidos_pendentes: 25,
  estoque_baixo: 12,
  contas_a_receber: 8000.00,
  contas_a_pagar: 5000.00,
  vendas_por_dia: [{ data: '2026-10-20', valor: 1200 }],
  produtos_mais_vendidos: [...]
}
```

---

## 9. Fluxo Reserva → Baixa (Bloco 1)

Implementar no `estoque/domain.js`:

1. Criar pedido → movimento tipo `reserva`
2. Faturar → converter reserva em `saida`
3. Cancelar/devolver → reverter reserva
4. Publicar via EventBus para dashboard/auditoria

---

## Resumo de Prioridades

| Prioridade | Item | Esforço | Impacto |
|------------|------|---------|---------|
| P0 | Módulo Estoque (event-sourcing) | 2 semanas | Alto |
| P0 | Helmet.js + Request limits | 1 dia | Médio |
| P0 | Otimização bundle frontend | 3 dias | Médio |
| P1 | Módulo Compras (state machine + alçada) | 2 semanas | Alto |
| P1 | Testes E2E autoatendimento | 1 semana | Alto |
| P2 | Documentação protocolo chat | 2 dias | Baixo |
| P2 | Dashboard KPIs | 3 dias | Médio |
| P3 | Especializações Cliente/Transportadora | 2 dias | Baixo |

---

## Próximos Passos Imediatos

1. Iniciar Módulo Estoque (Semana 3)
2. Implementar Helmet.js e request limits (segurança)
3. Iniciar otimização do bundle frontend
4. Criar documentação CHAT_PROTOCOL.md