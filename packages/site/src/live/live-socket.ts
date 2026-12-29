/** The little of a WebSocket that the live connection uses, so tests can stand in for one. */
export interface LiveSocket {
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code: number }) => void) | null;
  close: () => void;
}

export function openLiveSocket(path: string): LiveSocket {
  const socket = new WebSocket(path);
  const live: LiveSocket = { onmessage: null, onclose: null, close: () => socket.close() };
  socket.onmessage = ({ data }) => live.onmessage?.({ data: data as unknown });
  socket.onclose = ({ code }) => live.onclose?.({ code });
  return live;
}
