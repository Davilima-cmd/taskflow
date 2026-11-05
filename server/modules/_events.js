/**
 * Event Bus
 * Sistema centralizado de pub/sub para comunicação entre módulos
 *
 * Uso:
 * - EMITIR: eventBus.emit('evento_nome', payload)
 * - ESCUTAR: eventBus.on('evento_nome', handler)
 */

const EventEmitter = require('events');

class EventBus extends EventEmitter {
  constructor() {
    super();
    this.setMaxListeners(100);
    this.eventLog = [];
    this.enableLogging = process.env.EVENT_BUS_LOG === 'true';
    this._wrappedHandlers = new Map();
  }

  /**
   * Emitir evento (síncrono; erros de listener não quebram o emissor)
   */
  emit(eventName, payload) {
    if (this.enableLogging) {
      this.eventLog.push({
        name: eventName,
        payload,
        timestamp: new Date(),
        listenerCount: this.listenerCount(eventName),
      });
    }

    console.log(
      `📢 [EventBus] ${eventName} | Listeners: ${this.listenerCount(eventName)}`,
      JSON.stringify(payload).substring(0, 100),
    );

    try {
      super.emit(eventName, payload);
    } catch (err) {
      console.error(`[EventBus] Erro no listener do evento '${eventName}':`, err.message);
    }
  }

  /**
   * Registrar listener para evento
   */
  on(eventName, handler) {
    console.log(`👂 [EventBus] Listener registrado: ${eventName}`);
    const wrapped = this._wrapHandler(handler);
    this._wrappedHandlers.set(handler, wrapped);
    return super.on(eventName, wrapped);
  }

  /**
   * Registrar listener que executa uma vez só
   */
  once(eventName, handler) {
    console.log(`👂 [EventBus] Listener one-time: ${eventName}`);
    const wrapped = this._wrapHandler(handler);
    this._wrappedHandlers.set(handler, wrapped);
    return super.once(eventName, wrapped);
  }

  /**
   * Wrapper que captura erros assíncronos em listeners
   */
  _wrapHandler(handler) {
    return (payload) => {
      try {
        const result = handler(payload);
        if (result && typeof result.then === 'function') {
          result.catch((err) => {
            console.error('[EventBus] Erro assíncrono em listener:', err.message);
          });
        }
      } catch (err) {
        console.error('[EventBus] Erro síncrono em listener:', err.message);
      }
    };
  }

  /**
   * Remover listener
   */
  off(eventName, handler) {
    console.log(`🚫 [EventBus] Listener removido: ${eventName}`);
    const wrapped = this._wrappedHandlers.get(handler) || handler;
    this._wrappedHandlers.delete(handler);
    return super.off(eventName, wrapped);
  }

  /**
   * Obter log de eventos (para debugging)
   */
  getEventLog(limit = 100) {
    return this.eventLog.slice(-limit);
  }

  /**
   * Limpar log de eventos
   */
  clearEventLog() {
    this.eventLog = [];
  }

  /**
   * Listar eventos com listeners ativos
   */
  listActiveEvents() {
    const events = {};
    this.eventNames().forEach(eventName => {
      events[eventName] = this.listenerCount(eventName);
    });
    return events;
  }
}

// Exportar singleton
module.exports = new EventBus();
