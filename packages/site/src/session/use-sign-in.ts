import { useState } from 'preact/hooks';
import { ApiFailure, type FailureCode, type SignedIn } from '../api/client.ts';
import { useServices } from '../services.ts';

const PROBLEMS: Partial<Record<FailureCode, string>> = {
  unauthorised: 'That is not the household code.',
  'rate-limited': 'Too many tries. Wait 15 minutes, then try again.',
  offline: 'Can’t reach the app. Check the connection and try again.',
};
const OTHER_PROBLEM = 'Something went wrong. Try again.';

export interface SignIn {
  code: string;
  setCode: (code: string) => void;
  name: string;
  setName: (name: string) => void;
  ready: boolean;
  problem: string | null;
  submit: () => void;
  /** The names to pick from once the code is accepted; null before that. */
  people: string[] | null;
  pick: (person: string) => void;
}

export function useSignIn(): SignIn {
  const { api, session } = useServices();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [accepted, setAccepted] = useState<SignedIn | null>(null);

  async function attempt(work: () => Promise<void>): Promise<void> {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await work();
    } catch (error) {
      const known = error instanceof ApiFailure ? PROBLEMS[error.code] : undefined;
      setProblem(known ?? OTHER_PROBLEM);
    } finally {
      setBusy(false);
    }
  }

  return {
    code,
    setCode,
    name,
    setName,
    ready: code.trim() !== '' && name.trim() !== '' && !busy,
    problem,
    submit: () =>
      void attempt(async () => {
        setAccepted(await api.signIn(code.trim(), name.trim()));
        setCode('');
      }),
    people: accepted?.people ?? null,
    pick: (person) =>
      void attempt(async () => {
        if (!accepted) return;
        await api.setPerson(person, accepted.token);
        session.start(accepted.token);
      }),
  };
}
