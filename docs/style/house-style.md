# House style for the words on the site

One page. It applies to everything a visitor reads: headings, buttons, labels, messages and the fine print.

## The short rules

1. **Sentence case.** Capitalize the first word and proper names only. Write "Board and regions", "State champions", "Annual meeting", "Membership help". Do not use Title Case for headings, buttons, menu items or labels.
2. **"US Chess", never "USCF".** In anything a visitor reads, write "US Chess" ("US Chess ID", "US Chess rated"). Code names, file names and older records may keep the old letters; the words on screen may not.
3. **Dates carry the weekday.** Write "Saturday, December 19", not "12/19" or "Dec 19". Add the year only when it is not this year or the next.
4. **Spell out time controls.** Write "60 minutes each, plus 30 seconds a move", not "G/60+30". Write "90 minutes each, with a 5 second delay", not "G/90;d5". Where the short form helps an experienced player, put it after the spelled-out words, never in place of them.
5. **Seventh grade reading level on pages for parents.** Short sentences. Everyday words. One idea to a sentence. Say what the child needs to do, what it costs and what to bring before anything else. Read a paragraph aloud: if you stumble, cut it.
6. **American spelling.** "Honor roll", "color", "organize", "center". Not "honour", "colour", "organise", "centre".
7. **No developer-sounding messages.** Say what happened and what to do next, to a person. Not "The map is not shown here." Not "Request failed (500)." Not "null", "undefined", "payload", "endpoint", "token", "slug" or "seat" on a page a visitor sees.

## Chess words

Use the word a newcomer would understand first, and link the chess word to the glossary page when that page is switched on.

| Say | Not | Notes |
| --- | --- | --- |
| US Chess rated | Rated (alone) | Say who rates it the first time on a page. |
| Approved by US Chess | Sanctioned | If "sanctioned" must stay, link it to the glossary. |
| Run by another group | Partner event, External | A short tag may stay if it links to the glossary. |
| Run by LCA or one of its clubs | LCA hosted | |
| Quick and regular rating | Dual | "Dual rated" links to the glossary. |
| The group you play in | Section | Say "section (the group you play in)" the first time. |

The glossary page defines: Rated, Unrated, Sanctioned, Dual rated, Time control, Section, Bye, Partner event, LCA hosted, External, Round, Swiss and Quad.

## Messages and forms

- Say the problem in plain words under the field it belongs to: "Enter your email address." Not "Invalid input."
- Never blame the person. "That message didn't send. Check your connection and try again."
- Name the next step on the button or in the sentence: "Try again", "Log in", "Send message".
- A form that fails shows one summary at the top, with a link to each field that needs a change, and moves the focus to the first one.
- One primary button color: navy.

## People

Pages never name a private person. A role ("the treasurer") is fine. A name appears only where the person has agreed to be listed, such as the board page.

## Where this is checked

The wording that tests pin lives in `test/unit`. When a sentence changes, change its test in the same commit.
