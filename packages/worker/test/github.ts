import { fakeOutside } from './app.ts';
import { FakeGitHub } from './fake-github.ts';

export { FakeGitHub, inventedFiles } from './fake-github.ts';

/** Puts a fake GitHub in the outside world, with whatever else a test needs out there. */
export async function fakeGitHub(
  files?: Record<string, string>,
  elsewhere?: (request: Request) => Response,
) {
  const github = await FakeGitHub.with(files);
  const outside = fakeOutside(
    async (_, request) => (await github.answer(request)) ?? elsewhere?.(request) ?? new Response(),
  );
  return Object.assign(github, { sent: outside.sent });
}
