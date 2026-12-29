// Cards tell the keyboard and the command palette what they can do. One place, so a shortcut, a menu item
// and a button always run the same code.
export interface CardActions {
  label: string;
  toggle?: () => void;
  edit?: () => void;
  history: () => void;
  comments: () => void;
  change?: () => void;
  react?: () => void;
  copy: () => void;
  trash?: () => void;
  restore?: () => void;
}

const cards = new Map<string, CardActions>();
export function registerCard(id: string, actions: CardActions) {
  cards.set(id, actions);
  return () => { if (cards.get(id) === actions) cards.delete(id); };
}

const elements = () => [...document.querySelectorAll<HTMLElement>("[data-post]")];
const TOP = 96;

/** The post the reader is on: the focused one, the one open in the side panel, or the first one in view. */
export function currentCard(openPost: string | null): { id: string; element: HTMLElement; actions: CardActions } | null {
  const all = elements();
  const element = document.activeElement?.closest<HTMLElement>("[data-post]")
    ?? all.find((el) => el.dataset.post === openPost)
    ?? all.find((el) => el.getBoundingClientRect().bottom > TOP + 60 && el.getBoundingClientRect().top < window.innerHeight - 120);
  const id = element?.dataset.post, actions = id ? cards.get(id) : undefined;
  return element && id && actions ? { id, element, actions } : null;
}

/** Moves to the next or previous post. From nowhere, it starts at the first one in view. */
export function moveToCard(step: 1 | -1, openPost: string | null) {
  const all = elements(), focused = document.activeElement?.closest<HTMLElement>("[data-post]");
  const start = focused ?? all.find((el) => el.dataset.post === openPost);
  const target = start ? all[all.indexOf(start) + step] : currentCard(null)?.element ?? all[0];
  if (!target) return;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "start" });
}
