// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { expect, it } from "vitest";
import { App } from "./App";
import { appContext } from "./app";

it("shows the Reader shell", () => {
  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  );
  expect(screen.getByRole("heading", { name: "Reader" })).toBeTruthy();
  expect(appContext.mode).toBe("standalone");
});
