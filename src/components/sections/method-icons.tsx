import sprite from "@/assets/icons/method-icons.svg?url&no-inline";
import { cn } from "@/lib/utils";

/**
 * The four method icons of the US site (`Group-3393` to `3396.svg`,
 * docs/ASSETS.md): a disc with a line drawing. Their paths live in one SVG
 * sprite, a cached file, not in each page's JS; an icon is an inline
 * `<svg>` that draws its symbol with `<use>`. Brand tokens replace the
 * files' fills through CSS variables, which reach into `<use>`: steel discs
 * for the two strategy methods, navy for the two execution ones; on dark
 * the discs lighten a step and the drawing, `--background`, reads as cut
 * out of them. Decorative: the method's name always sits beside the icon.
 */
const DISC = {
  steel:
    "[--method-disc:var(--brand-steel)] dark:[--method-disc:var(--brand-pale)]",
  navy: "[--method-disc:var(--brand-navy)] dark:[--method-disc:var(--brand-steel)]",
};

interface IconProps {
  className?: string;
}

function MethodIcon({
  className,
  disc,
  id,
  viewBox,
}: Readonly<
  IconProps & { disc: keyof typeof DISC; id: string; viewBox: string }
>) {
  return (
    <svg
      aria-hidden="true"
      className={cn("size-24 shrink-0", DISC[disc], className)}
      focusable="false"
      viewBox={viewBox}
      xmlns="http://www.w3.org/2000/svg"
    >
      <use href={`${sprite}#${id}`} />
    </svg>
  );
}

/** Pensamiento estratégico (Strategic Thinking): method-3393.svg. */
export function StrategicThinkingIcon({ className }: Readonly<IconProps>) {
  return (
    <MethodIcon
      className={className}
      disc="steel"
      id="pensamiento-estrategico"
      viewBox="0 0 120 120"
    />
  );
}

/** Construcción de estrategia (Building Strategy): method-3394.svg. */
export function BuildingStrategyIcon({ className }: Readonly<IconProps>) {
  return (
    <MethodIcon
      className={className}
      disc="steel"
      id="construccion-de-estrategia"
      viewBox="0 0 120 120"
    />
  );
}

/**
 * Implementación y transformación (Implementation & Transformation):
 * method-3395.svg.
 */
export function ImplementationIcon({ className }: Readonly<IconProps>) {
  return (
    <MethodIcon
      className={className}
      disc="navy"
      id="implementacion-y-transformacion"
      viewBox="0 0 121 121"
    />
  );
}

/** Gestión diaria (Daily Management): method-3396.svg. */
export function DailyManagementIcon({ className }: Readonly<IconProps>) {
  return (
    <MethodIcon
      className={className}
      disc="navy"
      id="gestion-diaria"
      viewBox="0 0 122 120"
    />
  );
}
