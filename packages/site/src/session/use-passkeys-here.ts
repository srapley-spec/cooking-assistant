import { useEffect, useState } from 'preact/hooks';
import { useServices } from '../services.ts';

/** Whether this device has passkeys. False until it has said so. */
export function usePasskeysHere(): boolean {
  const { passkeys } = useServices().platform;
  const [here, setHere] = useState(false);
  useEffect(() => {
    let wanted = true;
    void passkeys.available().then((available) => {
      if (wanted) setHere(available);
    });
    return () => {
      wanted = false;
    };
  }, [passkeys]);
  return here;
}
