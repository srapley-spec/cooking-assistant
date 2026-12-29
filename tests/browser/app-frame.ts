/** Stands in for the iPhone and iPad app around the page: it hears everything and answers nothing. */
import type { Page } from '@playwright/test';

interface FrameMessage {
  method: string;
  params: unknown;
}

/** Call before the page is opened. Answers with what the app has been asked, by the method's name. */
export async function inventFrame(page: Page): Promise<(method: string) => unknown[]> {
  const heard: FrameMessage[] = [];
  await page.exposeFunction('tellFrame', (message: FrameMessage) => void heard.push(message));
  await page.addInitScript(
    'window.webkit = { messageHandlers: { bridge: { postMessage: (m) => window.tellFrame(m) } } };',
  );
  return (method) => heard.filter((one) => one.method === method).map(({ params }) => params);
}
