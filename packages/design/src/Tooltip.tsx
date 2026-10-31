import { cloneElement, useId, useState, type ReactElement, type ReactNode } from "react";
import "./components.css";

export interface TooltipProps {
  content: ReactNode;
  /** One focusable element, e.g. a button. It gets aria-describedby pointing at the tooltip. */
  children: ReactElement<{ "aria-describedby"?: string }>;
}

/** Small dark tooltip above an element, on hover and keyboard focus. Esc hides it. */
export function Tooltip({ content, children }: TooltipProps) {
  const [visible, setVisible] = useState(false);
  const id = useId();
  return (
    <span
      className="wr-tooltip-anchor"
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
      onKeyDown={(event) => {
        if (event.key === "Escape") setVisible(false);
      }}
    >
      {cloneElement(children, { "aria-describedby": visible ? id : undefined })}
      {visible && (
        <span role="tooltip" id={id} className="wr-tooltip">
          {content}
        </span>
      )}
    </span>
  );
}
