// functions/utils/mail/helpRepliesSwitch.ts
//
// The server half of the helpReplies switch: a constant and its comment, and nothing else. The functions and the mail
// archive Worker cannot read src/lib/features.ts, so the two are changed together. Each caller reads the constant
// inside its function, at each call, so a test can turn it on through a getter on the mocked module. This file imports nothing.

/**
 * Set: an emailed reply about a help request is filed with that request. The emails the site sends a person about
 * their request then carry a reply address that names the request (functions/utils/mail/helpReplies.ts), and the mail
 * archive Worker files a reply that arrives at such an address (domain/mail/helpReply.ts has the rules). Unset, the
 * emails keep their usual reply address and the Worker files nothing, whatever address a message arrives at. Turned on
 * with helpReplies in src/lib/features.ts, in the same change; test/unit/help-reply-rules.test.ts holds the two equal.
 * The Worker is deployed from the same code, so it follows the same constant.
 */
export const HELP_REPLIES_ON = false
