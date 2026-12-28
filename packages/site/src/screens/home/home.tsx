import { Page } from '../../components/page.tsx';

/** A stand-in until the Home screen is built (docs/stories/slice-1.md item 11). */
export function Home({ siteName }: { siteName: string }) {
  return (
    <Page title={siteName}>
      <p>The app is being built. Recipes will appear here.</p>
    </Page>
  );
}
