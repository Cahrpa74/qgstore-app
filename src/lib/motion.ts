import bezier from 'bezier-easing';

/**
 * Shared motion language (Bézier Easing + Motion).
 * One set of curves/springs keeps every animation in the app feeling cohesive.
 */
export const EASE = {
  /** Fast start, soft landing — entrances, hovers. */
  out: bezier(0.16, 1, 0.3, 1),
  /** Symmetric — layout / position changes. */
  inOut: bezier(0.65, 0, 0.35, 1),
  /** Slight overshoot — playful emphasis (badges, dots). */
  back: bezier(0.34, 1.56, 0.64, 1),
};

/** Motion accepts (t)=>number easing functions directly. */
export const ease = (name: keyof typeof EASE) => EASE[name];

export const DURATION = { fast: 0.16, base: 0.28, slow: 0.5 };

export const SPRING = {
  snappy: { type: 'spring', stiffness: 520, damping: 38, mass: 0.8 },
  smooth: { type: 'spring', stiffness: 300, damping: 30 },
} as const;

/** Parent/child stagger variants for lists. */
export const listVariants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.045, delayChildren: 0.05 } },
};
export const itemVariants = {
  hidden: { opacity: 0, x: -10 },
  show: { opacity: 1, x: 0, transition: { duration: DURATION.base, ease: EASE.out } },
};
