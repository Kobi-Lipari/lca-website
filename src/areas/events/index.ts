// src/areas/events/index.ts
//
// The events area's library code: the tournament feed, scholastic events,
// tournament status labels, the US Chess upload files, pasted champion lines
// and the grade confirmation's ticks, and the two components other areas
// draw (the grade boxes and the section rules editor). Re-exports this area's
// own modules only, so importing it never pulls in another area.
export * from './champions'
export * from './chosenEntry'
export * from './clearinghouse'
export * from './gradeConfirm'
export * from './scholastic'
export * from './tournamentStatus'
export * from './uschessUpload'
export { GradeConfirm } from './components/GradeConfirm'
export { SectionRulesEditor } from './components/SectionRulesEditor'
export { PrizeWinners } from './components/PrizeWinners'
export { UsChessUploadPanel } from './components/UsChessUploadPanel'
export { PromoteSheet } from './components/PromoteSheet'
