export interface CropWindow {
  /** Fractions de la photo source, entre 0 et 1. */
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Point {
  x: number;
  y: number;
}

/** Marge autour des points, en proportion de leur étendue. */
const PADDING_RATIO = 0.6;
/** Empêche une zone minuscule quand les trois points sont presque confondus. */
const MIN_SIZE = 0.35;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/**
 * Zone de la photo à conserver pour un ratio de sortie donné.
 *
 * Les trois points de mesure marquent la posture évaluée : c'est la seule
 * partie de l'image dont on soit certain qu'elle compte. On cadre autour, avec
 * de la marge, plutôt que de rogner au centre en espérant que le sujet s'y
 * trouve.
 *
 * Les mesures enregistrées avant l'ajout des points n'en ont pas — la grande
 * majorité aujourd'hui. Elles retombent sur un cadrage centré, qui reste le
 * comportement le plus sûr faute d'information.
 *
 * `ratio` est exprimé sur une source carrée : c'est à l'appelant d'en tenir
 * compte si la photo ne l'est pas.
 */
export function computeCropWindow(
  points: Point[] | undefined | null,
  ratio: number
): CropWindow {
  const usable =
    points?.length === 3 && points.every((p) => Number.isFinite(p?.x) && Number.isFinite(p?.y))
      ? points
      : null;

  let width: number;
  let height: number;
  let centreX = 0.5;
  let centreY = 0.5;

  if (usable) {
    const xs = usable.map((p) => p.x);
    const ys = usable.map((p) => p.y);
    const spanX = Math.max(...xs) - Math.min(...xs);
    const spanY = Math.max(...ys) - Math.min(...ys);

    centreX = (Math.max(...xs) + Math.min(...xs)) / 2;
    centreY = (Math.max(...ys) + Math.min(...ys)) / 2;

    width = Math.max(spanX * (1 + PADDING_RATIO * 2), MIN_SIZE);
    height = Math.max(spanY * (1 + PADDING_RATIO * 2), MIN_SIZE);
  } else {
    width = 1;
    height = 1;
  }

  // Étend la dimension trop courte pour atteindre le ratio, sans jamais rogner
  // l'autre : rétrécir ferait sortir un point du cadre.
  if (width / height < ratio) {
    width = height * ratio;
  } else {
    height = width / ratio;
  }

  // Une zone plus grande que la photo est ramenée à sa taille, ratio conservé.
  if (width > 1) {
    height /= width;
    width = 1;
  }
  if (height > 1) {
    width /= height;
    height = 1;
  }

  return {
    x: clamp01(Math.min(centreX - width / 2, 1 - width)),
    y: clamp01(Math.min(centreY - height / 2, 1 - height)),
    width,
    height,
  };
}
