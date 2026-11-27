# Requirements: Ghost Trail

## Introduction
Ghost Trail is the second app built on Afterlife Kit. It keeps a group safe in places with no signal: hikers,
field teams, pilgrims, search volunteers. The group plans checkpoints with expected arrival times. Each person
checks in when they reach one, even with no network; the phone records the time and GPS position locally. Whenever
any phone in the party catches a signal, every check-in it holds spreads to everyone else, including an emergency
contact at home. If someone misses a checkpoint, the app makes it impossible to ignore.

## Requirement 1: Trip, party and plan

**User story:** As a trip leader, I want to set up the trip once, so that everyone's phone knows the plan before we
lose signal.

### Acceptance criteria
1. THE SYSTEM SHALL let a user name the trip and add party members, each with a name and a colour.
2. THE SYSTEM SHALL let a user add checkpoints, each with a name, an expected arrival time (ETA) and an optional
   position.
3. THE SYSTEM SHALL order checkpoints by ETA.
4. WHEN a phone joins the trip through the share link THE SYSTEM SHALL give it the same trip, party and plan.

## Requirement 2: Check-in

**User story:** As a hiker with no signal, I want to tell my group I'm OK at a checkpoint in one tap, so that they
know where I was and when.

### Acceptance criteria
1. WHEN a user checks in THE SYSTEM SHALL record the member, the time, a status (`ok`, `help` or `turned-back`),
   an optional checkpoint, an optional note, and the GPS position if the device can get one.
2. THE SYSTEM SHALL save a check-in instantly with no network.
3. IF the GPS position cannot be read within 8 seconds THEN THE SYSTEM SHALL save the check-in without a position.
4. THE SYSTEM SHALL remember which member uses this device, so the next check-in is one tap.

## Requirement 3: Who is where

**User story:** As anyone in the party, I want to see each person's last known position and status.

### Acceptance criteria
1. THE SYSTEM SHALL show, for each member, their latest check-in and the time since it.
2. THE SYSTEM SHALL draw each member's check-ins with a position, in time order, as a trail on a map that needs no
   map tiles or network.
3. THE SYSTEM SHALL mark each checkpoint on the map.

## Requirement 4: Overdue and help

**User story:** As the emergency contact at home, I want to know the moment someone misses a checkpoint, so that I can
raise the alarm early.

### Acceptance criteria
1. A member's **next checkpoint** is the earliest checkpoint (by ETA) after the latest checkpoint they have checked in
   at. If they have checked in at none, it is the first checkpoint.
2. WHEN the current time is later than the next checkpoint's ETA plus a grace period THE SYSTEM SHALL mark the member
   `overdue`, with how late they are.
3. WHEN a member's latest check-in has status `help` THE SYSTEM SHALL mark them `help`, which takes priority over
   `overdue`.
4. WHEN a member's latest check-in has status `turned-back` THE SYSTEM SHALL mark them `safe-out` and never overdue.
5. WHEN a member has checked in at the last checkpoint THE SYSTEM SHALL mark them `finished`.
6. Otherwise THE SYSTEM SHALL mark the member `on-track`.
7. WHEN a member newly becomes `overdue` or `help` THE SYSTEM SHALL show a full-screen alert once, naming them and the
   missed checkpoint.
8. THE SYSTEM SHALL compute these states from data alone, so every device that has the same check-ins shows the same
   state at the same time.
