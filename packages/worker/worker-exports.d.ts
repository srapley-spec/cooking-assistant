/** Lets tests reach the Worker through `cloudflare:workers` with its real types. */
/// <reference types="vite/client" />
declare namespace Cloudflare {
  interface GlobalProps {
    mainModule: typeof import('./index.ts');
  }
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type -- joins two declarations
  interface Env extends WorkerEnv {}
}
type WorkerEnv = import('./env.ts').Env;
