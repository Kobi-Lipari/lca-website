// src/lib/calmSurfaces.ts
//
// The calmSurfaces switch writes one attribute on <html>, data-calm-surfaces, and the rules in
// src/styles/calmSurfaces.css read it (an attribute selector, so with the switch off no rule of that file matches
// anything and nothing is drawn differently). src/main.tsx sets it before the first render.

/** Writes or removes data-calm-surfaces on `root`. It is written only with calmSurfaces and the new look both on. */
export function applyCalmSurfaces(root: Element, features: { readonly calmSurfaces: boolean; readonly newLook: boolean }): void {
  if (features.calmSurfaces && features.newLook) root.setAttribute('data-calm-surfaces', '')
  else root.removeAttribute('data-calm-surfaces')
}
