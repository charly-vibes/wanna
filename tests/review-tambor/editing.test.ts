// @vitest-environment jsdom
// Purpose: the mounted-page editing tests of the review-tambor demo
// Responsibilities: verify that real keyboard and pointer events edit the
//   mounted widgets — typing at a moved cursor, cutting a selection to the
//   clipboard, and dragging the slider to a new revision target
// Rationale: tambor's widgets emit data intents the demo must route; only real
//   events through the mounted surface show that none is dropped
import { describe, expect, it } from "vitest";
import {
  centreOf,
  click,
  mountedPage,
  pointer,
  sliderOrigin,
  textareaCentre,
  typeKey,
} from "./harness";

describe("review-tambor mounted page: editing", () => {
  it("edits at the cursor after an arrow key moves it", async () => {
    const page = await mountedPage();
    click(page, textareaCentre(page.app.view()) as [number, number]);

    for (const ch of "helo") typeKey(page, ch);
    typeKey(page, "ArrowLeft");
    typeKey(page, "l");
    expect(page.app.getState().draft).toBe("hello");

    typeKey(page, "ArrowRight");
    typeKey(page, "!");
    typeKey(page, "Backspace");
    typeKey(page, "Enter");
    typeKey(page, "x");
    expect(page.app.getState().draft).toBe("hello\nx");
  });

  it("writes a cut selection to the browser clipboard", async () => {
    const written: string[] = [];
    Object.defineProperty(globalThis.navigator, "clipboard", {
      configurable: true,
      value: { writeText: (text: string) => void written.push(text) },
    });
    try {
      const page = await mountedPage();
      const at = textareaCentre(page.app.view()) as [number, number];
      click(page, at);
      for (const ch of "hello") typeKey(page, ch);
      // the text grew: a double click on its new centre selects the word
      const word = textareaCentre(page.app.view()) as [number, number];
      click(page, word);
      click(page, word);
      typeKey(page, "x", true);
      expect(page.app.getState().draft).toBe("");
      expect(written).toEqual(["hello"]);
    } finally {
      Reflect.deleteProperty(globalThis.navigator, "clipboard");
    }
  });

  it("drags the slider to a new revision target and advances to it", async () => {
    const page = await mountedPage();
    const [x, y] = sliderOrigin(page.app.view());
    // the 60-unit track spans revisions 0..12, truncated: 5 units each
    pointer(page, "pointerdown", [x + 32, y + 5], 1);
    expect(page.app.getState().advanceTo).toBe(6);
    // a held drag keeps tracking, even below the track
    pointer(page, "pointermove", [x + 52, y + 25], 1);
    expect(page.app.getState().advanceTo).toBe(10);
    pointer(page, "pointerup", [x + 52, y + 5]);
    // released: a later hover moves nothing
    pointer(page, "pointermove", [x + 12, y + 5]);
    expect(page.app.getState().advanceTo).toBe(10);

    click(
      page,
      centreOf(page.app.view(), "Advance artifact") as [number, number],
    );
    await page.settleAndRedraw();
    expect(page.app.getState().view.taskRevision).toBe(10);
  });
});
