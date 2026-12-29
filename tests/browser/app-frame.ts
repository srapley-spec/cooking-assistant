/** Stands in for the iPhone and iPad app around the page: it hears everything, and answers what it is told to. */
import type { Page } from '@playwright/test';

interface FrameMessage {
  method: string;
  params: unknown;
}

/** Call before the page is opened. Answers with what the app has been asked, by the method's name. */
export async function inventFrame(
  page: Page,
  answers: Record<string, unknown> = {},
): Promise<(method: string) => unknown[]> {
  const heard: FrameMessage[] = [];
  await page.exposeFunction('tellFrame', (message: FrameMessage) => {
    heard.push(message);
    return answers[message.method] ?? null;
  });
  await page.addInitScript(
    `const reply = (id) => (result) =>
       result === null || window.__bridge.receive({ v: 1, id, result });
     const postMessage = (m) => void window.tellFrame(m).then(reply(m.id));
     window.webkit = { messageHandlers: { bridge: { postMessage } } };`,
  );
  return (method) => heard.filter((one) => one.method === method).map(({ params }) => params);
}
