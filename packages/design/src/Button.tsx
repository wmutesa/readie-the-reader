import type { ButtonHTMLAttributes, ReactNode } from "react";
import "./components.css";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost";
  icon?: ReactNode;
}

export function Button({
  variant = "secondary",
  icon,
  className,
  type = "button",
  children,
  ...rest
}: ButtonProps) {
  const classes = ["wr-button", `wr-button--${variant}`, className].filter(Boolean).join(" ");
  return (
    <button type={type} className={classes} {...rest}>
      {icon}
      {children}
    </button>
  );
}
