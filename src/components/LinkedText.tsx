// Plain text with its http and https addresses drawn as links. Nothing else in
// the text is read as markup.

// An address ends before a space or an angle bracket, and not on punctuation
// that closes the sentence or a bracket around it.
const ADDRESS = /(https?:\/\/[^\s<>"]*[^\s<>"'.,;:!?)\]}])/g

export function LinkedText({ text }: { text: string }) {
  // Split on a capturing group, the addresses are the odd entries.
  return text.split(ADDRESS).map((part, i) => (i % 2 === 0 ? part : (
    <a key={i} href={part} target="_blank" rel="noopener noreferrer nofollow" className="break-all font-medium text-ink underline underline-offset-2">
      {part}
    </a>
  )))
}
