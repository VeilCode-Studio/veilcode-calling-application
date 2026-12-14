# Browser audio settings

Audio settings are available from the workspace menu and idle dialer. The existing
shadcn Sheet, Select, Card, Progress and Button components provide the interface.
Device choices are local to this browser. They apply to the next call; active calls
lock configuration and local tests. Unsupported speaker selection uses the operating
system default, with explicit guidance.

The microphone test measures a temporary local stream for at most ten seconds.
The speaker test plays a short local tone. Neither records, uploads audio, constructs
a Twilio call nor spends calling credit. Tracks, timers and audio contexts are
released on stop, close, unmount or incoming/outgoing call activity. Late permission
responses also release their tracks.

Outgoing audio preparation happens before requesting the dialing permit. Incoming
preparation errors remain in the call dialog, even across registration refreshes.
An explicit system-default answer option recovers from disconnected saved devices
without changing saved preferences. Ring sound uses the chosen speaker when supported.

Live quality notices use SDK warning and reconnection events. They remain visible
until SDK recovery, do not promise perfect audio, and suppress expected microphone
warnings while muted. These controls do not change billing, call admission or
recording consent.

Validation: 224 unit tests; lint, typecheck and production build; browser fixtures at
320/390/768/1440px with mocked provider calls and fake local media. The browser checks
cover track cleanup, delayed permissions, exact microphone constraints, pre-permit
failure, persistent incoming errors, default-device recovery and quality events.
No actual calls, recordings, payments or emails are made by these checks.
