import { FACES, type Face } from '@cooking-assistant/core';
import { FacePicture } from './avatar.tsx';
import type { Option } from './choices.tsx';

const NAMES: Record<Face, string> = { tousled: 'Glasses', wavy: 'Long hair', hooded: 'Hood' };

/** The pictures to choose from, each called what it shows and never who. */
export const FACE_OPTIONS = FACES.map((id): Option<Face> => ({
  id,
  label: NAMES[id],
  picture: <FacePicture face={id} />,
}));
