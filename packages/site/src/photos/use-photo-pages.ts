import type { JpegImage } from '@cooking-assistant/core';
import { useState } from 'preact/hooks';
import { toJpeg } from './to-jpeg.ts';

const NOT_READ = 'could not be read as a photo and was left out.';

export interface PhotoPage {
  id: string;
  image: JpegImage;
}

export interface PhotoPages {
  pages: PhotoPage[];
  /** False once there are as many as can be sent together. */
  hasRoom: boolean;
  /** While chosen photos are being made small enough to send. */
  preparing: boolean;
  problem: string | null;
  add: (files: File[]) => void;
  remove: (id: string) => void;
  clear: () => void;
}

/** One after another, because a phone can run out of memory opening several at once. */
async function read(files: File[]) {
  const pages: PhotoPage[] = [];
  const failed: string[] = [];
  for (const file of files) {
    try {
      pages.push({ id: crypto.randomUUID(), image: await toJpeg(file) });
    } catch {
      failed.push(file.name);
    }
  }
  return { pages, failed };
}

interface PhotoLimit {
  max: number;
  /** Said when more are chosen. */
  tooMany: string;
}

/** Photos to be sent together, in the order they were added. */
export function usePhotoPages({ max, tooMany }: PhotoLimit): PhotoPages {
  const [pages, setPages] = useState<PhotoPage[]>([]);
  const [preparing, setPreparing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const room = max - pages.length;

  async function add(files: File[]): Promise<void> {
    setPreparing(true);
    setProblem(null);
    const { pages: more, failed } = await read(files.slice(0, room));
    setPages((before) => [...before, ...more]);
    const problems = [
      ...failed.map((name) => `${name} ${NOT_READ}`),
      ...(files.length > room ? [tooMany] : []),
    ];
    setProblem(problems.join(' ') || null);
    setPreparing(false);
  }

  return {
    pages,
    hasRoom: room > 0,
    preparing,
    problem,
    add: (files) => void add(files),
    remove: (id) => {
      setProblem(null);
      setPages((before) => before.filter((page) => page.id !== id));
    },
    clear: () => {
      setProblem(null);
      setPages([]);
    },
  };
}
