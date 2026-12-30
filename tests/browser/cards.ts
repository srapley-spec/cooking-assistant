/** The recipes shown as cards, for the tests that turn them. */
import { expect, type Page } from '@playwright/test';

/** Opens the choices the switch is among, if they are put away. */
export async function openFilter(page: Page) {
  const filter = page.getByRole('button', { name: /^(Filter|Done)$/ });
  await expect(filter).toBeVisible();
  if ((await filter.getAttribute('aria-expanded')) === 'false') await filter.click();
}

export const cards = (page: Page) => page.getByRole('region', { name: 'Recipes as cards' });
export const place = (page: Page) => cards(page).getByRole('status');
export const TRACK = '.carousel__track';
export const track = (page: Page) => cards(page).locator(TRACK);
/** A swipe: the track is moved by part of its width and left to come to rest. */
export const swipe = (page: Page, widths: number) =>
  page.evaluate(
    `(() => {
      const element = document.querySelector('${TRACK}');
      element.scrollBy({ left: element.clientWidth * ${widths} });
    })()`,
  );
/** What a finger does to the track besides move it. */
export const finger = (page: Page, event: 'touchstart' | 'touchend') =>
  page.evaluate(
    `document.querySelector('${TRACK}').dispatchEvent(new Event('${event}', { bubbles: true }))`,
  );
/** Measured on the page: how the track and the card looked at sit. */
export interface Fit {
  /** How far the card's middle is from the track's. */
  offCentre: number;
  trackHeight: number;
  cardHeight: number;
  /** Where the top of the carousel is on the screen. */
  top: number;
}
export const fit = (page: Page): Promise<Fit> =>
  page.evaluate(
    `(() => {
      const track = document.querySelector('${TRACK}');
      const card = track.querySelector(':scope > :not([inert])');
      const [outer, inner] = [track, card].map((element) => element.getBoundingClientRect());
      return {
        offCentre: Math.abs(outer.left + outer.width / 2 - (inner.left + inner.width / 2)),
        trackHeight: outer.height,
        cardHeight: inner.height,
        top: track.closest('section').getBoundingClientRect().top,
      };
    })()`,
  );
