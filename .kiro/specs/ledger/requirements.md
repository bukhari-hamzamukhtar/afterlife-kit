# Requirements: Ledger After Dark

## Introduction

This spec was written from the shipped app, to pin its behaviour with properties. No production code changes come from it.

Ledger After Dark is a credit ledger for shopkeepers: customers, credits given, payments received, balance per customer, and reminders sent in the customer's language through messaging apps.

## Requirements

**Requirement 1: Customers**
- A customer has a name, a phone (optional), and a creation timestamp.
- Each customer lives in a shop (a space).
- 1.1 WHEN the user adds a customer THE SYSTEM SHALL write the record instantly, signal or not.
- 1.2 WHEN a customer is deleted THE SYSTEM SHALL hide their ledger and remove their name from the list.

**Requirement 2: Credit and payment entries**
- Each entry records one credit or one payment: the customer, a positive amount, an optional note, a timestamp, and an optional receipt photo.
- 2.1 WHEN the user creates an entry THE SYSTEM SHALL write it instantly, signal or not.
- 2.2 IF the user does not provide a photo THEN THE SYSTEM SHALL save the entry without one.
- 2.3 WHEN the user deletes an entry THE SYSTEM SHALL remove it from the customer's ledger and update the balance.

**Requirement 3: Customer balance**
- A customer's balance is the sum of credits minus the sum of payments.
- 3.1 THE SYSTEM SHALL compute every customer's balance as credits − payments.
- 3.2 WHEN two devices merge the same set of entries THE SYSTEM SHALL give each customer the same balance.

**Requirement 4: Totals**
- "Owed to you" is the sum of all positive balances.
- "Collected this month" is the sum of payments since the first day of the current month.
- 4.1 WHEN the home screen renders THE SYSTEM SHALL show the current month's collected total in the hero.
- 4.2 WHEN the home screen renders THE SYSTEM SHALL show how many customers have a positive balance.

**Requirement 5: Order**
- Customers are ordered by balance descending (most positive first).
- 5.1 THE SYSTEM SHALL sort customers so that the one with the highest balance appears first.

**Requirement 6: Reminders**
- A reminder is a message in the customer's language, with placeholders replaced by name, shop and amount.
- 6.1 WHEN the user sends a reminder THE SYSTEM SHALL use the reminderIn function to construct the text.
- 6.2 WHEN a channel has no deep link THE SYSTEM SHALL copy the text to the clipboard and open the app URL.
- 6.3 WHEN the user chooses copy THE SYSTEM SHALL write the reminder text to the clipboard.

**Requirement 7: Languages**
- Supported languages: en, es, pt, fr, ar, hi, ur, id, sw, zh.
- Arabic and Urdu are right-to-left.
- 7.1 IF the selected language is ar or ur THEN THE SYSTEM SHALL render the reminder textarea with dir="rtl".
- 7.2 THE SYSTEM SHALL list every language exactly once in the language picker.

**Requirement 8: Channels**
- Supported channels: whatsapp, sms, telegram, viber, line, wechat, messenger, email.
- Each channel has a name, colour, glyph, an optional link function, and an optional open URL.
- 8.1 FOR every channel id listed in POPULAR for any language THE SYSTEM SHALL that id exists in CHANNELS.
- 8.2 FOR every channel whose link returns null THE SYSTEM SHALL it has an open URL.
- 8.3 FOR whatsapp and sms, the phone part of the URL contains only the digits of the given phone, in order.

**Requirement 9: Shops**
- Each device can hold several shops (spaces).
- 9.1 WHEN the user creates a shop THE SYSTEM SHALL start with an empty ledger.
- 9.2 WHEN the user imports practice data THE SYSTEM SHALL create a new shop, load fresh practice data, and open it.

**Requirement 10: Practice data and guided tour**
- A practice shop contains made-up customers with entries relative to the moment of load.
- A six-card tour explains the home screen, totals, search, adding a customer, language picker and the space switcher.
- 10.1 WHEN the user imports practice data THE SYSTEM SHALL load entries so that every entry time is ≤ now and ≥ now − 30 days.
- 10.2 WHEN the user opens a fresh practice shop THE SYSTEM SHALL open the guided tour.
