import { useEffect, useState } from 'preact/hooks';
import { useServices } from '../services.ts';

/**
 * An address an image tag can show, for a photo that needs the sign-in. Null until it is here, and
 * while there is nothing to fetch.
 */
export function usePicture(url: string | null): string | null {
  const { api } = useServices();
  const [address, setAddress] = useState<string | null>(null);
  useEffect(() => {
    if (url === null) return undefined;
    let made: string | undefined;
    let wanted = true;
    api.picture(url).then(
      (picture) => {
        if (!wanted) return;
        made = URL.createObjectURL(picture);
        setAddress(made);
      },
      // Whatever is shown in its place stays.
      () => undefined,
    );
    return () => {
      wanted = false;
      if (made !== undefined) URL.revokeObjectURL(made);
    };
  }, [api, url]);
  return address;
}
