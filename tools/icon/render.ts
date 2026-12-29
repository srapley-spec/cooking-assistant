/** Draws every picture of the icon in tools/config/icon.json. Run it after changing the icon or its colours. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { appIcon } from '../../packages/site/build/app-icon.ts';
import type { DesignTokens } from '../../packages/site/build/tokens-to-css.ts';
import { ROOT, readJson, toolConfig } from '../lib/config.ts';
import type { IconConfig } from './pictures.ts';

const { tokens, pictures } = toolConfig<IconConfig>('icon');
const design = readJson<DesignTokens>(tokens);
const browser = await chromium.launch();
try {
  for (const { file, appearance, size } of pictures) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    const drawing = appIcon(design, appearance).replace(
      '<svg',
      `<svg width="${size}" height="${size}"`,
    );
    await page.setContent(`<body style="margin:0">${drawing}</body>`);
    writeFileSync(join(ROOT, file), await page.screenshot({ type: 'png' }));
    await page.close();
    console.log(`Drew ${file}`);
  }
} finally {
  await browser.close();
}
