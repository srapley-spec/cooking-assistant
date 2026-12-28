/** Lets tests call the Worker through `exports.default` with its real type. */
declare namespace Cloudflare {
  interface GlobalProps {
    mainModule: typeof import('./index.ts');
  }
}
