// Purpose: the tambor-rendered review demo app (wanna-72s) — the REAL shell
//   session mounted through tambor's widget vocabulary
// Responsibilities: open the shell via the headless consumer (the coordination
//   layer: typed outcomes, displayed-revision bookkeeping, fresh review),
//   build the per-app ops seam (makeOpsApp — never the global registry) over
//   the refresh/arm-fault handlers plus the demo-* shell actions
//   (actions.ts), name the widget refs the view carries (app.refs, for the
//   host's event router), and expose settle/armFault for hosts and tests.
//   Post-consolidation contract: registry entries are core effect
//   functions — `(ctx, ...args) => Effect[] | void`; handlers mutate the
//   state only by returning builtin effect vectors (`update` at the root
//   re-folds the demo state), the textarea editing vocabulary rides
//   tambor's own textareaEffects map, and the demo's ops unwrap the
//   corpus keypath step so the textarea's navigator-dialect `set` writes
//   and the slider's plain step writes walk one builtin seam (builtin
//   effect names cannot be registered).
// Rationale: tambor-y9d.2 descope ruling — no shell semantics are
//   re-implemented here: every command routes through the HeadlessReviewClient
//   over the public barrel, the port wrapper (port.ts) is declared
//   infrastructure, and this file adds only seam plumbing. Pattern reference:
//   tambor's logo example (per-app registry + view/dispatch/getState wire).
import { type EffectFn } from "@tambor/effects/dispatch.ts";
import { sliderRefs } from "@tambor/components/numeric/slider.ts";
import { textareaRefs } from "@tambor/components/textarea/textarea.ts";
import { textareaEffects } from "@tambor/components/textarea/effects.ts";
import { makeOpsApp } from "@tambor/interop/app.ts";
import { type DataOps, jsOps } from "@tambor/interop/ops.ts";
import { makeRegistry } from "@tambor/interop/seam.ts";
import { refHost, type RefHost } from "@tambor/refs.ts";
import type { Elem } from "@tambor/views/model.ts";
import { openHeadlessReview, type HeadlessView } from "../review-headless";
import type { OpenReviewSessionInput } from "@wanna/composition-shell";
import { registerShellActions, type AppHolder } from "./actions";
import { makeFaultPort, type FaultPort, type PortFault } from "./port";
import { initialTamborState, type ReviewTamborState } from "./state";
import { reviewTamborView } from "./view";

// the demo's path vocabulary, re-exported for hosts and UI-driving tests
export { DRAFT_PATH } from "./view";

/** The refs the view's widgets carry; the host's event router resolves them. */
const REFS: RefHost = refHost([textareaRefs, sliderRefs]);

/** The corpus keypath step, unwrapped to its plain key: the demo's ops
 * route the seam through jsOps with this one normalization, so the
 * textarea's navigator-dialect `set` writes and the slider's plain step
 * writes both walk the same builtin. */
function keyOf(step: unknown): unknown {
  return Array.isArray(step) && step[0] === "keypath" ? step[1] : step;
}

/** The demo's ops: jsOps over unwrapped keypath steps (no state
 * conversion; the steps are host data normalized once, at the ops). */
const DEMO_OPS: DataOps = {
  ...jsOps,
  get: (container, key) => jsOps.get(container, keyOf(key)),
  assoc: (container, key, value) => jsOps.assoc(container, keyOf(key), value),
  // dissoc is optional on DataOps; carry it only when jsOps has one
  ...(jsOps.dissoc
    ? {
        dissoc: (container: unknown, key: unknown): unknown =>
          jsOps.dissoc?.(container, keyOf(key)),
      }
    : {}),
};

/** Input the demo adds to the shell's open input: the artifact identity. */
type TamborOpenInput = OpenReviewSessionInput & { readonly artifactId: string };

/** The demo app wire: the tambor App shape plus the test/host affordances. */
export interface TamborReviewApp {
  /** the current tambor view (projection → widgets) */
  view(): Elem;
  /** the widget refs `view()` names — the event router needs them */
  readonly refs: RefHost;
  /** tambor seam dispatch — the same path a button click routes through */
  dispatch(batch: unknown): void;
  /** the plain-data state the view renders */
  getState(): ReviewTamborState;
  /** resolves when in-flight shell commands have refreshed the projection */
  settle(): Promise<void>;
  /** arm the demo's fault-injecting port wrapper */
  armFault(kind: PortFault, count: number): void;
}

/** The open-failure variants, surfaced verbatim from the shell construction. */
export type TamborOpenOutcome =
  | { readonly kind: "ready"; readonly app: TamborReviewApp }
  | {
      readonly kind: "rejected" | "unavailable" | "recovery_required";
      readonly reason: string;
    };

/** The per-app sync handlers: projection refresh and fault arming. Each
 * entry is data in, effects out — the state folds through the builtin
 * `update` at the root, applied by the ops state handler. */
function demoHandlers(faults: FaultPort): Map<string, EffectFn> {
  const r = makeRegistry();

  /** Fold a fresh projection snapshot (and outcome line) into the state. */
  r.set("refresh", (_ctx, view, outcome) => [
    [
      "update",
      [],
      (s: unknown) => ({
        ...(s as ReviewTamborState),
        view: view as HeadlessView,
        outcome: (outcome as string) ?? (s as ReviewTamborState).outcome,
      }),
    ],
  ]);

  /** Arm a port fault (the demo's storage-down / lose-ack buttons). */
  r.set("arm-fault", (_ctx, fault, count) => {
    faults.arm(fault as PortFault, count as number);
    return [
      [
        "update",
        [],
        (s: unknown) => ({
          ...(s as ReviewTamborState),
          outcome: `fault armed: ${String(fault)} × ${String(count)}`,
        }),
      ],
    ];
  });

  /** request-focus: the textarea's mouse-down asks for focus; the demo
   * keeps the contextual focus value in the state (focus_by_path). */
  r.set("request-focus", (_ctx, path) => [
    [
      "update",
      [],
      (s: unknown) => ({ ...(s as ReviewTamborState), focus: path }),
    ],
  ]);

  /** The textarea editing intents, applied by tambor's textareaEffects
   * map (each applier expands to the builtin update that re-runs the
   * corpus interpreter at apply time) — editing state (text via
   * DRAFT_PATH, caret via the extra map) is demo state; the shell
   * semantics stay untouched. */
  for (const [type, fn] of Object.entries(textareaEffects())) {
    r.set(type, fn);
  }

  return r;
}

/**
 * Open the tambor-rendered review demo over the real shell. The host's port is
 * wrapped by the demo's fault-injecting port (declared infrastructure); the
 * shell sees the same port contract either way.
 */
export async function openTamborReview(
  input: TamborOpenInput,
): Promise<TamborOpenOutcome> {
  const faults = makeFaultPort(input.port);
  const opened = await openHeadlessReview({ ...input, port: faults });
  if (!("client" in opened)) {
    return { kind: opened.kind, reason: opened.reason };
  }
  const client = opened.client;
  const state = initialTamborState(
    client.view(),
    client.view().taskRevision + 1,
  );
  // the settle chain: every tracked shell command extends the tail; every
  // settle() caller awaits the SAME chain, so concurrent callers (the mount
  // wire's re-draw and a test's assertion) never steal each other's work
  const tail: { promise: Promise<unknown> } = { promise: Promise.resolve() };
  const track = (p: Promise<unknown>): void => {
    tail.promise = tail.promise.then(
      () => p,
      () => p,
    );
  };
  // the registry closes over the holder (assigned once makeOpsApp returns)
  const holder: AppHolder = { app: {} };
  const registry = demoHandlers(faults);
  registerShellActions(registry, holder, () => client, track);
  const opsApp = makeOpsApp({ state, registry, ops: DEMO_OPS });
  holder.app.value = opsApp;
  const app: TamborReviewApp = {
    view: () => reviewTamborView(opsApp.getState() as ReviewTamborState),
    refs: REFS,
    dispatch: (batch: unknown) => {
      opsApp.dispatch(batch);
    },
    getState: () => opsApp.getState() as ReviewTamborState,
    settle: async (): Promise<void> => {
      await tail.promise;
    },
    armFault: (kind: PortFault, count: number) => {
      opsApp.dispatch([["arm-fault", kind, count]]);
    },
  };
  return { kind: "ready", app };
}
