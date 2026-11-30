import { useEffect, useRef, useState } from 'react';

/** Returns true for a short moment whenever `value` changes — drives the highlight animation. */
export default function useFlash(value, duration = 1400) {
  const [on, setOn] = useState(false);
  const previous = useRef(value);

  useEffect(() => {
    if (previous.current === value) return undefined;
    previous.current = value;
    setOn(true);
    const timer = setTimeout(() => setOn(false), duration);
    return () => clearTimeout(timer);
  }, [value, duration]);

  return on;
}
