import type { ButtonHTMLAttributes, ReactNode } from "react";
import "./components.css";

export interface IconButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label" | "children"> {
  /** Required: read by screen readers and shown as the hover title. */
  label: string;
  icon: ReactNode;
  /** For tool buttons that stay on (e.g. the active pen). */
  pressed?: boolean;
  variant?: "plain" | "outlined";
}

export function IconButton({
  label,
  icon,
  pressed,
  variant = "plain",
  className,
  type = "button",
  title,
  ...rest
}: IconButtonProps) {
  const classes = ["wr-icon-button", variant === "outlined" && "wr-icon-button--outlined", className]
    .filter(Boolean)
    .join(" ");
  return (
    <button
      type={type}
      className={classes}
      aria-label={label}
      title={title ?? label}
      aria-pressed={pressed}
      {...rest}
    >
      {icon}
    </button>
  );
}
