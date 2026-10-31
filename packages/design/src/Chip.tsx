import type { ReactNode } from "react";
import "./components.css";

export interface ChipProps {
  children: ReactNode;
  icon?: ReactNode;
  /** With onClick the chip is a filter pill button; `selected` fills it with ink. */
  onClick?: () => void;
  selected?: boolean;
}

export function Chip({ children, icon, onClick, selected }: ChipProps) {
  if (!onClick) {
    return (
      <span className="wr-chip">
        {icon}
        {children}
      </span>
    );
  }
  return (
    <button type="button" className="wr-chip" aria-pressed={selected ?? false} onClick={onClick}>
      {icon}
      {children}
    </button>
  );
}
