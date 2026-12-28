/** For tests: a repository made of strings. */
import type { Change, Repository } from './repository.ts';

type Contents = Record<string, string | Buffer>;

interface Invented {
  files?: Contents;
  base?: Contents;
  messages?: string[];
}

function changesBetween(base: Contents, files: Contents): Change[] {
  const paths = [...new Set([...Object.keys(base), ...Object.keys(files)])].sort();
  return paths.flatMap((path): Change[] => {
    if (!(path in files)) return [{ path, kind: 'deleted' }];
    if (!(path in base)) return [{ path, kind: 'added' }];
    return String(files[path]) === String(base[path]) ? [] : [{ path, kind: 'modified' }];
  });
}

export function inventRepository({ files = {}, base = {}, messages = [] }: Invented): Repository {
  const contents = (path: string): string | Buffer => {
    const found = files[path];
    if (found === undefined) throw new Error(`No such invented file: ${path}`);
    return found;
  };
  return {
    files: Object.keys(files).sort(),
    read: (path) => contents(path).toString(),
    readBytes: (path) => Buffer.from(contents(path)),
    changes: changesBetween(base, files),
    readBase: (path) => base[path]?.toString() ?? null,
    messages,
  };
}
