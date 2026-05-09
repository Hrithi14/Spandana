let ioInstance = null;

export function setRealtime(io) {
  ioInstance = io;
}

export function emitRealtime(event, payload) {
  if (ioInstance) ioInstance.emit(event, payload);
}
