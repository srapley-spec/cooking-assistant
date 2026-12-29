/** A pretend phone inside Chromium that passes every face check, as its own tools provide. */
import { test, type Page } from '@playwright/test';

/** Only Chromium has one. In WebKit the same screens are drawn without passkeys. */
export function needsPretendPhone(): void {
  test.skip(({ browserName }) => browserName !== 'chromium', 'Only Chromium has a pretend phone.');
}

export interface PretendPhone {
  passkeys: () => Promise<number>;
  /** From now on the person turns every request down. */
  refuse: () => Promise<void>;
}

export async function pretendPhone(page: Page): Promise<PretendPhone> {
  const tools = await page.context().newCDPSession(page);
  await tools.send('WebAuthn.enable');
  const { authenticatorId } = await tools.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  return {
    passkeys: async () =>
      (await tools.send('WebAuthn.getCredentials', { authenticatorId })).credentials.length,
    refuse: async () => {
      await tools.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: false });
    },
  };
}
