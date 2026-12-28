import type { Server } from '#server';
import type { LiveSocket } from '../../site/src/live/live-socket.ts';

const LOST = 1006;

/** Opens a cook's live connection to the server inside the page. */
export const openSocketTo =
  (server: Server) =>
  (path: string): LiveSocket => {
    let isWanted = true;
    let hangUp = (): void => {
      isWanted = false;
    };
    const live: LiveSocket = { onmessage: null, onclose: null, close: () => hangUp() };
    server.connect(path).then(
      (socket) => {
        if (!isWanted) {
          socket.close();
          return;
        }
        hangUp = () => socket.close();
        socket.listen(({ data, code }) => {
          if (code === undefined) live.onmessage?.({ data });
          else live.onclose?.({ code });
        });
      },
      () => live.onclose?.({ code: LOST }),
    );
    return live;
  };
