// src/areas/live/textSize.ts
// The text size a live page is set in: held per page, handed to the tables by context.
import { createContext, useContext, useState } from 'react'
import { DEFAULT_TEXT_SIZE, readTextSize, writeTextSize, type TextSize } from './prefs'

export const TextSizeContext = createContext<TextSize>(DEFAULT_TEXT_SIZE)

/** The size the page is set in, for the tables to read. */
export function useTextSize(): TextSize {
  return useContext(TextSizeContext)
}

/** Holds the choice for a page and hands it to the menu and the tables. */
export function useTextSizeState(): [TextSize, (size: TextSize) => void] {
  const [size, setSize] = useState<TextSize>(() => readTextSize())
  const choose = (next: TextSize) => { setSize(next); writeTextSize(next) }
  return [size, choose]
}

