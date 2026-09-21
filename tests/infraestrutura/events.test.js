/**
 * Tests: Event Bus
 */

const test = require('node:test');
const assert = require('node:assert');
const eventBus = require('../../server/modules/_events');

test('EventBus - emit e on', async (t) => {
  await t.test('should emit and receive events', async (t) => {
    return new Promise((resolve) => {
      eventBus.once('test_event', (payload) => {
        assert.strictEqual(payload.message, 'Hello');
        resolve();
      });

      eventBus.emit('test_event', { message: 'Hello' });
    });
  });

  await t.test('should support multiple listeners', async (t) => {
    return new Promise((resolve) => {
      let count = 0;

      const checkDone = () => {
        count++;
        if (count === 2) {
          resolve();
        }
      };

      eventBus.once('multi_listener', checkDone);
      eventBus.once('multi_listener', checkDone);

      eventBus.emit('multi_listener', {});
    });
  });

  await t.test('should handle complex payloads', async (t) => {
    return new Promise((resolve) => {
      const payload = {
        id: 123,
        name: 'Solicitação',
        items: [
          { productId: 1, qty: 10 },
          { productId: 2, qty: 5 }
        ],
        metadata: { source: 'api', user: 'admin' }
      };

      eventBus.once('complex_event', (received) => {
        assert.strictEqual(received.id, 123);
        assert.strictEqual(received.items.length, 2);
        assert.strictEqual(received.metadata.source, 'api');
        resolve();
      });

      eventBus.emit('complex_event', payload);
    });
  });
});

test('EventBus - once', async (t) => {
  await t.test('should only fire once', () => {
    eventBus.removeAllListeners('one_time_event');
    
    let count = 0;

    eventBus.once('one_time_event', () => {
      count++;
    });

    eventBus.emit('one_time_event', {});
    eventBus.emit('one_time_event', {});
    eventBus.emit('one_time_event', {});

    assert.strictEqual(count, 1);
  });
});

test('EventBus - off', async (t) => {
  await t.test('should remove listener', () => {
    eventBus.removeAllListeners('remove_test');
    
    let count = 0;
    const handler = () => { count++; };

    eventBus.on('remove_test', handler);
    eventBus.emit('remove_test', {});
    
    eventBus.off('remove_test', handler);
    eventBus.emit('remove_test', {});

    assert.strictEqual(count, 1);
  });
});

test('EventBus - listActiveEvents', async (t) => {
  await t.test('should list active event listeners', () => {
    eventBus.removeAllListeners();
    
    eventBus.on('event_1', () => {});
    eventBus.on('event_1', () => {});
    eventBus.on('event_2', () => {});

    const active = eventBus.listActiveEvents();
    assert.strictEqual(active['event_1'], 2);
    assert.strictEqual(active['event_2'], 1);
  });
});

test('EventBus - Real-world scenario', async (t) => {
  await t.test('should handle document_entrada_recebido flow', async (t) => {
    return new Promise((resolve) => {
      eventBus.removeAllListeners('documento_entrada_recebido');
      
      const estoque = {};
      const financeiro = {};

      // Estoque escuta evento
      eventBus.on('documento_entrada_recebido', (payload) => {
        estoque.movimento = {
          tipo: 'entrada',
          produto_id: payload.produto_id,
          quantidade: payload.quantidade
        };
      });

      // Financeiro escuta evento
      eventBus.on('documento_entrada_recebido', (payload) => {
        financeiro.contas = {
          tipo: 'a_pagar',
          fornecedor_id: payload.fornecedor_id,
          valor: payload.valor_total
        };
      });

      // Compras emite evento
      const docPayload = {
        doc_id: 1,
        fornecedor_id: 5,
        produto_id: 10,
        quantidade: 100,
        valor_total: 1000,
        empresa_id: 1
      };

      eventBus.emit('documento_entrada_recebido', docPayload);

      // Verificar que ambos os módulos receberam
      setTimeout(() => {
        assert.strictEqual(estoque.movimento.produto_id, 10);
        assert.strictEqual(financeiro.contas.fornecedor_id, 5);
        resolve();
      }, 10);
    });
  });
});
