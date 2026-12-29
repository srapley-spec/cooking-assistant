/** The model turned a request away before starting an answer, so it cost nothing. */
export class NotStarted extends Error {
  override name = 'NotStarted';
}
