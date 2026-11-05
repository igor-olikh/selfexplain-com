const FIELD = "textarea:not([readonly]):not([disabled])";
const SECONDARY = ".steer, .mastery-edit";
const KEEPS_FOCUS = "button, a, label, textarea, .page";

function pickField(root: HTMLElement, last: HTMLTextAreaElement | null) {
  const fields = [...root.querySelectorAll<HTMLTextAreaElement>(FIELD)].filter(
    (f) => f.offsetParent !== null
  );
  if (last && fields.includes(last)) return last;
  const main = fields.filter((f) => !f.matches(SECONDARY));
  return main.find((f) => !f.value) || main[0] || null;
}

/** Dictation and paste land where the cursor is, so a re-render must not leave it on the page body. */
export function keepFocus(root: HTMLElement) {
  if (!window.matchMedia("(pointer: fine)").matches) return;
  let last: HTMLTextAreaElement | null = null;
  let released = false;

  document.addEventListener("focusin", (e) => {
    if (e.target instanceof HTMLTextAreaElement) last = e.target;
  });
  document.addEventListener("pointerdown", (e) => {
    released = !(e.target as Element).closest(KEEPS_FOCUS);
  });

  new MutationObserver(() => {
    if (released || document.activeElement !== document.body) return;
    pickField(root, last)?.focus({ preventScroll: true });
  }).observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["disabled", "readonly"],
  });
}
