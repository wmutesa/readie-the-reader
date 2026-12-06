// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it } from "vitest";
import { App } from "./App";
import { appContext } from "./appConfig";

afterEach(cleanup);

it("shows the Readie shell and opens the reading workspace", async () => {
  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  );
  expect(screen.getByRole("heading", { name: "Readie" })).toBeTruthy();
  expect(await screen.findByRole("navigation", { name: "Workspace views" })).toBeTruthy();
  expect(appContext.mode).toBe("standalone");
});
