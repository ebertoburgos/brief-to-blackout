import { useCallback, useSyncExternalStore } from 'react';

/** The widest window that gets the phone layout. The style sheets repeat it, because a media query cannot read a variable. */
const NARROW = '(max-width: 61.99rem)';

function useMedia(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const media = matchMedia(query);
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => matchMedia(query).matches);
}

/** A phone, a small tablet or a small window: too narrow for the board with a panel on each side. */
export const useNarrow = () => useMedia(NARROW);

export const usePortrait = () => useMedia('(orientation: portrait)');

/** Whether the player taps. A tap has no hover, and it is too coarse to drag from a small dot. */
export function useTouch(): boolean {
  const coarse = useMedia('(pointer: coarse)');
  const narrow = useNarrow();
  return coarse || narrow;
}
