// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button, Chip, IconButton, Overlay, Segmented, Toggle, Tooltip } from "./index";

afterEach(cleanup);

describe("Button and IconButton", () => {
  it("are real buttons that don't submit forms by default", () => {
    render(<Button variant="primary">Start</Button>);
    expect(screen.getByRole("button", { name: "Start" }).getAttribute("type")).toBe("button");
  });

  it("IconButton is named by its label and shows pressed state", () => {
    render(<IconButton label="Highlight" icon={<svg />} pressed />);
    const button = screen.getByRole("button", { name: "Highlight" });
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(button.getAttribute("title")).toBe("Highlight");
  });
});

describe("Toggle", () => {
  it("is a labeled switch that reports changes", () => {
    const onChange = vi.fn();
    render(<Toggle label="Writer learning mode" checked={false} onChange={onChange} />);
    fireEvent.click(screen.getByRole("switch", { name: "Writer learning mode" }));
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe("Segmented", () => {
  it("marks the chosen option pressed", () => {
    function Strictness() {
      const [value, setValue] = useState<"gentle" | "strict">("gentle");
      return (
        <Segmented
          label="Strictness"
          value={value}
          onChange={setValue}
          options={[
            { value: "gentle", label: "Gentle" },
            { value: "strict", label: "Strict" },
          ]}
        />
      );
    }
    render(<Strictness />);
    fireEvent.click(screen.getByRole("button", { name: "Strict" }));
    expect(screen.getByRole("button", { name: "Strict" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Gentle" }).getAttribute("aria-pressed")).toBe("false");
  });
});

describe("Chip", () => {
  it("is plain text without onClick and a toggle button with it", () => {
    render(
      <>
        <Chip>CORE</Chip>
        <Chip selected onClick={() => {}}>
          PDF
        </Chip>
      </>,
    );
    expect(screen.queryByRole("button", { name: "CORE" })).toBeNull();
    expect(screen.getByRole("button", { name: "PDF" }).getAttribute("aria-pressed")).toBe("true");
  });
});

describe("Overlay", () => {
  function setup() {
    const onClose = vi.fn();
    render(
      <Overlay open label="Summary" onClose={onClose}>
        <button type="button">Check my understanding</button>
      </Overlay>,
    );
    return onClose;
  }

  it("is a named modal dialog with focus inside", () => {
    setup();
    const dialog = screen.getByRole("dialog", { name: "Summary" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it("closes on Esc, on the backdrop and on the close button, not inside the panel", () => {
    const onClose = setup();
    fireEvent.mouseDown(screen.getByRole("dialog"));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    fireEvent.mouseDown(screen.getByTestId("overlay-backdrop"));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("keeps Tab inside the panel", () => {
    setup();
    const close = screen.getByRole("button", { name: "Close" });
    const last = screen.getByRole("button", { name: "Check my understanding" });
    last.focus();
    fireEvent.keyDown(last, { key: "Tab" });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(close, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  it("renders nothing when closed", () => {
    render(
      <Overlay open={false} label="Summary" onClose={() => {}}>
        x
      </Overlay>,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("Tooltip", () => {
  it("appears on keyboard focus and describes its element", () => {
    render(
      <Tooltip content="Why? · 3 papers">
        <button type="button">Hint</button>
      </Tooltip>,
    );
    const button = screen.getByRole("button", { name: "Hint" });
    fireEvent.focus(button);
    const tip = screen.getByRole("tooltip");
    expect(tip.textContent).toBe("Why? · 3 papers");
    expect(button.getAttribute("aria-describedby")).toBe(tip.id);
    fireEvent.keyDown(button, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});
