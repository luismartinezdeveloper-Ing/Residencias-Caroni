import React, { useEffect, useState } from 'react';
import { Waves } from 'lucide-react';
import { useIntl } from 'react-intl';

const motionQuery = '(prefers-reduced-motion: reduce)';

export function useStoryMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia(motionQuery).matches);
  useEffect(() => {
    const media = window.matchMedia(motionQuery);
    const sync = () => setReduced(media.matches);
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  return { reduced, toggle: () => setReduced(value => !value) };
}

export type StoryMotion = ReturnType<typeof useStoryMotion>;

export function StoryMotionToggle({ reduced, toggle }: StoryMotion) {
  const label = useIntl().formatMessage({ id: 'project.garden.reduce' });
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={reduced} onClick={toggle}
      className="btn-apple btn-apple-glass-dark absolute top-[calc(5.75rem+env(safe-area-inset-top))] right-[5vw] size-12 aria-pressed:bg-white aria-pressed:text-[#1B1813]">
      <Waves size={20} aria-hidden="true" />
    </button>
  );
}
