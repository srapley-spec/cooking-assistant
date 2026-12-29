/** The page where a person lets their assistant in. Plain HTML: it must work in any browser. */
import type { ConsentDescription } from '@cloudflare/workers-oauth-provider';
import { PEOPLE, SHARED } from '../api/shapes.ts';

/** Everything about the client is chosen by whoever is asking, so none of it is trusted. */
const escape = (value: string) =>
  value.replaceAll(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

const page = (title: string, body: string) => `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<h1>${escape(title)}</h1>
${body}
</html>`;

export function consentPage(details: ConsentDescription, handle: string): string {
  const people = PEOPLE.filter((person) => person !== SHARED)
    .map((person) => `<option>${escape(person)}</option>`)
    .join('');
  const publisher = details.clientDomain
    ? `It is published by <strong>${escape(details.clientDomain)}</strong>.`
    : 'Its name has not been checked.';
  const warning = details.redirectIsLoopback
    ? '<p><strong>This sends access to an app on this computer.</strong> Go on only if you just started this yourself.</p>'
    : '';
  return page(
    `Let ${details.clientName} help you cook?`,
    `<p>${publisher} Access goes to <strong>${escape(details.redirectHost)}</strong>.</p>
${warning}
<p>It will be able to read your recipes, your kitchen list and the cook in progress. When you ask, it
can start timers, mark steps and move the schedule, and you can undo each of these in the app.
Anything it suggests keeping waits in the app for your yes.</p>
<form method="post">
<input type="hidden" name="handle" value="${escape(handle)}">
<p><label>Who are you? <select name="person">${people}</select></label></p>
<p><label>Household code <input name="code" type="password" autocomplete="off"></label></p>
<p><button name="decision" value="allow">Allow</button>
<button name="decision" value="deny">Do not allow</button></p>
</form>`,
  );
}

export function problemPage(message: string): string {
  return page('That did not work', `<p>${escape(message)}</p><p>Go back and try again.</p>`);
}
