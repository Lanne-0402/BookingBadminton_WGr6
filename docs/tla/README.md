# Formal Concurrency Proof (TLA+) — Booking Hold + MongoDB Partial Unique Index

`BookingConcurrency.tla` models the TV3 booking protocol (`AcquireHold`, `ExpireHold`, `BeginCreate`, `CommitCreate`, `ConfirmBooking`, `CompleteBooking`, `CancelBooking`) and checks the safety invariant **`NoDoubleBooking`**:

> No two non-cancelled (`PENDING | CONFIRMED | COMPLETED`) bookings may ever occupy an overlapping slot.

## Why Both Redis Hold AND MongoDB Partial Unique Index Are Required

- **Safe configuration (`BookingConcurrencySafe.cfg`, `UseDbUniqueIndex = TRUE`)**: TLC exhaustively explores every interleaving (including TTL expiration during GC pauses) and proves `NoDoubleBooking` holds across 100% of reachable states.
- **Unsafe configuration (`BookingConcurrencyUnsafe.cfg`, `UseDbUniqueIndex = FALSE`)**: Simulates relying on Redis Hold/TTL alone without MongoDB's partial unique multikey index. TLC finds a minimal counterexample:
  1. `u1` acquires hold and checks DB (`BeginCreate`).
  2. `u1` pauses while Redis TTL expires (`ExpireHold`).
  3. `u2` passes checks and inserts booking (`BeginCreate` → `CommitCreate`).
  4. `u1` resumes and inserts without DB unique constraint → **Double Booking!**

## Reproduce Locally (JDK 17+/21)

```powershell
# Download tla2tools.jar once into temp directory
Invoke-WebRequest "https://github.com/tlaplus/tlaplus/releases/latest/download/tla2tools.jar" -OutFile "$env:TEMP\tla2tools.jar"

cd docs/tla

# 1. Prove SAFE design passes across 100% of reachable states (exit 0)
java -XX:+UseParallelGC -cp "$env:TEMP\tla2tools.jar" tlc2.TLC -cleanup -config BookingConcurrencySafe.cfg BookingConcurrency.tla

# 2. Prove UNSAFE Redis-only design yields concrete counterexample (exit 12)
java -XX:+UseParallelGC -cp "$env:TEMP\tla2tools.jar" tlc2.TLC -cleanup -config BookingConcurrencyUnsafe.cfg BookingConcurrency.tla
```
