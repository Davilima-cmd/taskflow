// Hub de WebSockets compartilhado entre modulos
// Permite emitir eventos a rooms especificas de forma segura (multi-tenant)
// REMOVIDO: Broadcast global (wsHub.emit) - causava vazamento entre tenants
let ioInstance = null;

module.exports = {
  setIo(io) {
    ioInstance = io;
  },
  get io() {
    return ioInstance;
  },
  emitToRoom(room, event, payload) {
    if (ioInstance) {
      try {
        ioInstance.to(room).emit(event, payload);
      } catch (err) {
        console.error('[ws.emitToRoom]', err.message);
      }
    }
  },
};