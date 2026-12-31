import assert from "node:assert/strict";
import test from "node:test";
import { mouseLook } from "../src/lib/mouse.ts";

/** A page that holds the pointer the way a browser does. */
function page(refuse = false) {
  const doc = new EventTarget(), node = new EventTarget(), seen = [], states = []; let asked = 0;
  const set = (e) => { doc.pointerLockElement = e; doc.dispatchEvent(new Event("pointerlockchange")); };
  Object.assign(doc, { pointerLockElement: null, hasFocus: () => doc.focus ?? true, exitPointerLock: () => set(null) });
  node.requestPointerLock = async () => { asked++; if (refuse) throw new Error("no"); set(node); };
  const mouse = mouseLook(node, doc, (x, y) => seen.push([x, y]), (h) => states.push(h));
  return { doc, node, seen, states, mouse, asked: () => asked, set, move: (movementX, movementY) => node.dispatchEvent(Object.assign(new Event("mousemove"), { movementX, movementY })) };
}
test("the mouse alone turns the view once it is held, without any button", () => {
  const p = page(); p.move(40, 10); assert.deepEqual(p.seen, []);
  p.mouse.hold(false); p.move(40, -10); assert.deepEqual(p.seen, [[20, -5]]); assert.deepEqual(p.states, [true]);
  p.move(4000, 0); assert.ok(p.seen[1][0] <= 125);
});
test("Escape frees the pointer until the next click, and a map only borrows it", () => {
  const p = page(); p.mouse.hold(false); p.set(null); p.mouse.hold(false); assert.equal(p.mouse.held(), false);
  p.mouse.hold(true); assert.equal(p.mouse.held(), true);
  p.mouse.free(); assert.equal(p.mouse.held(), false); p.mouse.hold(false); assert.equal(p.mouse.held(), true);
  p.doc.focus = false; p.set(null); p.doc.focus = true; p.mouse.hold(false); assert.equal(p.mouse.held(), true);
  p.mouse.dispose(); assert.equal(p.mouse.held(), false); const n = p.seen.length; p.doc.pointerLockElement = p.node; p.move(9, 9); assert.equal(p.seen.length, n);
});
test("a browser that refuses to hold the pointer breaks nothing", async () => {
  const p = page(true); p.mouse.hold(true); await new Promise(setImmediate); assert.equal(p.asked(), 1); assert.equal(p.mouse.held(), false);
});
