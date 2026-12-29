import { failed, succeeded, type Outcome } from './types.ts';

export interface ShareHost {
  share?: (data: { title: string; url: string }) => Promise<void>;
  clipboard?: Pick<Clipboard, 'writeText'>;
}

/** A browser and the app's own web view both have this, so there is one version of it. */
export async function share(
  host: ShareHost,
  title: string,
  url: string,
): Promise<Outcome<{ copied: boolean }>> {
  try {
    if (host.share) {
      await host.share({ title, url });
      return succeeded({ copied: false });
    }
    if (!host.clipboard) return failed('unavailable', 'This device cannot send a link.');
    await host.clipboard.writeText(url);
    return succeeded({ copied: true });
  } catch {
    return failed('denied', 'The link was not sent. It still works.');
  }
}
