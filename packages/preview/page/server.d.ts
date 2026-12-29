/**
 * The server as the page sees it. The two are checked apart, because a browser and a Worker give
 * different meanings to the same names.
 */
declare module '#server' {
  interface SocketEnd {
    listen: (listener: (arrival: { data?: unknown; code?: number }) => void) => void;
    close: () => void;
  }
  export interface Server {
    fetch: (path: string, init: RequestInit) => Promise<Response>;
    connect: (path: string) => Promise<SocketEnd>;
    codes: { household: string; house: string };
  }
  export function startServer(): Promise<Server>;
}
declare module 'virtual:tokens.css';
declare module 'virtual:catalogue' {
  const catalogue: import('../../site/src/catalogue/catalogue.ts').Catalogue;
  export default catalogue;
}
