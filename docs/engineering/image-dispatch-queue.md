# Short image admission queue

Apply `neon/migrations/113_image_dispatch_windows.sql` before switching traffic.
The web image route and confirmed image quotes (including Studio, MCP, the
ChatGPT directory integration and mobile) share a window per canonical engine.
Specialist tools that use their own submission path, video and audio are outside
this queue. No change to tool descriptors, quote prices or provider permissions.

## Lifecycle

The PostgreSQL row lock serializes the admission decision across instances.
A wait transaction stores an opaque ticket with an expiry, commits and releases
its locks. Only the original request can wake and proceed. There is no background
worker, media or prompt in the window. Expired tickets are ignored and pruned on
the next update. Each account keeps its own ordering in normal operation.
The web reservation rechecks job identity. A waiting quote revalidates ownership,
expiry, references, current price and spending before the atomic reservation.
A previously claimed quote recovers its job. A pre-reserved provider continuation
never queues a second time.

The deadline is 90 seconds of admission time. Reject early when the projected
slot falls outside it. Generation time after reservation is separate. During
normal traffic, allow four starts per account per model in five seconds,
except Nano Banana 3, initially spaced at 21 seconds. These are local settings.
A definitive provider 429 slows that model across accounts for two minutes,
spacing starts by 10 seconds or 31 seconds for Nano Banana 3. Observe the
distribution of 429s, time to admission and pre-charge cancellations before
changing these settings. The limit concerns requests, including multi-output requests.

## Settlement and recovery

Queue overflow never invokes the provider or creates a charge. An actual
capacity refusal uses locked wallet reconciliation before confirming the refund.
The response omits supplier diagnostics. An uncertain direct Vertex submission
keeps its existing identity for review. The agent result requires attention
and stops automatic polling. A slow response is insufficient evidence to buy
a second generation. Any alternate supplier must match the approved model,
reference transport, output settings, price ceiling and recovery guarantees.

Run the image dispatch PostgreSQL tests, Nano Banana direct recovery tests,
MCP confirmation tests and client checks. Roll back via Git. The additive
window table can remain unused. Old tickets cannot create purchases.
