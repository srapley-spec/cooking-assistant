import { MAX_RECIPE_PHOTOS, type JpegImage } from '@cooking-assistant/core';
import { useState } from 'preact/hooks';
import { toJpeg } from '../photos/to-jpeg.ts';

const NOT_READ = 'could not be read as a photo and was left out.';
const TOO_MANY = `One recipe can have ${MAX_RECIPE_PHOTOS} photos at most. The rest were left out.`;

export interface RecipePhoto {
  id: string;
  image: JpegImage;
}

export interface RecipePhotos {
  pages: RecipePhoto[];
  /** False once there are as many as one recipe can have. */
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
  const pages: RecipePhoto[] = [];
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

/** The photos of one recipe, in the order they were added. */
export function useRecipePhotos(): RecipePhotos {
  const [pages, setPages] = useState<RecipePhoto[]>([]);
  const [preparing, setPreparing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const room = MAX_RECIPE_PHOTOS - pages.length;

  async function add(files: File[]): Promise<void> {
    setPreparing(true);
    setProblem(null);
    const { pages: more, failed } = await read(files.slice(0, room));
    setPages((before) => [...before, ...more]);
    const problems = [
      ...failed.map((name) => `${name} ${NOT_READ}`),
      ...(files.length > room ? [TOO_MANY] : []),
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
