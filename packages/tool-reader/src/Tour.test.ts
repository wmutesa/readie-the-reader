import { describe, expect, it } from "vitest";
import { FOLDER_STEP, TOUR_STEPS, tourSteps } from "./Tour";

describe("tour steps", () => {
  it("the web app's tour has no notes-folder step", () => {
    expect(tourSteps(false)).toEqual(TOUR_STEPS);
    expect(TOUR_STEPS.some((s) => s.folder)).toBe(false);
  });

  it("the desktop tour asks where notes go right after the intro", () => {
    const steps = tourSteps(true);
    expect(steps).toHaveLength(TOUR_STEPS.length + 1);
    expect(steps[0]).toBe(TOUR_STEPS[0]);
    expect(steps[1]).toBe(FOLDER_STEP);
    expect(steps.slice(2)).toEqual(TOUR_STEPS.slice(1));
  });

  it("the folder step has no spotlight target and says it can be changed later", () => {
    expect(FOLDER_STEP.target).toBeUndefined();
    expect(FOLDER_STEP.body).toContain("More → Notes folder");
  });
});
