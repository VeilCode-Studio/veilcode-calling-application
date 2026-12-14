# VeilCall UI patterns

## Dashboard workspace

Updated 13 December 2026. `src/app/console/console-theme.css` defines the
workspace presentation and supersedes earlier console spacing and surface rules.
Keep the landing-page typography separate from the application.

| Property | Pattern |
| --- | --- |
| Navigation | Workspace: five calling destinations. Account: numbers and billing. Owner-only Administration dropdown: customer access, number requests, costs and billing controls. |
| Compact navigation | Keep the existing five-item mobile/tablet dock and its breakpoint. Account and owner destinations are available through the header workspace menu. |
| Surfaces | White cards on a pale sage-gray canvas, with deep forest navigation. Blue, teal, violet, amber and rose metric accents communicate category; status always includes text. Tokens live in the console theme. |
| Cards | 18px corners, subtle shared shadow and theme border; 24px insets and 20px internal gaps. Calling credit uses a forest surface; overdue priorities use amber. |
| Spacing | 24px between sections; 20px on phones. 32px desktop page gutters; 18px phone gutters. Forms retain 14–20px field gaps. Avoid adding margins to a section already in the page grid. |
| Typography | DM Sans dashboard headings, 28–34px with restrained tracking. Bold DM Sans monetary totals; Instrument Serif is reserved for the dialer aside. Tabular numerals for metrics, credit and usage. |
| Action colors | Forest primary for calling, blue `info` for prominent navigation, pale blue `info-soft` for supporting actions; destructive actions stay red. Outline navigation links use blue text and a pale blue surface. Keep disabled and keyboard focus states. |
| Status | Shared shadcn Badge for short passive labels; warm warning and destructive variants include readable text. Alerts retain longer errors, blocked states and required explanations. Badges have no button affordance. |
| Consent | shadcn Checkbox at 17px inside a full clickable label row. A short bold label precedes supporting text. Agreement and immediate-start choices remain independent and unchecked by default. Button height rules must target `data-slot="button"`, never every `button`. |
| Loading | `WorkspaceSkeleton` composes existing shadcn Card and Skeleton components for dashboard, billing, tables and detail views. Route fallback and recording placeholders use the same shapes. Shimmer stops under reduced motion. |
| Menus | shadcn DropdownMenu with opaque popover surface, grouped labels, active-route treatment and Radix keyboard/focus handling. Keep every owner route reachable when the sidebar is collapsed. |

Owner review queues use shared Card-based summary metrics labelled for the loaded list or current filter. Customer and number review cards separate business identity, facts, intended use and decision actions. Provider balance and account usage appear only in the owner Call costs page; they remain distinct from customer credit, with timestamped snapshots, partial failure states and an authoritative Twilio total rather than a sum of overlapping categories.

Payment action failures use a persistent shadcn Dialog, separate from the automatically refreshed billing summary. A read-only server checklist shows the exact customer approval, assigned number, policy, service-start and billing prerequisites. Owner pilot access stays separate from customer checkout; the UI never grants approvals, accepts terms, switches Stripe environments or retries a payment automatically.

The callback reminder sheet renders in a portal and defines its own opaque theme. It uses summary Cards, due-state Badges, a compact empty-state action, grouped callback actions and a sticky follow-ups footer. Email consent remains an explicit Checkbox plus Save action; delivery details and callback explanations use shadcn Accordion.

The dashboard priority banner uses real overdue/due counts. The shadcn Progress bar shows connected / finished calls for the selected period; never invent trends or charts. Incoming-call availability uses a blue/green status strip with an explicit enable action.

Checked the official shadcn Progress registry and reused the installed Radix package. Inspiration: [shadcn dashboard](https://ui.shadcn.com/examples/dashboard), [Tabler](https://tabler.io/admin-template), [TailAdmin](https://demo.tailadmin.com/) and user-supplied Talkify screenshots.

Checked the official shadcn sidebar, dropdown-menu, badge, checkbox and skeleton
registry entries before composing the refresh. Reuse the existing unified
`radix-ui` dependency; no extra component library is needed. Console visual
changes must preserve billing consent, calling authorization and owner access.

## Paid pilot setup and agreements

Files: `pilot-setup.tsx`, `policy-agreement.tsx`, `paid-call-status.tsx` and the
paid quote in `dialer.tsx`. Updated 13 December 2026.

| Property | Pattern |
| --- | --- |
| Background | Existing opaque shadcn `bg-card` panels and `bg-background` dialogs |
| Border / radius | Theme `--border`; existing `rounded-lg` dialog and Card corners |
| Text | Theme foreground; `--muted-foreground` descriptions; 13px form copy, line-height 1.65 |
| Spacing | 20px form section gaps; 14px field gaps; 7px label spacing; shared shadcn insets |
| States | Shared primary/outline Button, existing focus rings and disabled state |
| Consent | Unchecked shadcn Checkbox with Label; policy and immediate-start choices separate |
| Action colors | Forest primary for calling, blue `info` for prominent navigation, pale blue `info-soft` for supporting actions; destructive actions stay red. Outline navigation links use blue text and a pale blue surface. Keep disabled and keyboard focus states. |
| Status | Shadcn Alert with text, never color alone; passive hold/settlement updates |

Keep owner controls inside the existing Billing page. Saved drafts, published
offers and pending holds must be labeled explicitly. Quotes show USD rates and
maximum charge without hiding fractional cents. Long owner forms scroll within
the opaque shadcn dialog; actions wrap. The mobile dock remains unchanged.

Use the existing shadcn components and shared warm editorial theme. Main surfaces use `--background`, panels `--card`, and dialogs `--popover`; text uses `--foreground` and supporting text `--muted-foreground`. Borders use `--border`, with the sidebar using `--sidebar-border`. Primary actions use `--primary` and destructive states `--destructive`.

## Business and number onboarding

Use the existing shadcn Card, Input, Select, Textarea, Checkbox, Label, Alert, Button, Dialog and AlertDialog; the Card, Select and AlertDialog registry documentation was checked before composition. Business and number-choice cards form two columns above 900px and stack below it. Panels have 12px corners, theme borders, no shadow and 18–24px content insets. Inputs and actions have at least 44px height. Status pills pair a text label with muted, primary or destructive theme colors. Verification codes use tabular numerals on a secondary surface; they are displayed for entry on the phone, not collected by a web OTP field. Verification and review dialogs remain opaque and scroll within the viewport. Keep the phone icon in the header at a 44px target, with the existing five mobile destinations retained.

## After-call review and recording

The after-call panel uses the official shadcn Card, Select, Label, Input, Textarea, Button and AlertDialog. Their registry entries were checked before composition. Keep the outcome and audio rating side by side above 480px, then stack them on smaller screens. The panel appears above the dialer after hang-up, with private recording playback beneath the form. Native audio remains the appropriate media control; playback speed uses Select. Unsaved drafts require confirmation before another call or reloading saved details. Recording controls replace the disabled keypad during a call; Start stays disabled until the telephone recipient answers and participant consent is confirmed.

## Bottom navigation

Compose the official shadcn NavigationMenu, List, Item and Link with Next links; use route navigation semantics rather than tabs. Background is opaque `--card`, border is `--border`, inactive text is `--muted-foreground`, and the selected link combines `--secondary` with `--primary`. Icons are 21px, labels 10–11px at weights 550/700, with 3px icon/label spacing and 12px link corners (17px in the tablet dock). Press feedback uses `--accent` immediately; transitions only affect color/background and respect reduced motion. Callback badges reuse SidebarMenuBadge with primary colors and a card-colored border. Keep phone navigation full width and tablet navigation in a centered, 24px-radius dock with a subtle shadow; account for safe-area insets and reserve content clearance below the bar.

## Styled selects

All active console dropdowns use the official shadcn Select. Triggers have 44px minimum height, theme input borders, card background, theme foreground, and the shared focus ring. Portaled menus use opaque popover colors, rounded-md corners, theme borders, and shadow-md; checked options keep the upstream indicator. Items have at least 40px height and wrap long labels. Caller-number triggers use separate label and number lines with tabular numerals. Full-width form triggers and compact playback-speed triggers share the same menu styling. Pass disabled state to the Select root, and map the internal `unrated`/`unmapped` values back to the existing API types.

## Callback reminders

Email preferences compose the existing shadcn Checkbox, Label, and Button in the reminder sheet. Keep recipient and delivery timing explicit; the preference starts off. Loading, saved, failed, and unconfigured states use the existing muted hints and status/error announcements. Display provider acceptance separately from inbox delivery.

Use shadcn Sheet for the global reminder inbox, SidebarMenuBadge for the count, Alert for passive in-app notices, and Dialog, Label, Input (`datetime-local`), and Button for rescheduling. Surfaces use opaque theme backgrounds and subtle borders. The sheet scrolls within the viewport and fills the width on small screens. Actions wrap; long notes wrap and scroll. Alerts announce politely without opening a modal, taking focus, or playing audio. Keep due labels explicit alongside color. Counts include today and overdue; the bell's new-alert count excludes database-persisted dismissals.

## CSV import

Compose the existing shadcn Dialog, AlertDialog, Input file field, Select, Label, Table, and Button. Use a scrolling opaque dialog, 1rem field gaps, .75rem muted hints, and the existing contact person/number patterns. Mapping selects use a different source-column index for each field, with labels above controls. The preview table scrolls within the dialog and paginates 50 records at a time. Use the destructive token for invalid rows and the primary token for ready/imported rows. Results use text labels as well as color.

## Dashboard

Use the official shadcn Card for metrics and panels, Select for the activity period, Skeleton for loading, Table for recent calls, and Button links for actions. Metric cards use .5rem corner radii, no shadow, 1.2rem padding, .78rem muted labels, large medium-weight values, and .7rem sample captions. Panel titles use 1.15rem medium text with .58rem spaced overlines. Callbacks reuse muted supporting text and the shared destructive token for overdue indicators. Empty and error states describe missing data explicitly.

## Outcomes and follow-ups

Compose shadcn Label, Select, Input (`datetime-local`), Textarea, and Button. Forms use 1rem field spacing and .45rem label/control spacing. Supporting text is .76rem with 1.5 line height. Review subsections use a 1px theme border and 1.25rem vertical padding. Tables reuse Contacts person/number/note/action styles. Dialog surfaces remain opaque, scroll within the viewport, and use shadcn AlertDialog for discarding changes.

## Billing and customer access

Compose shadcn Card pairs above 900px and stack below. Use Instrument Serif for
large prices/balances, muted uppercase overlines and tabular numbers for money.
Activity uses the existing Table with right-aligned currency; smaller screens
scroll the table within its card. Use opaque Dialog and Select surfaces, labeled
inputs and explicit consent before a quote simulation. Actions have 44px minimum
height; exclude Checkbox buttons from this rule and let their label provide the
larger hit target. Owner decisions use Dialog, Select and a revision-bound note.
Keep the five-item mobile dock; add account destinations to header/footer links.
### Missed-call recovery

Call history uses the existing shadcn Select, Label, Badge and Button components
for all/incoming/outgoing/missed views. Filters run on the server before pagination.
Names match the other participant within the operator account. Missed-call reviews
offer a callback dialer link and an explicit Schedule callback action in the existing
follow-up form. Neither action starts a call or saves/completes a follow-up silently.
Unsaved edits prevent switching views or opening the dialer. Unusable/private and
unsupported caller numbers have no callback dialer action; notes remain available.
### Optional voicemail

My phone numbers composes existing shadcn Card, Checkbox, Label, Badge and Button
components for an explicit Save voicemail preference action. Default is off;
provider charges and the caller's press-1 choice are explained before enabling.
Voicemail reuses the private recording player and existing Call history, with a
distinct badge and playback label. No separate voicemail navigation or transcript
screen is added.
### Owner service attention

The dashboard composes shadcn Card, Badge, Accordion, Checkbox, Input, Label,
Skeleton and Button for owner service checks and opt-in preferences. It reuses
existing destinations for actions and adds no sidebar route. Unknown checks are
distinct from healthy checks; failed actions remain visible during background
refreshes. Failed alert delivery has an explicit retry action. Customer rendering
and API access both exclude owner operational data.

## Browser audio settings

Reuse the installed shadcn Sheet, Card, Select, Progress, Badge, Label and Button
for device choices and local audio checks. Call quality notices are SDK-event
status content. Style all surfaces with console theme tokens. See
[Browser audio settings](docs/audio-settings.md) for behavior and validation.

## Do Not Call

Reuse shadcn Sheet, Card, Input, Textarea, Label, Badge, AlertDialog and Button.
Contact row actions use the existing DropdownMenu to avoid extra icon clutter.
No new sidebar route. Confirmation and a reason are required to restore calling.

## Assisted data requests

Reuse shadcn Card, Accordion, Select, Label, Input, Textarea, Checkbox, Badge,
AlertDialog, Dialog, Skeleton and Button. The customer review queue expands inside
Customer access. Your data is an account-menu link with a session-only page so
calling approval does not block privacy requests. No new sidebar section.

## Customer incoming calling

Reuse shadcn Card, Accordion, Badge, Label, Input, Checkbox, Dialog, Skeleton and
Button for owner cost checks/publication and customer accepted rates/service pause.
Owner controls expand inside Number requests; customer controls live in My phone
numbers. Show the exact incoming rate, maximum hold and missed-call handling costs
before consent. Pausing admission preserves an active call and its settlement.
