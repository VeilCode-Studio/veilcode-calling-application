# Do Not Call

Contacts contains an account-scoped Do Not Call sheet. Block an international
number with a reason, or open the sheet from a contact action menu. A separate
confirmation is required for both blocking and restoration. Contact rows show a
warning badge and disable Dial for blocked numbers.

Migration 017 stores suppression independently of contacts and records the
block/restoration audit. Deleting, changing or importing a contact cannot clear a
block. No contact-import field can silently opt a person back in. Not interested
outcomes do not automatically mean Do Not Call. Incoming calls are unaffected.

The server checks exact normalized destination and authenticated account during
quote creation, authorization and signed TwiML admission. Paid reservations also
check suppression within the final reservation-binding transaction. Advisory
transaction locks serialize paid admission and suppression changes for the same
account/number. Calls already admitted continue; this is not a remote hang-up
control. Unused reservations retain the existing expiry/release behavior.

Suppression storage failure refuses an outgoing attempt rather than bypassing
the protection. Apply migration 017 before deploying this code. The existing
financial, policy, number assignment and recording checks still apply.

Validation includes unit/API and signed permit regression checks, isolated SQL
fixtures rolled back after testing ownership, audit, locks and contact reimport,
and browser fixtures at 320/390/768/1440px. No real blocks, calls or deletions are
performed during verification.
