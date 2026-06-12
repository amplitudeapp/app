/** Ressorts « liquides » — rebond organique */
export const liquidSpring = {
  damping: 12,
  stiffness: 210,
  mass: 0.62,
} as const;

export const liquidSpringSoft = {
  damping: 16,
  stiffness: 150,
  mass: 0.8,
} as const;

/** Rebond plus marqué à la sélection */
export const liquidSpringBouncy = {
  damping: 9,
  stiffness: 195,
  mass: 0.72,
} as const;

export const liquidPressSpring = {
  damping: 18,
  stiffness: 420,
  mass: 0.42,
} as const;

export const liquidIndicatorSpring = {
  damping: 14,
  stiffness: 175,
  mass: 0.85,
} as const;

/** Durée du push horizontal (écrans) */
export const SCREEN_TRANSITION_MS = 360;
