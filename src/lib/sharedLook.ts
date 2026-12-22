// src/lib/sharedLook.ts
//
// Three of the look and feel review's shared changes write one attribute each on <html>, and the rules in
// src/styles/sharedLook.css read them (an attribute selector, so with a switch off no rule of its part matches anything
// and nothing is drawn differently). src/main.tsx sets them before the first render.
//
//   data-quiet-header     quietHeader on (with pageHeaderSeal, whose plate it takes off): the thin gold rule under a page header
//   data-gold-action      goldForAction on: what is chosen is drawn in ink, not gold
//   data-loading-shapes   loadingShapes on: the grey of the loading shapes, and the scrollbar's room always kept

export interface SharedLookSwitches {
  readonly newLook: boolean
  readonly pageHeaderSeal: boolean
  readonly quietHeader: boolean
  readonly goldForAction: boolean
  readonly loadingShapes: boolean
}

/** Writes or removes the three attributes on `root`. Each is written only with its switch and the new look both on. */
export function applySharedLook(root: Element, features: SharedLookSwitches): void {
  const set = (name: string, on: boolean) => {
    if (on && features.newLook) root.setAttribute(name, '')
    else root.removeAttribute(name)
  }
  set('data-quiet-header', features.quietHeader && features.pageHeaderSeal)
  set('data-gold-action', features.goldForAction)
  set('data-loading-shapes', features.loadingShapes)
}
