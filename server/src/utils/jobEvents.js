const { EventEmitter } = require('events');

const emitter = new EventEmitter();
emitter.setMaxListeners(200);

const channelForTicket = (ticketId) => `ticket:${String(ticketId || '').trim().toUpperCase()}`;

const emitTicketUpdate = (ticketId, payload = {}) => {
  const channel = channelForTicket(ticketId);
  emitter.emit(channel, {
    ticketId: String(ticketId || '').trim().toUpperCase(),
    timestamp: new Date().toISOString(),
    ...payload,
  });
};

const subscribeTicketUpdates = (ticketId, listener) => {
  const channel = channelForTicket(ticketId);
  emitter.on(channel, listener);
  return () => {
    emitter.off(channel, listener);
  };
};

module.exports = {
  emitTicketUpdate,
  subscribeTicketUpdates,
};
