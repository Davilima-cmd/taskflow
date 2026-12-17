const test = require('node:test');
const assert = require('node:assert/strict');
const wsHub = require('../server/modules/_ws');

test('hub emite somente na sala solicitada, sem broadcast global', () => {
  const calls = [];
  const io = {
    emit() { throw new Error('broadcast global proibido'); },
    to(room) {
      calls.push({ type: 'to', room });
      return { emit(event, payload) { calls.push({ type: 'emit', room, event, payload }); } };
    },
  };
  try {
    wsHub.setIo(io);
    wsHub.emitToRoom('company:1:chat:geral', 'chat:message', { id: 33 });
    assert.deepEqual(calls, [
      { type: 'to', room: 'company:1:chat:geral' },
      { type: 'emit', room: 'company:1:chat:geral', event: 'chat:message', payload: { id: 33 } },
    ]);
    assert.equal(typeof wsHub.emit, 'undefined');
  } finally { wsHub.setIo(null); }
});

test('hub não tenta emitir quando o websocket está desconectado', () => {
  wsHub.setIo(null);
  assert.doesNotThrow(() => wsHub.emitToRoom('company:1:oms', 'oms:update', { id: 1 }));
});

test('eventos para empresas diferentes mantêm destinos distintos', () => {
  const delivered = [];
  try {
    wsHub.setIo({ to(room) { return { emit(event, payload) { delivered.push({ room, event, payload }); } }; } });
    wsHub.emitToRoom('company:1:oms', 'oms:update', { id: 1 });
    wsHub.emitToRoom('company:2:oms', 'oms:update', { id: 2 });
    assert.deepEqual(delivered.map(x => x.room), ['company:1:oms', 'company:2:oms']);
    assert.notEqual(delivered[0].room, delivered[1].room);
  } finally { wsHub.setIo(null); }
});
