import { FACE_NAMES, FACES, type Face } from '@cooking-assistant/core';
import { FacePicture } from './avatar.tsx';
import type { Option } from './choices.tsx';

/** The pictures to choose from. */
export const FACE_OPTIONS = FACES.map((id): Option<Face> => ({
  id,
  label: FACE_NAMES[id],
  picture: <FacePicture face={id} />,
}));
