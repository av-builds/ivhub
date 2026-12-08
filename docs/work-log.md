# IV Hub work log (plain English)

This log covers the recent redesign and hardening work on the live site (av-builds.github.io/ivhub) and its database. Everything below went into pull request #59 on the branch `claude/redesign-theme`, which you merge by hand.

## Features and fixes already finished and pushed

1. **Youth Congregation fix.** Found why the Youth Congregation toggle did not behave. The button now controls the MPH duties. Existing Fridays stay ON, and it applies to Fridays only.
2. **Walk-in attendance.** Team Leads can add people on the day while attendance is open. Anyone on either team can be added. Choosing a duty is optional. The lead ticks "In uniform". The person can be changed to Present later, and the entry is counted and tagged as a walk-in.
3. **AV Team top bar.** Rebuilt in the same style as Team A and B. My Duties and Duty Stats were removed completely. All six pages sit in order with shorter labels and the AV colour.
4. **Hub top bar.** Same block-and-dropdown style as the team pages, with the logo only, deep sea blue, fading on scroll, and buttons on the right.
5. **Full screen button.** Added to every page.
6. **Everything is a parallelogram.** Buttons, inputs, table rows, menus, dropdowns, the bell, search and the team switcher now use the slanted shape. The exceptions are profile pictures, the seal, status dots and checkboxes. The dropdown menus open as a stack of same-width slanted blocks that line up with the title.
7. **Test and build fix.** CI was crashing because the browser cache did not match, so the workflow now always installs the browser it needs.
8. **Sitewide type scale.** Text is lighter and larger in the same typeface. Capitals are kept with tamer letter spacing, and text is padded away from the slanted edges. Checked on laptop and phone, in dark and light.
9. **Visual audit fixes.** A page-by-page visual check turned up clipped dropdowns, light-theme colour problems, small phone tap targets and chip wrapping. All were fixed in a new shared style file, `ivfix.css`.
10. **My Profile page.** People can change their own name and details and manage their own away dates.

## Database changes already applied to production (all additive, no data deleted)

- Walk-in attendance support, and walk-in totals counted per member and team.
- Self-service profile functions for My Profile, including a safe rename.
- December 2026 events (9 added).

## Security and bug sweep

- **Sweep result:** the whole site was combed by several reviewers. 78 findings were confirmed after a second round of independent checking. About 4 were high, about 20 medium and the rest low.
- **High-severity items:**
  - Old plaintext passwords in the AV users table.
  - Every signed-in user being able to read all member contact details.
  - A roster save wrongly reported as failed.
  - A stored cross-site-scripting hole through the "away" dates.
- **Fixes are in progress now.** Six agents are working in parallel on separate files: the database, the invite-user function, the Hub page, the team pages, the AV and division pages, and the shared menu/theme/CI code. They had been stopped once by your usage limit and were restarted.

## Still to do

1. Collect the six agents' results, regenerate Team B from Team A, run the full test suite, and commit and push to PR #59.
2. Test every feature on the site and fix whatever fails.
3. Run a second full sweep after the fixes.

I will report honestly on what was fixed, what was skipped and why, and every database or function change I made.

## Update: fixes pushed, Satada built

- **Bug and security fixes.** The Hub, Team A and B, AV, division pages and shared code fixes are pushed. Examples are the roster save wrongly reported as failed, the away-date script injection, and the AV admin panel no longer reading passwords. The invite-user function is live as version 14, with throttled password resets and division roles.
- **Database.** Log entries are stamped with the real user. The old plaintext passwords are replaced with a placeholder. The rank function knows the division roles. The rest (team-scoped writes, checklist tables, and others) is waiting on a Supabase confirmation prompt.
- **Satada.** Either Team Lead can add a satada week (Sunday to Saturday) with an owner team per night. Both leads see all seven nights. Only the owner team rosters a night, and the other lead can take it over. The cycle's own Fridays and Paanch Baar Saal are not created that week. Friday keeps its MPH options. Satada nights count as normal majalis in attendance and reports.
- **Yearly roster.** From next year you send the jamati roster and I enter the majalis dates, including satada weeks.

## Update: Weekday Team Leads
- **Role and records.** A new Weekday Team Lead role, assignable by Facilitators on top of a normal role. Weekday attendance is kept in its own tables, separate from normal attendance.
- **Weekday page.** Leads search a name, pick a duty from the full list, and it is recorded as an Extra Duty. Duties a person cannot do are blocked. Several leads can share a day. Close Up asks for confirmation and submits; late edits are allowed until midnight.
- **Privacy.** A weekday lead sees only names, teams and cannot-do duties. The database blocks them from reading member, roster and attendance data.
- **Hub.** Facilitators and above get a Weekday Attendance page. Volunteers see an Extra duties line in My Profile and My Duties.
- **Team pages.** Cannot-do duties are set in each member's People profile. Attendance reports have an Extra Duty column.
- **Invite function.** Now at version 16, with the new role.

## Update: feature testing pass (Job 2)

Seven agents tested every feature area and fixed what failed. Fixed counts and the headline items:

### hub-accounts: 12 fixed, 5 left
- Sign-in could be double-fired, threw silently on a dropped connection (no message, unhandled rejection), accepted an empty password, said 'username' for an email field, and showed errors in green for 8s after using the reset link
- Session ending by itself (SIGNED_OUT event) left the previous person's member directory, accounts list, audit rows and typed password in memory/DOM for the next sign-in on that page
- Sign-out could hang forever when the audit write never returned (dead connection)
- An expired or already-used invite/reset link dropped the person on a bare sign-in box with no explanation and the error hash left in the URL
- Own row in Admin Logins was labelled 'outranks you'
- Invite User accepted invalid addresses like 'a b@c', and double click sent two invites (button label could also get stuck on 'Sending…')
- Account edit panel let you pick a person already linked to another login; the database unique index then failed with the unhelpful 'it already exists'
- Volunteer Logins saved a future or ancient date of birth (future DOB made them a 'child') and any text as a phone number; Data Management edit panel also accepted any phone text
- Data Management add member allowed 200-character names and silent exact duplicate names; deleting a member who has a login gave no hint the login stays
- My Profile: detail saves went to the server with bad email, phone or a future date of birth; rename had no length check and a raw TypeError when offline
- Top bar and profile role label depended on array order, so a Team A Lead who also holds Weekday Team Lead could read as 'Weekday Team Lead'
- At 390px Admin Logins and Account Linking scrolled sideways when a name or email had no break points (page width 794 and 782)

### hub-rosters: 6 fixed, 3 left
- Weekday Attendance page scrolled sideways by about 260px on a phone when a member name, duty or added-by name was long
- My Duties page overflowed horizontally (up to 600px) with long unbroken names, in the hero, summary line, duty cards and notes
- A failed duty read was cached indefinitely (including the no-connection warning), so duties stayed missing until a realtime event
- When duties could not be loaded, the dashboard said 'Nothing on your list yet', the dashboard My Duties card said 'No upcoming duties', and the search said 'Enjoy the break'
- Unguarded localStorage reads and writes (My Duties name, sign-out) throw in private windows or with blocked site data, breaking the search and sign-out
- After sign-out, Satada weeks, Weekday Attendance rows, cached duties and the home dashboard stayed in memory and in the DOM for the next person to sign in on the same page

### team-pages: 12 fixed, 4 left
- Double or rapid taps on an attendance button counted the mark twice in the lifetime totals (P then L quickly left present 1 and late 1 for one mark)
- Double press on Generate ran two builds at once, each saving its own random roster, so the screen and the database could hold different rosters
- Double click on Add Event could fire two inserts (second shows a duplicate error after success); double click on Post posted the announcement twice
- Toast after building one event showed HTML entities literally (Built Quiz &lt;b&gt;Night...) because esc() was applied to a textContent toast
- Walk-in dialog: after picking someone, typing a different name left the old person selected, so Add saved the wrong person
- Stand-in (volunteer) dashboard had dead or leaking buttons: Roster and Open announcements went nowhere, Export offered a roster export
- Cover panel text promised swapping people, which the panel cannot do
- Attendance list header said On duty tonight on past and future events
- Day dialog on the calendar could pop back open after being closed while the other team's day was still loading
- Away badge and Has away-dates filter counted past dates, so people looked unavailable forever
- Long duty names clipped in attendance rows at 390px, and P/L/J/N targets were small on touch
- Hero clock label clipped by the slanted corner on phones (stand-in dashboard)

### av: 12 fixed, 4 left
- nav() permission check used a one-argument _has, so developer perms were not seen as owner unless CU.role was set. It also read raw unnormalised perms, unlike applySession.
- Realtime change to the signed-in user's app_users row replaced CU.perms with the legacy list. That dropped profile-granted perms and could bounce a user to the Hub. The fall-back-to-dashboard check also ignored av_atl, av_yatl, av
- Day card view showed 'MPH congregation / Not assigned yet' on a Friday whose MPH was cancelled. It hid the MPH duty on a non-Friday day that an admin had given MPH, though the calendar cell showed it.
- Marking someone busy always toasted 'cover assigned' even when nobody could cover.
- A training could be created with the same person as trainee and trainer, and a second training could be added on a date that already had one. The duplicate was saved but hidden.
- Upcoming Majalis row showed a dangling ' · ' when the majalis has no time.
- A volunteer's 'Days done' counted future rostered days.
- A volunteer's 'My busy dates' ignored away dates they set in the Hub.
- Roster DELETE from another device was ignored when the local day was manual, leaving a stale lock. The Dashboard 'Next 7 days' did not refresh on any roster realtime event.
- DB Status and Regenerate buttons were shown to plain av_team volunteers.
- After ticking or unticking a weekday, the 'no availability' badge and counts in People did not refresh.
- Audit log entries could appear twice, because in-memory and DB timestamps differ in format ('Z' vs '+00:00') and the string comparison never matched.

### divisions: 11 fixed, 5 left
- Generated division pages did not load the shared css stack (ivshape, ivtype, ivfix, newer ivtheme version), so on phones the floating theme/fullscreen buttons covered the Hub button and the look differed from the rest of the site
- Page titles on phones were cut off with an ellipsis (SAFETY &..., ANCILLAR..., TRAINING & DEVELOP...)
- Division names containing & were written as raw & in title, heading and deny message
- Safety: People and numbers availability table overflowed the sheet on desktop with a long name (Fri to Sun hidden); on phones the weekday buttons were squashed and the Sunday one clipped by sitewide last-column padding
- Safety light mode: the remove (x) button on a person was invisible (white on white) and Reset this day was pale pink with poor contrast
- Safety: quickly clicking the month arrows let an older slower load overwrite a newer one, so grid and data could disagree
- Safety: double-clicking Add or Auto-fill sent duplicate or conflicting writes (a second Add used stale people and could drop the first)
- Safety: a roster row whose data lacked a people array (or was null) made opening that day throw
- Safety: if saving headcounts succeeded but availability failed, the headcounts were saved in the database but not shown
- Setup: pressing Enter repeatedly while saving fired several password updates; a later failed call could replace the success screen with the expired-link screen
- Setup: show-password eye button and Create account button were under 44px tall

### weekday-and-shared: 16 fixed, 3 left
- Phone header squashed: title shrank to 'W...' and subtitle wrapped in a 35px column because Hub, Sign out and the floating theme/full-screen buttons shared one row
- Team chip text (Team A / Team B / No team) was pale blue on white in light theme, nearly unreadable
- Stale response bug: switching the view day quickly let a slow earlier day overwrite the newer day's duties and lead banner
- Network exceptions (offline throw) from loadDay, search, add, remove, join and close-up were unhandled and could leave the Add button disabled or the page silent
- A failed day load showed the misleading 'No extra duties added on this day'
- Midnight rollover missed when viewing tomorrow's date (page became editable 'today' with stale data); sleeping phones and background tabs never rolled over or refreshed
- Past days said 'Not submitted yet. Close up when you are done.' and heading 'Today's extra duties' although they are read-only
- Same duty typed under Other in a different case (door greeter vs Door Greeter) created a near-duplicate row, and typing a duty key such as nandi_passing bypassed the cannot-do block
- Keyboard: choosing Other did not move focus to the text box, and Enter in it did nothing
- Focus was lost to the page body after Close Up submitted (the button hides)
- Duty dialog buttons were only reachable after scrolling the 23 option list on a phone
- Long unbroken names overflowed rows, options and toasts
- Duty text in each entry was squashed to 'Nand' because the class name .duty collides with the team pages' .duty rule
- Weekday search rows, entries, duty options, lead banner and read-only bar were still rounded boxes while everything else leans; Hub, Sign out, Join and Remove buttons showed no fill; light theme rows were invisible white on white
- JS error 'Failed to execute contains on Node' on every window resize while a popup was open, so resize did not close it
- Space key counted as a typeahead letter inside an open menu

### database-roles: 0 fixed, 6 left


## Update: second sweep (Job 3)
- **Sweep.** Eight reviewers combed the site again and every finding was independently challenged. 40 were confirmed.
- **Database fixes applied.**
  - A Weekday Team Lead who also holds a normal role keeps their duties, members and attendance.
  - Rosters are keyed by event, so two events on one day can each hold a roster.
  - Weekday attendance stamps can't be forged by editing a row.
  - Checklist ticks record the real signed-in user.
  - Weekday attendance now sends live updates.
- **Front-end fixes.**
  - A failed reload no longer wipes the team page.
  - Cards, rows and the AV sidebar work from the keyboard.
  - Nested dialogs and the Safety sheet manage focus properly.
  - Missing button labels were added.
  - Phone layout fixes on the weekday, Satada and roster pages, and the readability of the red cannot-do chip.
  - The weekday page no longer shows "Updated after close-up" after joining a shift.
  - The delete-member warning mentions weekday history.
  - Admin stats are paged.
  - The weekday-team tests run in CI.
- **Left for the owner.** Hiding members' phone, email, date of birth and notes from ordinary signed-in users; AV and division leads writing both teams' data; script signatures on the Supabase library; a per-address limit on password resets; closing anonymous database grants.

## Update: AV and division leads no longer write team data
Only Team Leads and Youth Team Leads (for their own team) and Facilitators and above can now write members, events, rosters, attendance, announcements and the cycle settings. AV and division leads only read those tables on their pages, so nothing they use changed. Tested with real accounts in a rolled-back simulation.

## Update: password reset limit
Requests for a password reset are now limited per origin (6 per 10 minutes), per address (one mail per 10 minutes) and overall (100 mails per 10 minutes). The counters live in a private table the browser can't read or write, so nobody can plant fake entries to trigger or dodge the limit. The reply stays the same for every request. The invite function is live as version 17.

## Update: feature testing pass 2

### hub-everything: 12 fixed, 6 left
- Deleting a satada left its iv_roster rows behind (iv_roster has no FK or cascade to iv_events), although the confirm said rosters are deleted with it
- Moving a satada night (single or whole-week swap) to the other team left an empty roster row from the old team in place, so the new team's lead inherited a blank built roster
- A satada night with a null team crashed the whole satada panel render (e.team.toLowerCase())
- An existing Team A/B volunteer could not be made a Weekday Team Lead from the Hub at all: linked volunteers are hidden from Admin Logins and Volunteer Logins had no role control
- A Facilitator opening or linking an account holding AV or division roles got a cryptic 'A Facilitator may only assign Team A, Team B...' error for even a display-name or link change (verified with a rolled-back simulatio
- Linking your own login to a member showed 'Linked.' although profiles_guard silently kept the old link (row is returned with the old value)
- Weekday Team Leads had no Quick Access card on the Hub home, so a pure wd_tl saw only an empty duties box
- Pure Weekday-only logins saw misleading 'nothing rostered yet' / 'no lead listed' because the restrictive wd_limit_* policies return empty sets for rosters and members
- Weekday Attendance: overlapping range loads could draw an older answer over a newer one, and a range over 1000 rows was silently truncated by the database cap
- After deleting a member, Admin Logins/Volunteer Logins kept showing their login as linked until reload
- My Profile showed only the single highest role for a stacked account (Weekday Team Lead hid the Team A volunteer role); session role was perms[0] regardless of rank
- Weekday-only accounts could not be found in Admin Logins filters

### team-pages: 18 fixed, 5 left
- Two events on the same date both rostered the same people (the generator only avoided other-team and AV double-ups); a 36-person team ended with all 36 on both rosters
- Infinite request loop on the Attendance page when the walk-in members read fails and an other-team walk-in exists (loadAllMembers failed, redraw re-requested immediately; the page froze)
- A failed core read at load (iv_events, iv_members, iv_roster, attendance, announcements) rendered an empty calendar with no message; reload failures were console-only
- The Database/Save warning banners (#dbHint and the 'roster NOT saved' #saveWarn) were painted underneath the calendar hero banner and effectively invisible on the Calendar page
- Calendar grid widened past the viewport (1570px at 1440) when an event had a long name, because 1fr columns grow to the nowrap button
- A lead covering the other team's event saw the cover panel on the Calendar page but marking attendance or walk-ins redrew only the hidden dashboard, so ticks did not appear
- Quick clicks on duty preference chips or away dates overwrote each other (second click built its patch from the old copy, the first change silently vanished)
- Checklist ticks made while the shared checklist was unreachable were wiped by the next successful reply (server state overwrote local state)
- Checklist warning always said the owner must run docs/checklist.sql, even for a permission or network failure
- Bell row for 'attendance not marked' was labelled 'Cover'
- Bell kept listing an event as 'attendance not marked' forever when a rostered person was later made inactive or deleted (they can never be marked)
- Export PNG for the other team's satada night was titled and footed 'Team A' (this page's team) instead of the owner
- Day dialog for a date holding a satada night showed only the satada night and hid the cycle owner's other events that day
- A failed other-team events load for a month was never retried (OTHER_EV[key] stayed empty)
- Unsaved-roster warning persisted for an event that was deleted (here or on another device) and could never be retried
- Sync from Hub said 'Synced' even when the load failed
- Stand-in (non-lead) dashboard showed today's or the next DRAFT roster of the team's event
- Attendance report tooltip said walk-ins were 'given a duty' while the dialog allows no duty

### weekday-page: 11 fixed, 4 left
- Late edit after close-up not flagged when this page's copy of the shift was stale (another lead closed up since page load, or this lead was already in leads)
- Second lead confirming Close Up overwrote the first lead's submission (closed_at and closed_by_name changed)
- Removing an entry another lead already removed showed 'the database refused it' and left it on screen
- Duplicate add because another lead had already added it showed the message but the list stayed stale
- Search for only wildcard characters (for example '%%') passed the 2-letter check; the database strips % and _ so it would list the first 20 members
- Writes just after midnight (before the 60 s timer) went to yesterday and failed with a raw row-level-security error
- Lead's display name fell back to their email address, which is then shown to other leads in 'Leading today' and stored in leads[]
- Page stuck forever on 'Checking your access' if getSession or the profile read threw (offline)
- A failed day load said 'Not submitted yet' or 'This day was not submitted', which is wrong when the status is unknown; future days also said 'not submitted'
- Stale view when leads work for hours: other leads' additions only appeared on tab refocus
- Late-edit comparison used raw string compare of timestamps (fragile with differing fraction digits or offsets); Other duty typed with doubled spaces could dodge the cannot-do and duplicate checks

### av-and-divisions: 7 fixed, 5 left
- Long unbroken names pushed the Roster Needs Attention banner past the screen, giving a sideways page scroll at 390px
- Long unbroken text was clipped in audit log rows and Majalis/Add-on cards (text and delete button cut off at 390px)
- On a slow connection AV page showed a username/password form (Sign In, which only redirects to the Hub) while the sign-in was still being checked
- A Developer could press Clear All Audit Logs, confirm, and then be refused by the database (delete policy is my_rank()=0, owner only)
- Safety page: when a read failed (roster, settings, availability or members) the page carried on with empty defaults, so Auto-fill could overwrite days locked by hand and People & numbers Save could overwrite the real hea
- Safety Reset this day reported success when the database silently refused the delete (RLS returns 0 rows without an error)
- Page could sit forever on Checking your access / Checking your invitation if the session check threw

### shared-and-a11y: 5 fixed, 5 left
- Select/menu popup (z-index 3000) rendered behind the Hub's fixed drawers and modals (.al-drawer and .mds-ov, z-index 5000), so dropdowns inside them would open invisibly
- AV page edit modal #mbox had no dialog role, so it got no focus trap, no initial focus, no focus restore and no accessible name
- Held Enter or Space on a keyboard-upgraded div/span fired repeated clicks (native buttons do not repeat Space)
- Forced-colors (Windows high contrast): slanted clip-path buttons, fields, chips, menus and dialogs lost their edges because backgrounds are removed
- Reduced motion: dashboard entrance (ivRise), hm-skel shimmer, veil fade and popup fade were not covered by any reduced-motion rule

### database-and-edge: 0 fixed, 8 left


## Update: database changes from feature testing pass 2
Rosters now follow their event, AV leads can read the AV change log, weekday leads can no longer delete a shift, reopening a shift clears who closed it, extra database permissions were removed, Extra Duty history is kept when a member is deleted, and the weekday name search ignores wildcard-only searches. While testing I found and fixed a conflict that would have stopped member deletion when extra duties existed.

## Update: third sweep fixes
- **Cycles.** A mistyped year in a Chandraat override is now refused (Team pages and Hub), and event auto-creation is capped per cycle. The Hub's Cycle Anchor editor, which saved but changed nothing, was removed.
- **Checklist** no longer blanks at New Zealand midnight during a late night.
- **Sign-out** on the team and AV pages now only signs out that device, no longer waits forever on a stalled connection, and forgets the remembered name. The Hub clears all per-person state, including Rapid Link and Satada.
- **Team pages.** Attendance loads past the 1000-row limit, a roster save warns if someone else changed it first, and Satada owner chips no longer clip on phones.
- **Hub.** Weekday Attendance refreshes its default range, duplicate member names are caught, a Satada owner change also clears any stand-in, and the Satada form buttons are larger on phones.
- **AV page.** Uses New Zealand time for today, takes permissions only from the profile, and loads its roster in pages.
- **Reset emails.** The reply time no longer depends on whether the address is a volunteer.

## Update: Satada recognition and Volunteer Huddle
- **Satada.** Hand-made "Evening Satada" nights now show in the Satada group on Rostering and in the calendar on both team pages (Team B sees them read-only), and the Hub's Satada page lists them and can add the missing nights without duplicates.
- **Volunteer Huddle.** A per-night toggle on the roster page. When on, the roster gets a navy, red and blue frame telling the team on duty to go to the REC after Nandi Kriya. It is saved with the roster (no database change), carried into the roster image export, and shows as a note on My Duties and the next-duty card in the Hub.

## Update: fourth sweep fixes
- **Roster saves.** Saves are queued per night, a cancelled "someone else changed this" prompt keeps the check active, and the huddle toggle can no longer show a false "not saved" error on a double tap.
- **Satada names.** A name merely containing "satada" (like "Satada Prep Meeting") no longer counts as a satada night or blocks the week's Friday.
- **Attendance page** no longer loops when its lookup fails. **Hub** no longer shows the sign-in form to a signed-in person while one read stalls, reads satada attendance past 1,000 rows, and warns that deleting a member deletes their attendance.
- **Cycle changes.** If a changed Chandraat date leaves the other team holding a Friday, a clear message names the date and team.
- **Look.** The team Dashboard clock is no longer clipped, the huddle frame's small text is legible, small touch buttons are at least 44px wide, and the full screen and huddle buttons have fixed names.
- **Checks.** The automatic checks get read-only permissions and fail if the generated style files drift. The new tests run with the others.
- **Database changes waiting on approval:** a fresh timestamp on every roster update, a limit of 60 log entries a minute per person, weekday attendance tied to real members, and bounded weekday shift lists.

## Update: rosters go on the calendar as soon as they are generated
Generating a roster (a whole cycle, one day, or "Build all my nights") now saves it and puts every built day on the calendar straight away, unfilled slots and all. This includes a day that was built earlier but not yet published. A day already on the calendar stays there, and a lead can still take a day off the calendar by hand.

## Update: new roster design
The Team A and B roster pages have a calm, polished slanted design in the team colours (mint for Team A, coral for Team B). Headers, section bars and duty names are boldly slanted while the name cells stay plain for easy reading. Name chips are compact slanted tags with clear states (filled, blank, set by hand, away, cannot do). Cycle cards, Satada cards, the banner, status pills and the action bar share the same look. On a phone each duty becomes its own card with male and female rows. Rows rise in with a staggered reveal and flash when saved, and all motion switches off for reduced motion. The roster image export matches the on-screen shapes.

## Update: AV Monthly Roster calendar matches the new roster design
The AV Team Monthly Roster calendar now shares the Team A and B roster look: slanted headers and Monday to Sunday bars in the AV colour, calm plain day cells with slanted event-type markers, compact slanted name chips with clear states (filled, locked by hand, away, empty), and the same staggered reveal and change highlight (off for reduced motion). On a phone the month becomes a vertical list of slanted day cards. The Hi-Res JPG export matches the on-screen shapes. Two tests that failed whenever the current cycle had no Friday left were fixed to look ahead to the next cycle.

## Update: AV ROSTER top banner
The AV ROSTER banner now matches the rest of the site: a deep navy slanted panel with a soft AV-colour glow, a letter-spaced eyebrow line with a diamond and thin rule, a title with "ROSTER" in the AV accent colour (the rainbow gradient is gone), the month as a slanted tag, and the Staff Rotation badge as a slanted block with the logo in an AV-colour ring. It fades in, works on phones, and its motion switches off for reduced motion.

## Update: new roster pages and WhatsApp image
- **No "Adults & Youth" bar on a normal day.** Adults and youth are listed together. Only on a day with the MPH Youth Congregation (REC) switched on does the roster split into two plain labelled sections: ADULTS, then YOUTH CONGREGATION (REC). This applies on screen, in the saved image and in "Copy (WhatsApp)".
- **Plain roster pages.** On the Team A and B roster pages everything is a plain rectangle with larger, easier text (names 18px, duty names 17px bold). The only slanted shapes are the top banner (team, event, date, uniform) and the Volunteer Huddle frame.
- **New top banner.** IV Hub blue with a navy badge patch, the real IV logo in a team-colour ring, "IV - AUCKLAND CENTRE", the team and event, and date and uniform tags. A large faint team letter sits behind the logo. The team colour is the accent (green for Team A, coral for Team B).
- **New WhatsApp image.** One wide image about 2400 px across (sharp, 3600 px or more in the file), one row per duty, large semi-bold names joined with a blue slash, rows alternating team tint and white, a blue border around the table and blue duty bars on the left. The footer reads "Generated using IV Hub Roster Development System on" and the day it was made. On a very long roster the image drops its sharpness a little so iPhones can still open it.

## Update: Light and Dark roster image
- **Light | Dark choice.** Next to Export PNG on the roster page there is now an "Image: Light | Dark" choice. Light is the default, and the choice is remembered on each device. The downloaded file ends in -light or -dark.
- **Light image.** A pale blue page, a light blue top banner with navy text and team-colour tags, a light header row, and rows alternating the team tint and white.
- **Dark image.** A deep navy page and table, the IV-blue banner, white names and the team's light colour on the duty names, with a brighter blue border and bars.
- **No thin lines inside the table.** Columns and rows are separated by fill only. The DUTY column is a slightly deeper tone. The only lines are the thick table border, the team-colour line under the header and the blue bars on the left of each duty. The on-screen roster table follows the same rule.
