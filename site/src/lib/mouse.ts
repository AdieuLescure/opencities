/** How far the view turns for each step of a mouse that is held, against a drag. */
const PACE = 0.5;
/** Some browsers report a jump of half a screen now and then. No hand moves a mouse this far between two pictures. */
const MOST = 250;

type Node = Pick<HTMLElement, "requestPointerLock" | "addEventListener" | "removeEventListener">;
type Page = Pick<Document, "pointerLockElement" | "exitPointerLock" | "hasFocus" | "addEventListener" | "removeEventListener">;

/**
 * Turns the view with the mouse alone, as games do: the pointer is hidden and held until Escape.
 * A browser only allows that after a click or a key, so `hold` is called from one.
 */
export function mouseLook(node: Node, page: Page, look: (dx: number, dy: number) => void, change: (held: boolean) => void) {
  let wanted = true, ours = false;
  const held = () => page.pointerLockElement === (node as unknown as Element);
  const move = (e: Event) => {
    if (!held()) return;
    const { movementX: x, movementY: y } = e as MouseEvent, cap = (v: number) => Math.max(-MOST, Math.min(MOST, v)) * PACE;
    if (x || y) look(cap(x), cap(y));
  };
  const changed = () => {
    // Escape means they want the pointer. A menu or another window only borrows it.
    if (held()) { wanted = true; ours = false; } else { if (!ours && page.hasFocus()) wanted = false; ours = false; }
    change(held());
  };
  node.addEventListener("mousemove", move);
  page.addEventListener("pointerlockchange", changed);
  return {
    held,
    /** From a click it always holds the pointer. From a key only if they didn't ask to have it free. */
    hold(clicked: boolean) {
      if (held() || !(clicked || wanted)) return;
      // Where it is refused, dragging still turns the view.
      try { void Promise.resolve(node.requestPointerLock()).catch(() => {}); } catch { /* the same */ }
    },
    /** Gives the pointer back for a map or a menu. */
    free() { if (held()) { ours = true; page.exitPointerLock(); } },
    dispose() { this.free(); node.removeEventListener("mousemove", move); page.removeEventListener("pointerlockchange", changed); },
  };
}
