import { describe, expect, it, vi } from "vitest";
import { candidates, createDictionary, normalizeTerm, shardOf } from "./dictionary";

const SHARDS: Record<string, Record<string, [string, string][]>> = {
  fr: { friction: [["n", "the resistance encountered when one body is moved in contact with another"]] },
  ru: { run: [["v", "move fast by using one's feet"]] },
  ki: { "kinetic energy": [["n", "the mechanical energy that a body has by virtue of its motion"]] },
  bo: { body: [["n", "the entire structure of an organism"]] },
};

function makeDictionary() {
  const load = vi.fn(async (name: string) => SHARDS[name] ?? null);
  return { dictionary: createDictionary(load), load };
}

describe("normalizeTerm", () => {
  it("drops punctuation, extra spaces and case", () => {
    expect(normalizeTerm("  “Friction,”  ")).toBe("friction");
    expect(normalizeTerm("Kinetic\n  Energy.")).toBe("kinetic energy");
  });

  it("joins a word the PDF split across a line with a hyphen", () => {
    expect(normalizeTerm("fric-\ntion")).toBe("friction");
  });
});

describe("candidates", () => {
  it("tries regular endings after the word itself", () => {
    expect(candidates("bodies")).toContain("body");
    expect(candidates("running")).toContain("run");
    expect(candidates("bodies")[0]).toBe("bodies");
  });

  it("does not take apart phrases", () => {
    expect(candidates("kinetic energy")).toEqual(["kinetic energy"]);
  });
});

describe("shardOf", () => {
  it("files words by their first two letters", () => {
    expect(shardOf("friction")).toBe("fr");
    expect(shardOf("f-number")).toBe("f_");
    expect(shardOf("3d")).toBe("_");
  });
});

describe("define", () => {
  it("finds a word, a phrase and an inflected form", async () => {
    const { dictionary } = makeDictionary();
    expect((await dictionary.define("Friction."))?.senses[0]).toEqual({
      pos: "noun",
      gloss: "the resistance encountered when one body is moved in contact with another",
    });
    expect((await dictionary.define("kinetic energy"))?.word).toBe("kinetic energy");
    expect((await dictionary.define("bodies"))?.word).toBe("body");
    expect((await dictionary.define("running"))?.senses[0]?.pos).toBe("verb");
  });

  it("finds possessives and retries a failed data load", async () => {
    const load = vi.fn(async () => SHARDS.bo ?? null).mockRejectedValueOnce(new Error("offline"));
    const dictionary = createDictionary(load);
    expect(await dictionary.define("body")).toBeNull();
    expect((await dictionary.define("body’s"))?.word).toBe("body");
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("returns null for unknown words and empty selections", async () => {
    const { dictionary } = makeDictionary();
    expect(await dictionary.define("zzzzz")).toBeNull();
    expect(await dictionary.define("  ...  ")).toBeNull();
  });

  it("loads each file once", async () => {
    const { dictionary, load } = makeDictionary();
    await dictionary.define("friction");
    await dictionary.define("friction");
    expect(load.mock.calls.filter(([name]) => name === "fr")).toHaveLength(1);
  });
});
