// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AppContextProvider, useAppContext, type AppContextValue } from "./index";

function Probe() {
  const { mode, appId, tools } = useAppContext();
  return <p>{`${mode} ${appId} ${tools.join(",")}`}</p>;
}

describe("useAppContext", () => {
  it("returns the provided value", () => {
    const value: AppContextValue = { mode: "standalone", appId: "reader", tools: ["reader"] };
    render(
      <AppContextProvider value={value}>
        <Probe />
      </AppContextProvider>,
    );
    expect(screen.getByText("standalone reader reader")).toBeTruthy();
  });

  it("throws outside a provider", () => {
    expect(() => render(<Probe />)).toThrow(/AppContextProvider/);
  });
});
