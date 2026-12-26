// src/lib/fileFailure.ts
//
// Whether an error is a page's own file that would not come, in the words the browsers and the build loader use.

const FILE_FAILURE = /dynamically imported module|importing a module script failed|unable to preload|loading (?:css )?chunk/i

export function isFileFailure(error: unknown): boolean {
  return error instanceof Error && FILE_FAILURE.test(error.message)
}
