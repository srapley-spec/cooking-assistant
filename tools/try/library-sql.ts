/** Fills the Worker's copy of the data repository from a folder, so nothing is read from GitHub. */
import { createHash } from 'node:crypto';

export interface LibraryFile {
  /** As in the data repository, such as `recipes/example-soup.json`. */
  path: string;
  content: string;
}

/** Stands for the commit these files would have come from. */
const NO_COMMIT = '0'.repeat(40);

const quoted = (text: string): string => `'${text.replaceAll("'", "''")}'`;

/** Git's name for a file's contents. */
const blobName = (content: string): string =>
  createHash('sha1')
    .update(`blob ${Buffer.byteLength(content)}\0${content}`)
    .digest('hex');

export const librarySql = (files: LibraryFile[]): string =>
  [
    'DELETE FROM data_files;',
    ...files.map(
      ({ path, content }) =>
        `INSERT INTO data_files (path, blob, commit_id, content) VALUES (${[
          path,
          blobName(content),
          NO_COMMIT,
          content,
        ]
          .map(quoted)
          .join(', ')});`,
    ),
    `INSERT OR REPLACE INTO data_head (id, commit_id, checked_at) VALUES (1, '${NO_COMMIT}', 0);`,
    '',
  ].join('\n');
