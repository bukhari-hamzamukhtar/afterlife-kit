# Requirements: practice data and a guided tour

## Introduction

Afterlife Kit apps keep everything on the device. That is the point, but it made trying the apps awkward. A sample
loaded days ago reopened with days-old times ("Maya is 3 days overdue"), it could not be deleted, and the space
switcher was a small grey arrow that most people never noticed.

This spec adds three things to the kit, so that every app built on it gets them:

- disposable practice spaces;
- a space button that is easy to find and can delete;
- a short guided tour that can be skipped.

Ghost Trail and Ledger After Dark then use them with their own practice data and their own tour cards.

## Glossary

- **Space:** one separately synced set of records on a device, such as a trip or a shop.
- **Practice space:** a space this device created to hold the app's practice data.
- **Practice data:** an app's sample records, with every time relative to the moment they are loaded.
- **Share link:** an app URL with a `?space=` parameter.

## Requirement 1: Delete a space

**User story:** As a user, I want to delete a trip or a shop from this phone, so that old or practice data does not
pile up.

1. THE SYSTEM SHALL let the user delete any space from the space sheet, after a confirmation inside the sheet (no
   browser dialog).
2. WHEN a space is deleted THE SYSTEM SHALL remove it from the device's list of spaces and delete its local database.
3. WHEN the current space is deleted THE SYSTEM SHALL open the next remaining space, or a fresh empty space if none
   remain.
4. THE SYSTEM SHALL never leave the device with an empty list of spaces, and the current space SHALL always be in
   the list.
5. WHEN two space actions run back to back (for example, create and then delete) THE SYSTEM SHALL apply both to the
   latest list, so that neither undoes the other.

## Requirement 2: A space button you can see

**User story:** As a user, I want an obvious button for my trips or shops, so that I can find them without being
told.

1. THE SYSTEM SHALL show a small round yellow "+" button beside the current space's name in the header, in place of
   the dropdown arrow.
2. WHEN the user taps the "+" or the name THE SYSTEM SHALL open the space sheet, showing in this order:
   1. the app's actions;
   2. every space, each of which the user can open, rename or delete;
   3. a form to add a new space.
3. THE SYSTEM SHALL mark practice spaces with a "practice" badge in the sheet.

## Requirement 3: Practice spaces

**User story:** As someone trying the app, I want fresh practice data every time I open it, so that I see the app
working and never stale data.

1. WHEN the user chooses "Import practice …" THE SYSTEM SHALL create a new space, load fresh practice data into it,
   and open it. Every import SHALL create a new space.
2. WHEN a page load lands on a practice space or on an empty space, and the page was not opened from a share link,
   THE SYSTEM SHALL:
   - start a fresh practice space;
   - delete the earlier practice spaces;
   - delete the empty space it landed on.
3. WHEN a page load lands on a space that holds real data, or the page was opened from a share link, THE SYSTEM
   SHALL keep that space and add no practice data.
4. THE SYSTEM SHALL never delete, on its own, a space that holds real data.
5. WHILE practice data is loading THE SYSTEM SHALL show that it is working.

## Requirement 4: Guided tour

**User story:** As a first-time user, I want a short tour of what the app can do, so that I find the important
features in a minute, and I want to be able to skip it.

1. WHEN a fresh practice space starts on page load THE SYSTEM SHALL open a guided tour made of short cards.
2. Each card SHALL do the following:
   - highlight the control it describes;
   - offer Next and Skip all;
   - offer Back from the second card on;
   - on the last card, offer Done in place of Next.
3. WHEN the user chooses Skip all or Done, or presses Escape, THE SYSTEM SHALL close the tour and leave the app
   ready to use.
4. IF a card's control is not on screen THE SYSTEM SHALL show the card in the middle of the screen.
5. THE SYSTEM SHALL let the user replay the tour from the space sheet.
6. WHILE the tour is open THE SYSTEM SHALL hold back alarms, and SHALL show them when the tour closes.
7. THE SYSTEM SHALL support the keyboard in the tour:
   - right arrow or Enter for Next;
   - left arrow for Back;
   - Escape for Skip all.
8. THE SYSTEM SHALL respect the reduced-motion setting in the tour.

## Requirement 5: Practice data is never stale

1. WHEN Ghost Trail's practice trip is loaded at time `t` THE SYSTEM SHALL compute every arrival time and check-in
   time from `t`. At `t`, exactly one hiker (Maya) SHALL be overdue, and no one SHALL need help.
2. WHEN Ledger After Dark's practice shop is loaded at time `t` THE SYSTEM SHALL compute every entry time from `t`,
   and no entry SHALL be in the future.
