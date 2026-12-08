// functions/utils/emailLayout.ts
//
// The site's one email layout, kept in domain/mail/emailLayout.ts so the site can preview it too. Re-exported here
// unchanged, so every caller on the server and in the scheduled-jobs Worker keeps its import.
export * from '../../domain/mail/emailLayout'
