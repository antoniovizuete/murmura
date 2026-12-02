import { describe, expect, it } from "vitest";
import type { Generation } from "./generations";
import { DEFAULT_FORM } from "./generateForm";
import {
  appendTexts,
  mergeNext,
  moveSegment,
  projectSettings,
  removeSegment,
  replaceText,
  runQueue,
  segmentStatus,
  splitAt,
  type Segment,
} from "./projects";

const seg = (id: number, text: string, takeId: number | null = null): Segment => ({ id, position: id, text, takeId });
const take = (id: number, text: string) => ({ id, text }) as Generation;
const list = [seg(1, "Uno dos."), seg(2, "Tres."), seg(3, "Cuatro.")];

describe("segmentStatus", () => {
  const takes = new Map([[10, take(10, "Hola. ")]]);
  it("is pending without a take, done when texts match, stale after editing", () => {
    expect(segmentStatus(seg(1, "Hola."), takes)).toBe("pending");
    expect(segmentStatus(seg(1, " Hola.", 10), takes)).toBe("done");
    expect(segmentStatus(seg(1, "Hola, editado.", 10), takes)).toBe("stale");
  });
});

describe("segment list edits", () => {
  it("splits keeping the id on the first part, ignoring empty sides", () => {
    expect(splitAt(list, 0, 4)).toEqual([{ id: 1, text: "Uno" }, { text: "dos." }, { id: 2, text: "Tres." }, { id: 3, text: "Cuatro." }]);
    expect(splitAt(list, 0, 0)).toHaveLength(3);
  });

  it("merges with the next one keeping the first id; last one is a no-op", () => {
    expect(mergeNext(list, 1)).toEqual([{ id: 1, text: "Uno dos." }, { id: 2, text: "Tres. Cuatro." }]);
    expect(mergeNext(list, 2)).toHaveLength(3);
  });

  it("moves up/down clamped to the list", () => {
    expect(moveSegment(list, 2, -1).map((s) => s.id)).toEqual([1, 3, 2]);
    expect(moveSegment(list, 0, -1).map((s) => s.id)).toEqual([1, 2, 3]);
  });

  it("replaces, removes and appends", () => {
    expect(replaceText(list, 1, "Otro.")[1]).toEqual({ id: 2, text: "Otro." });
    expect(removeSegment(list, 0).map((s) => s.id)).toEqual([2, 3]);
    expect(appendTexts(list, ["Cinco."]).at(-1)).toEqual({ text: "Cinco." });
  });
});

describe("projectSettings", () => {
  it("falls back to the defaults on unreadable JSON", () => {
    expect(projectSettings({ id: 1, name: "p", settings: "{", createdAt: "" })).toEqual(DEFAULT_FORM);
  });
});

describe("runQueue", () => {
  const record = () => {
    const events: string[] = [];
    return { events, on: (id: number, s: unknown) => events.push(`${id}:${typeof s === "string" ? s : "error"}`) };
  };

  it("runs one at a time in order and continues after a failure", async () => {
    const { events, on } = record();
    let running = 0;
    const one = async (id: number) => {
      expect(++running).toBe(1);
      await Promise.resolve();
      running--;
      if (id === 2) throw new Error("boom");
    };
    await runQueue([1, 2, 3], one, on, new AbortController().signal);
    expect(events).toEqual(["1:queued", "2:queued", "3:queued", "1:running", "1:ok", "2:running", "2:error", "3:running", "3:ok"]);
  });

  it("stops after an abort without reporting it as an error", async () => {
    const { events, on } = record();
    const ctl = new AbortController();
    const one = async (id: number) => {
      if (id === 2) {
        ctl.abort();
        throw new DOMException("aborted", "AbortError");
      }
    };
    await runQueue([1, 2, 3], one, on, ctl.signal);
    expect(events.slice(3)).toEqual(["1:running", "1:ok", "2:running"]);
  });
});
