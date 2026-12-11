// src/areas/workspace/index.ts
//
// The director's workspace: the pieces of the manage page that have moved out
// of it, and the TD console and setup checklist behind the tdConsole switch.
export { buildReportCsv } from './reportCsv'
export { ManageEmailTab } from './components/ManageEmailTab'
export { ManageStandingsTab } from './components/ManageStandingsTab'
export { EventConsole, type ConsoleEventInfo } from './components/EventConsole'
export { PublishRoundControl, type PublishApi } from './components/PublishRoundControl'
export { describeRound } from './publishWords'
export { SetupChecklist } from './components/SetupChecklist'
export { buildSetupSteps, type SetupSource, type SetupStepState } from './setupSteps'
export { useEventConsole } from './useEventConsole'
export { ConsoleAttentionList } from './components/ConsoleAttentionList'
export { ConsoleBackupPanel } from './components/ConsoleBackupPanel'
export { ConsoleReadyPanel } from './components/ConsoleReadyPanel'
