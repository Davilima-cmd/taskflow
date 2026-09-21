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
  }

  /**
   * Emitir evento
   */
  emit(eventName, payload) {
    if (this.enableLogging) {
      this.eventLog.push({
        name: eventName,
        payload,
        timestamp: new Date(),
        listenerCount: this.listenerCount(eventName)
      });
    }

    console.log(
      `📢 [EventBus] ${eventName} | Listeners: ${this.listenerCount(eventName)}`,
      JSON.stringify(payload).substring(0, 100)
    );

    super.emit(eventName, payload);
  }

  /**
   * Registrar listener para evento
   */
  on(eventName, handler) {
    console.log(`👂 [EventBus] Listener registrado: ${eventName}`);
    return super.on(eventName, handler);
  }

  /**
   * Registrar listener que executa uma vez só
   */
  once(eventName, handler) {
    console.log(`👂 [EventBus] Listener one-time: ${eventName}`);
    return super.once(eventName, handler);
  }

  /**
   * Remover listener
   */
  off(eventName, handler) {
    console.log(`🚫 [EventBus] Listener removido: ${eventName}`);
    return super.off(eventName, handler);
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
