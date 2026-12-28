import type { Plugin } from 'vite';

/** Text inside a script or style element must not hold anything that would close it early. */
const safeIn = (tag: string, text: string): string =>
  text.replaceAll(new RegExp(`</(?=${tag})`, 'gi'), '<\\/');

/** Puts the script and the styles in the page itself, so that one file is the whole thing. */
export function oneFile(): Plugin {
  return {
    name: 'one-file',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const page = bundle['index.html'];
      if (page?.type !== 'asset') throw new Error('The build produced no index.html');
      const files = Object.values(bundle);
      const scripts = files.flatMap((file) => (file.type === 'chunk' ? [file.code] : []));
      const styles = files.flatMap((file) =>
        file.type === 'asset' && file.fileName.endsWith('.css') ? [file.source.toString()] : [],
      );
      if (scripts.length !== 1) throw new Error('The script has to be in one piece');
      const [script = ''] = scripts;
      const [head = '', body = ''] = page.source
        .toString()
        .replaceAll(/<script[^>]*src=[^>]*><\/script>|<link[^>]*rel="stylesheet"[^>]*>/g, '')
        .split('</head>');
      const style = `<style>${safeIn('style', styles.join('\n'))}</style>`;
      const code = `<script type="module">${safeIn('script', script)}</script>`;
      page.source = [head, style, '</head>', body.split('</body>').join(`${code}</body>`)].join('');
      for (const name of Object.keys(bundle)) {
        if (name !== page.fileName) Reflect.deleteProperty(bundle, name);
      }
    },
  };
}
