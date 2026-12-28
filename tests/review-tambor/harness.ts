// Purpose: the shared harness of the mounted review-tambor page tests (wanna-8ay)
// Responsibilities: open the real demo over a fresh fake-indexeddb store and
//   mount it into the jsdom document; locate widgets in the view tree; drive
//   the mounted surface with real pointer and keyboard events
// Rationale: page.test.ts and editing.test.ts drive the same mounted page; the
//   harness keeps that wiring in one place
import { IDBFactory } from "fake-indexeddb";
import { createReviewIndexDbPort } from "../../src/review-workbench/adapters/review-indexeddb";
import { openTamborReview } from "../../examples/review-tambor";
import {
  mountReviewDemo,
  type ReviewPageHandle,
} from "../../page/review-tambor/mount";
import { bounds } from "@tambor/views/model.ts";
import type { Elem } from "@tambor/views/model.ts";

const FIXTURE = {
  key: { sessionId: "page-session", taskId: "artifact-1" },
  policy: { policyVersion: "fixture-policy-1" },
  catalog: { catalogVersion: "fixture-catalog-1" },
  artifactId: "artifact-1",
} as const;

// The jsdom document, reached structurally (tambor's domhost convention).
export function hostDoc(): Document {
  return (globalThis as { document?: unknown }).document as unknown as Document;
}

// The MouseEvent constructor, reached structurally (jsdom supplies it).
function mouseCtor(): new (type: string, init: MouseInit) => unknown {
  const ctor = (globalThis as { MouseEvent?: unknown }).MouseEvent;
  if (typeof ctor !== "function") throw new Error("MouseEvent unavailable");
  return ctor as new (type: string, init: MouseInit) => unknown;
}

interface MouseInit {
  readonly clientX: number;
  readonly clientY: number;
  /** the held-button mask; a drag's pointermove carries 1 */
  readonly buttons?: number;
}

/** The view-tree walk, kept under the gate's per-function complexity cap by
 * splitting shape cases into small helpers. */
interface WalkNode {
  readonly type?: string;
  readonly eventType?: string;
  readonly handlers?: object;
  readonly text?: string;
  readonly drawable?: unknown;
  readonly drawables?: readonly unknown[];
  readonly x?: number;
  readonly y?: number;
}

/** The collected hits, per collector: the walk threads one array per target
 * kind so a textarea hit never pollutes a button lookup. */
const buttonHits: [number, number][] = [];
const textareaHits: [number, number][] = [];
/** the drawn origin of the slider track */
const sliderHits: [number, number][] = [];

/** Record the drawn centre of a matching button. */
function collectButton(
  node: unknown,
  n: WalkNode,
  text: string,
  dx: number,
  dy: number,
): void {
  if (n.type === "button" && n.text === text) {
    const [w, h] = bounds(node as Elem);
    buttonHits.push([dx + w / 2, dy + h / 2]);
  }
}

/** The KeyboardEvent constructor, reached structurally (jsdom supplies it). */
function keyCtor(): new (
  type: string,
  init: { key: string; ctrlKey?: boolean },
) => unknown {
  const ctor = (globalThis as { KeyboardEvent?: unknown }).KeyboardEvent;
  if (typeof ctor !== "function") throw new Error("KeyboardEvent unavailable");
  return ctor as new (
    type: string,
    init: { key: string; ctrlKey?: boolean },
  ) => unknown;
}

/** Record the drawn centre of the node answering `key-press` (the textarea's
 * shared `handlers` node), and the origin of the `mouse-down` handler node
 * (the slider track). */
function collectWidgets(
  node: unknown,
  n: WalkNode,
  dx: number,
  dy: number,
): void {
  collectTextarea(node, n, dx, dy);
  collectSlider(n, dx, dy);
}

/** Record the drawn centre of the node answering `key-press` (the
 * textarea's shared `handlers` node). */
function collectTextarea(node: unknown, n: WalkNode, dx: number, dy: number): void {
  const press =
    n.type === "handlers"
      ? (n.handlers as Record<string, unknown> | undefined)?.["key-press"]
      : undefined;
  if (press === undefined) return;
  const [w, h] = bounds(node as Elem);
  textareaHits.push([dx + w / 2, dy + h / 2]);
}

/** Record the origin of the `mouse-down` handler node (the slider track). */
function collectSlider(n: WalkNode, dx: number, dy: number): void {
  if (n.type === "handler" && n.eventType === "mouse-down") {
    sliderHits.push([dx, dy]);
  }
}

/** A node's child-carrying fields, flattened into one list. */
function childNodes(n: WalkNode): readonly unknown[] {
  const out: unknown[] = [];
  if (n.drawable !== undefined) out.push(n.drawable);
  if (n.drawables !== undefined) out.push(...n.drawables);
  return out;
}

/** Descend into a node's child-carrying fields. */
function walkChildren(n: WalkNode, text: string, dx: number, dy: number): void {
  for (const child of childNodes(n)) walkTree(child, text, dx, dy);
}

/** One view node: translate offsets accumulate; targets are collected. */
function visitNode(
  node: unknown,
  n: WalkNode,
  text: string,
  dx: number,
  dy: number,
): void {
  if (n.type === "translate") {
    walkTree(n.drawable, text, dx + (n.x ?? 0), dy + (n.y ?? 0));
    return;
  }
  collectButton(node, n, text, dx, dy);
  collectWidgets(node, n, dx, dy);
  walkChildren(n, text, dx, dy);
}

/** Depth-first walk over the view tree (null is the empty subtree). */
function walkTree(node: unknown, text: string, dx: number, dy: number): void {
  if (node == null) return;
  visitTree(node, text, dx, dy);
}

/** A non-null subtree: a child list or a single node. */
function visitTree(node: unknown, text: string, dx: number, dy: number): void {
  if (Array.isArray(node)) {
    for (const child of node) walkTree(child, text, dx, dy);
    return;
  }
  visitNode(node, node as WalkNode, text, dx, dy);
}

/** One fresh walk of the view; the hit lists hold what it found. */
function collect(view: Elem, text: string): void {
  buttonHits.length = 0;
  textareaHits.length = 0;
  sliderHits.length = 0;
  walkTree(view, text, 0, 0);
}

/** The drawn centre of the first button labelled `text`, in view coordinates. */
export function centreOf(view: Elem, text: string): [number, number] | null {
  collect(view, text);
  return buttonHits[0] ?? null;
}

/** The drawn centre of the textarea (its `key-press` handlers node). */
export function textareaCentre(view: Elem): [number, number] | null {
  collect(view, "");
  return textareaHits[0] ?? null;
}

/** The drawn origin of the slider track. */
export function sliderOrigin(view: Elem): [number, number] {
  collect(view, "");
  const at = sliderHits[0];
  if (!at) throw new Error("no slider track in the view");
  return at;
}

/** One pointer event at view coordinates, in client px through the surface. */
export function pointer(
  page: ReviewPageHandle,
  type: string,
  at: [number, number],
  buttons = 0,
): void {
  const surface = page.surface.host as unknown as {
    dispatchEvent(ev: unknown): boolean;
  };
  surface.dispatchEvent(
    new (mouseCtor())(type, {
      clientX: at[0] * page.scale,
      clientY: at[1] * page.scale,
      buttons,
    }),
  );
}

/** Pointer down+up at a drawn centre, in CLIENT pixels through the surface
 * (the mounted page's EFFECTIVE scale — fit-to-width may narrow CELL_SCALE). */
export function click(page: ReviewPageHandle, at: [number, number]): void {
  pointer(page, "pointerdown", at, 1);
  pointer(page, "pointerup", at);
}

/** One keydown through the surface (the real keyboard path). */
export function typeKey(
  page: ReviewPageHandle,
  key: string,
  ctrlKey = false,
): void {
  const surface = page.surface.host as unknown as {
    dispatchEvent(ev: unknown): boolean;
  };
  surface.dispatchEvent(new (keyCtor())("keydown", { key, ctrlKey }));
}

/** One mounted page over a fresh fake-indexeddb store. */
export async function mountedPage(): Promise<ReviewPageHandle> {
  return openMounted(400, 500);
}

/** One mounted page at a mobile-width container. */
export async function mobilePage(): Promise<ReviewPageHandle> {
  return openMounted(300, 500);
}

async function openMounted(
  width: number,
  height: number,
): Promise<ReviewPageHandle> {
  const indexedDB = new IDBFactory();
  const port = await createReviewIndexDbPort({ indexedDB }, FIXTURE.key);
  const opened = await openTamborReview({
    port,
    key: FIXTURE.key,
    policy: FIXTURE.policy,
    catalog: FIXTURE.catalog,
    artifactId: FIXTURE.artifactId,
  });
  if (!("app" in opened)) throw new Error(opened.reason);
  const doc = hostDoc();
  const container = doc.createElement("div");
  doc.body.appendChild(container);
  return mountReviewDemo(doc as never, container as never, opened.app, [
    width,
    height,
  ]);
}
