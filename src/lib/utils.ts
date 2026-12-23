import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

/** Pictograms, their modifiers and the joiners between them. The signs that are also plain text (©, ®, ™) stay, as do digits. */
const EMOJI = /(?![\u00a9\u00ae\u2122])\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|\u200d|\ufe0f|\u20e3|[\u{e0020}-\u{e007f}]/gu

/** A title without its emoji (newsLeadCard), and without the gap each leaves behind. May be empty, for a title of emoji alone. */
export function withoutEmoji(title: string): string {
  return title.replace(EMOJI, '').replace(/\s+/g, ' ').replace(/ ([,.!?:;])/g, '$1').trim()
}

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
