import type { AlertState, CookState } from '@cooking-assistant/core';
import cookConfig from '../config/cook.json';
import type { ApiClient } from '../api/client.ts';
import type { Platform } from '../platform/index.ts';

const SECOND = 1_000;

type Voice = Pick<Platform, 'info' | 'speak' | 'chime'>;

/**
 * Announces each alert once when its time comes, on a page with no app around it to do so: in words
 * where the person wants them, and otherwise with a sound. Only a sentence that was really said is
 * reported, so a browser that refuses to speak leaves the alert for the kitchen speaker.
 */
export class AlertSpeaker {
  private readonly platform: Voice;
  private readonly api: Pick<ApiClient, 'reportSpoken'>;
  private readonly tried = new Set<string>();

  constructor(platform: Voice, api: Pick<ApiClient, 'reportSpoken'>) {
    this.platform = platform;
    this.api = api;
  }

  hear({ id, alerts, now }: Pick<CookState, 'id' | 'alerts' | 'now'>): void {
    for (const alert of alerts) {
      if (this.isForNow(alert, Date.parse(now))) void this.say(id, alert);
    }
  }

  /** An alert from before the page was opened is on the screen already; saying it would confuse. */
  private isForNow({ id, due, spokenBy }: AlertState, now: number): boolean {
    const late = now - Date.parse(due);
    const isDue = late >= 0 && late <= cookConfig.speakWithinSeconds * SECOND;
    return isDue && spokenBy === null && !this.tried.has(id);
  }

  private async say(cook: string, { id, text }: AlertState): Promise<void> {
    this.tried.add(id);
    const { aloud } = await this.platform.info();
    if (!aloud) {
      await this.platform.chime();
      return;
    }
    const said = await this.platform.speak(id, text);
    if (!said.ok || !said.value.spoke) return;
    // Not reaching the Worker costs only a second announcement from the kitchen speaker.
    await this.api.reportSpoken(cook, id, cookConfig.device).catch(() => undefined);
  }
}
