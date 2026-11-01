// Two markup icons drawn for PRIME Reader: an upright "A" with a line under it (underline) and through
// it (strike-through). They sit optically centred in their buttons, unlike letter-and-baseline icons.
import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

const base = (size: number): SVGProps<SVGSVGElement> => ({
  width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round",
});

export function UnderlineIcon({ size = 17, ...rest }: IconProps) {
  return (
    <svg {...base(size)} {...rest}>
      <path d="M7.5 15.5 12 4.5l4.5 11" />
      <path d="M9.2 11.5h5.6" />
      <path d="M5 19.5h14" />
    </svg>
  );
}

export function StrikeIcon({ size = 17, ...rest }: IconProps) {
  return (
    <svg {...base(size)} {...rest}>
      <path d="M7.5 18 12 6l4.5 12" />
      <path d="M4 12.5h16" />
    </svg>
  );
}
