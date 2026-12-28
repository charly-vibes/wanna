// @vitest-environment jsdom
// Purpose: the mounted-page test for the gh-pages review-tambor demo (wanna-8ay)
// Responsibilities: verify the page's mount glue — the real demo app drawn into a
//   live host document through tambor's DomBackend + realDomFactory, a button
//   click routed through the surface to a shell action, and the async settle
//   re-draw landing in the DOM; this is the executable form of "the demo is
//   visible" — the page the workflow deploys is built from the same glue
// Rationale: option A (rule-of-5 review of wanna-72s deployment) — a wanna-owned
//   gh-pages page keeps the wanna-owned demo code in wanna (y9d.2 ruling); the
//   test drives the real IndexedDB adapter (fake-indexeddb) end to end
import { describe, expect, it } from "vitest";
import {
  centreOf,
  click,
  hostDoc,
  mobilePage,
  mountedPage,
  textareaCentre,
  typeKey,
} from "./harness";

describe("review-tambor mounted page (wanna-8ay)", () => {
  it("draws the real demo into the host document", async () => {
    const page = await mountedPage();
    expect(hostDoc().body.textContent).toContain("tambor review");
    expect(page.backend.root).toBeDefined();
  });

  it("routes a button click through the surface to a shell state change", async () => {
    const page = await mountedPage();
    // the initial projection: revision 0, the slider targets revision 1
    expect(page.app.getState().view.taskRevision).toBe(0);
    expect(hostDoc().body.textContent).toContain("task revision 0");

    // click Advance artifact through the mounted surface (pointer events at
    // the button's drawn centre in CLIENT pixels — tambor's cellScale stage
    // renders 1 unit as one readable cell and unscales positions before
    // routing)
    const at = centreOf(page.app.view(), "Advance artifact");
    expect(at).not.toBeNull();
    click(page, at as [number, number]);

    // the async shell action settles, the page re-draws, the DOM shows it
    await page.settleAndRedraw();
    expect(page.app.getState().view.taskRevision).toBe(1);
    expect(hostDoc().body.textContent).toContain("task revision 1");
  });

  it("records feedback typed into the textarea through real events (wanna-6ce)", async () => {
    const page = await mountedPage();

    // click the textarea through the mounted surface (the textarea's real
    // click path: mouse-down handler → request-focus → state-backed focus)
    const at = textareaCentre(page.app.view());
    expect(at).not.toBeNull();
    click(page, at as [number, number]);

    // DOM focus wiring: the surface takes keyboard focus (activeElement
    // was BODY in the red repro)
    expect(
      (hostDoc() as unknown as { activeElement: unknown }).activeElement,
    ).toBe(page.surface.host);

    // type through real key events: the focused textarea inserts text
    for (const ch of "hello") typeKey(page, ch);
    expect(page.app.getState().draft).toBe("hello");

    // a pending review first: advance the artifact, then request a review
    // of the delivered revision (the demo's scripted first path)
    click(
      page,
      centreOf(page.app.view(), "Advance artifact") as [number, number],
    );
    await page.settleAndRedraw();
    click(
      page,
      centreOf(page.app.view(), "Request review") as [number, number],
    );
    await page.settleAndRedraw();

    // submit through the real button; the shell records the typed feedback
    click(
      page,
      centreOf(page.app.view(), "Submit feedback") as [number, number],
    );
    await page.settleAndRedraw();
    expect(
      page.app
        .getState()
        .view.completedReviews.some((r) => r.feedback === "hello"),
    ).toBe(true);
  });

  it("scales the unit grid into readable cells in the host document", async () => {
    const page = await mountedPage();
    const stage = page.stage.host as unknown as HTMLElement;
    // the stage fits the container width (never wider than it)
    expect(Number.parseFloat(stage.style.width)).toBeLessThanOrEqual(400);
    // paper ground: high-contrast ink on a light stage
    expect(stage.style.cssText).toContain("background");
    // tambor's cellScale stage (wanna-1ha): root beside the surface, the
    // scale(k) wrapper inside the root
    const root = stage.firstElementChild as unknown as {
      firstElementChild: { style: { cssText: string } } | null;
    } | null;
    const wrapper = root?.firstElementChild ?? null;
    expect(wrapper?.style.cssText ?? "").toContain(
      `scale(${String(page.scale)})`,
    );
    // drawn text renders 1px pre-scale — one readable cell per unit
    const span = [
      ...stage.querySelectorAll("span"),
    ][0] as unknown as { style: { getPropertyValue(p: string): string } };
    expect(span?.style.getPropertyValue("font-size")).toBe("1px");
    expect(hostDoc().body.textContent).toContain("tambor review");
  });

  it("stays usable at a mobile-width container without horizontal scroll (wanna-hbm)", async () => {
    const page = await mobilePage();
    const stage = page.stage.host as unknown as HTMLElement;
    // the stage fits the 300px container: no horizontal scrolling
    expect(Number.parseFloat(stage.style.width)).toBeLessThanOrEqual(300);

    // pointer routing survives the smaller scale: the real button flow works
    click(
      page,
      centreOf(page.app.view(), "Advance artifact") as [number, number],
    );
    await page.settleAndRedraw();
    expect(page.app.getState().view.taskRevision).toBe(1);
  });
});
