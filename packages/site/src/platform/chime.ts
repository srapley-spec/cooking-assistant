import chime from '../config/chime.json';
import { failed, succeeded, type Outcome } from './types.ts';

/** Whether the browser lets the page make a sound. One nobody has touched yet may be refused. */
async function mayPlay(audio: AudioContext): Promise<boolean> {
  // A refused page is not told so: the promise only never settles.
  const givenUp = new Promise((resolve) => setTimeout(resolve, chime.startWithinMs));
  await Promise.race([audio.resume(), givenUp]);
  return audio.state === 'running';
}

/** Rising notes, each fading out. The app plays the same ones. */
export async function playChime(audio: AudioContext): Promise<Outcome<void>> {
  try {
    if (!(await mayPlay(audio))) return failed('failed', 'The browser did not allow a sound.');
    const ended = chime.notes.map((frequency, index) => {
      const start = audio.currentTime + index * chime.secondsApart;
      const end = start + chime.secondsOfLast;
      const note = new OscillatorNode(audio, { frequency });
      const volume = new GainNode(audio, { gain: chime.loudness });
      volume.gain.setValueAtTime(chime.loudness, start);
      volume.gain.exponentialRampToValueAtTime(chime.quiet, end);
      note.connect(volume).connect(audio.destination);
      note.start(start);
      note.stop(end);
      return new Promise((resolve) => note.addEventListener('ended', resolve));
    });
    await Promise.all(ended);
    return succeeded(undefined);
  } catch (cause) {
    return failed('failed', String(cause));
  } finally {
    await audio.close().catch(() => undefined);
  }
}
