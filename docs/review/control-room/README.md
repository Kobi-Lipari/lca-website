# Control room: three designs to choose from

The owner asked for a full dashboard of website health, wellness and controls in Admin. These are three clearly different ways to lay it out, as working mock pages with pictures. Nothing here is built into the site yet. Every number, time and seat on the pages is made up.

All three show the same things and keep the same safety rules. They differ only in where things sit.

## The chosen design: option 1 with a summary first

The owner chose option 1 and asked for the idea of option 3 inside it, kept light. So the page keeps its three tabs and gains a first tab, Summary, which is what opens. It lists only what needs you, what is paused, what is coming up and a few things worth a look this week. Each line has one button that opens the right tab and scrolls to the exact place, which is ringed in gold for a moment. On a good day the Summary is one line: all is well. There is no separate Switchboard page.

Mock page: `mocks/chosen-summary.html`. Pictures: `chosen-summary-*` (the opening view) and `chosen-summary-click-through-*` (after pressing "See in Health" on the Facebook line).

![The chosen design, computer, light](img/chosen-summary-1280-light.jpg)
![After a click through, phone, dark](img/chosen-summary-click-through-390-dark.jpg)

## The options, recommended first

1. **Three tabs (recommended).** One page, Site health, with one line at the top that says whether all is well, then three tabs: Health, Controls and Wellness. Easiest to learn, works best on a phone, and each tab can be built and turned on by itself.
2. **One board.** One long page, Control room, where every part of the site is a card that carries its state, its numbers and its own pause. Best for seeing everything at once on a big screen, but long on a phone and harder to build in steps.
3. **Problems first.** A short brief that lists only what needs you, what is paused and what is coming up, with everything that works folded away, and a second page, Switchboard, that is one table of every control. Calmest on a good day, but it takes two pages and health details sit one press away.

## What every option has

- **One line** at the top: "All is well" or "3 things need a look", with when it was last checked.
- **Health:** website, database and scheduled jobs; connections (Facebook, Instagram, email sending and bounces, mail archive, payments, sign-in, US Chess lookups), each with "failing since" and "How to fix it"; storage and use limits.
- **Controls:** pauses for email, new sign-ups, payments, scoresheet scanning and public forms, each with the message visitors see and a time to turn back on by itself; the site notice banner with a start and an end; scheduled changes; run or retry a job; who gets which alert; who holds admin and who has the second sign-in step; every switch with who changed it, when and why.
- **Wellness:** memberships joining and lapsing, event sign-ups beside last year, stuck payments, unanswered messages, stale listings.
- **Safety:** every change opens a confirm step that asks for a reason and the code from the second sign-in step, and writes a line to the activity log. Keys are never shown or typed on the page. Observers see everything and can change nothing.

## The pictures

In `img/`, named `<page>-<width>-<light or dark>.jpg`, at 1280 wide (computer) and 390 wide (phone).

| Pictures | What they show |
|---|---|
| `option-1-health-*` | Option 1, Health tab |
| `option-1-controls-*` | Option 1, Controls tab |
| `option-1-wellness-*` | Option 1, Wellness tab |
| `option-1-confirm-*` | The confirm step, asked before pausing payments. It is the same in every option. |
| `option-1-observer-*` | What an observer sees: everything shown, every control switched off. Also the same in every option. |
| `option-2-board-*` | Option 2, the whole board |
| `option-3-brief-*` | Option 3, today's brief |
| `option-3-switchboard-*` | Option 3, the Switchboard |

![Option 1, Health, computer, light](img/option-1-health-1280-light.jpg)
![Option 2, the board, computer, dark](img/option-2-board-1280-dark.jpg)
![Option 3, the brief, computer, light](img/option-3-brief-1280-light.jpg)
![The confirm step, phone, light](img/option-1-confirm-390-light.jpg)

## Trying the mock pages

Open any file in `mocks/` in a browser. The switches, tabs, "How to fix it" lines and the confirm step all work. A confirmed change only redraws the page. Add `?theme=dark` for the dark look and `?view=observer` for what an observer sees.

## What the pictures can and cannot show

- The mock pages are plain pages made for this review. They use the admin colors and layout but not the site's own parts or its typeface, so small details of spacing and lettering will differ in the real build.
- The real page will only show a check that the site can truly make. Some lines on the mock (the saved copy of the database, page requests against a daily limit) depend on what the host reports and may be worded differently or left out.
- Pausing is not built. It waits for the owner's choice of design.

