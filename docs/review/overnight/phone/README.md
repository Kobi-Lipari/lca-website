# Phone page header and admin queue: before and after

Pictures for work list entries W06 and W14. "Before" is the current main build. "After" is the branch `claude/ov-phone` with the new switch `phoneHeaderCompact` turned on. Both were built the same way as the accessibility test build, with the navy header and footer family on, and served as plain files. The admin pictures use the fixture page the browser tests use, so the names and dates are made up.

## W06. Phone page header: title only

Below 640 px wide the standard page header drops the logo plate and keeps the back link, the title and the gold edge. The line of words under the title is held to one line and the padding is 12 px above and 14 px below. From 640 px up nothing changes.

| Picture | What it shows |
|---|---|
| `W06-before-membership-390.png`, `W06-after-membership-390.png` | Membership header, light. 201 px tall before, 140 px after. |
| `W06-before-membership-390-dark.png`, `W06-after-membership-390-dark.png` | The same, dark. |
| `W06-before-membership-320.png`, `W06-after-membership-320.png` | The same at 320 px. |
| `W06-before-membership-820.png`, `W06-after-membership-820.png` | At 820 px the header is the same before and after. |
| `W06-before-about-390.png`, `W06-after-about-390.png` | About LCA header, light (with the "Since 1915" mark). 202 px before, 164 px after. |
| `W06-before-about-390-dark.png`, `W06-after-about-390-dark.png` | The same, dark. |

Also in this entry, with no switch: the logo in the phone footer is drawn at 64 px, not 128 px.

| Picture | What it shows |
|---|---|
| `W06-before-footer-390.png`, `W06-after-footer-390.png` | The footer's brand block at 390 px. 236 px tall before, 172 px after. |

## W14. Admin queue: cards on phones

Below 640 px each Needs attention row is a card: a source tag and the waiting time, the title in bold, the detail line in gray, and an Open button at the right, 44 px tall. Items waiting 7 days or more keep today's amber time and get the filled button. From 640 px up the table stays.

| Picture | What it shows |
|---|---|
| `W14-before-queue-390.png`, `W14-after-queue-390.png` | The queue at 390 px, light. |
| `W14-before-queue-390-dark.png`, `W14-after-queue-390-dark.png` | The same, dark. |
| `W14-before-queue-320.png`, `W14-after-queue-320.png` | The same at 320 px. |
| `W14-before-queue-820.png`, `W14-after-queue-820.png` | At 820 px the table is the same before and after. |
| `W14-before-queue-1280.png`, `W14-after-queue-1280.png` | At 1280 px the table is the same before and after. |

## Not verified

- The club page header was not photographed. It uses the same standard page header, so it takes the same change, but the preview had no club data.
- Phone pictures were taken in a desktop browser at phone widths, not on a real phone.
