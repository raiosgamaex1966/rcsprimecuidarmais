// Centralized GSAP motion vocabulary derived from acervomarketingdigital/gsap

export type MotionIntensity = "subtle" | "default" | "expressive";

export const MOTION_EASE = {
  archOut: "expo.out",
  uiOut: "power3.out",
  flipInOut: "power3.inOut",
  morphInOut: "expo.inOut",
  fastIn: "power2.in",
  springModal: "back.out(1.5)",
  springToast: "back.out(1.8)",
  springPop: "back.out(2.6)",
  viewTransition: "cubic-bezier(0.65, 0, 0.35, 1)",
} as const;

export const MOTION_DURATION = {
  micro: 0.15,
  routeExit: 0.18,
  modalClose: 0.2,
  toastExit: 0.24,
  pillLead: 0.34,
  errorShake: 0.38,
  flip: 0.48,
  rowEnter: 0.52,
  routeEnter: 0.65,
  cardEnter: 0.72,
  barEnter: 0.85,
  counter: 1.05,
  themeRevealMs: 450,
} as const;

export const MOTION_STAGGER = {
  row: 0.035,
  card: 0.055,
  barCol: 0.03,
  maxTableRows: 14,
  maxCards: 12,
} as const;

const reducedMotionQuery =
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : null;

export function isReducedMotion(): boolean {
  if (typeof document !== "undefined" && document.documentElement.getAttribute("data-reduced-motion") === "true") {
    return true;
  }
  return Boolean(reducedMotionQuery?.matches);
}

export function q(seconds: number, intensity: MotionIntensity = "default"): number {
  if (isReducedMotion()) return 0;
  const scale = intensity === "subtle" ? 0.75 : 1;
  return seconds * scale;
}

/**
 * Circular View Transition theme reveal originating from the clicked toggle button.
 * Falls back cleanly when View Transitions API is unavailable or reduced motion is active.
 */
export function runCircularThemeReveal(
  originEl: HTMLElement | null,
  applyTheme: () => void,
): void {
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { ready: Promise<void> };
  };

  if (isReducedMotion() || !doc.startViewTransition || !originEl) {
    applyTheme();
    return;
  }

  const rect = originEl.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const maxRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );

  const transition = doc.startViewTransition(() => {
    applyTheme();
  });

  transition.ready
    .then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${maxRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: MOTION_DURATION.themeRevealMs,
          easing: MOTION_EASE.viewTransition,
          pseudoElement: "::view-transition-new(root)",
        },
      );
    })
    .catch(() => {
      // Fallback already applied
    });
}
