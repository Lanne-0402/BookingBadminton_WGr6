------------------------- MODULE BookingConcurrency -------------------------
EXTENDS Naturals, FiniteSets

CONSTANTS
  Users,            \* Set of competing users, e.g. {"u1", "u2"}
  Slots,            \* Set of 1-hour court slots, e.g. {"s1", "s2"}
  UseDbUniqueIndex  \* TRUE = Redis Hold + MongoDB Partial Unique Index; FALSE = Redis Hold only

VARIABLES
  holds,            \* [Slots -> Users \cup {"NONE"}]
  bookings,         \* Set of records [id, user, slots, status]
  inflight,         \* [Users -> SUBSET Slots] (checked Redis+DB, paused before DB insert)
  nextId            \* Monotonic booking id (bounded to keep state space finite)

vars == <<holds, bookings, inflight, nextId>>

MaxBookings == 3
NonEmptySlotSets == (SUBSET Slots) \ {{}}

ActiveBookings == {b \in bookings : b.status # "CANCELLED"}
SlotsBooked(S) == \E b \in ActiveBookings : (b.slots \cap S) # {}
SlotsHeldByOther(u, S) == \E s \in S : holds[s] # "NONE" /\ holds[s] # u

Init ==
  /\ holds = [s \in Slots |-> "NONE"]
  /\ bookings = {}
  /\ inflight = [u \in Users |-> {}]
  /\ nextId = 1

\* Acquire 5-minute hold (evicting any prior hold of user u)
AcquireHold(u, S) ==
  /\ inflight[u] = {}
  /\ ~SlotsBooked(S)
  /\ ~SlotsHeldByOther(u, S)
  /\ holds' = [s \in Slots |->
        IF s \in S THEN u
        ELSE IF holds[s] = u THEN "NONE"
        ELSE holds[s]]
  /\ UNCHANGED <<bookings, inflight, nextId>>

\* Redis TTL expires (may happen even while user u is paused in inflight!)
ExpireHold(u) ==
  /\ \E s \in Slots : holds[s] = u
  /\ holds' = [s \in Slots |-> IF holds[s] = u THEN "NONE" ELSE holds[s]]
  /\ UNCHANGED <<bookings, inflight, nextId>>

\* Step 1 of POST /api/bookings: check hold + DB overlap, then enter inflight (models GC pause / lag)
BeginCreate(u, S) ==
  /\ inflight[u] = {}
  /\ nextId <= MaxBookings
  /\ ~SlotsHeldByOther(u, S)
  /\ ~SlotsBooked(S)
  /\ inflight' = [inflight EXCEPT ![u] = S]
  /\ UNCHANGED <<holds, bookings, nextId>>

\* Step 2 of POST /api/bookings: execute DB insert (with or without MongoDB Partial Unique Index)
CommitCreate(u) ==
  /\ inflight[u] # {}
  /\ LET S == inflight[u] IN
     IF UseDbUniqueIndex /\ SlotsBooked(S) THEN
       \* MongoDB rejects with E11000 -> HTTP 409 Conflict
       /\ inflight' = [inflight EXCEPT ![u] = {}]
       /\ UNCHANGED <<holds, bookings, nextId>>
     ELSE
       /\ bookings' = bookings \cup {[id |-> nextId, user |-> u, slots |-> S, status |-> "PENDING"]}
       /\ nextId' = nextId + 1
       /\ inflight' = [inflight EXCEPT ![u] = {}]
       /\ holds' = [s \in Slots |-> IF holds[s] = u THEN "NONE" ELSE holds[s]]

\* Admin state machine transitions: PENDING -> CONFIRMED -> COMPLETED / CANCELLED
ConfirmBooking(b) ==
  /\ b \in bookings
  /\ b.status = "PENDING"
  /\ bookings' = (bookings \ {b}) \cup {[b EXCEPT !.status = "CONFIRMED"]}
  /\ UNCHANGED <<holds, inflight, nextId>>

CompleteBooking(b) ==
  /\ b \in bookings
  /\ b.status = "CONFIRMED"
  /\ bookings' = (bookings \ {b}) \cup {[b EXCEPT !.status = "COMPLETED"]}
  /\ UNCHANGED <<holds, inflight, nextId>>

CancelBooking(b) ==
  /\ b \in bookings
  /\ b.status \in {"PENDING", "CONFIRMED"}
  /\ bookings' = (bookings \ {b}) \cup {[b EXCEPT !.status = "CANCELLED"]}
  /\ UNCHANGED <<holds, inflight, nextId>>

Next ==
  \/ \E u \in Users, S \in NonEmptySlotSets : AcquireHold(u, S)
  \/ \E u \in Users : ExpireHold(u)
  \/ \E u \in Users, S \in NonEmptySlotSets : BeginCreate(u, S)
  \/ \E u \in Users : CommitCreate(u)
  \/ \E b \in bookings : ConfirmBooking(b) \/ CompleteBooking(b) \/ CancelBooking(b)

Spec == Init /\ [][Next]_vars

\* SAFETY INVARIANT: No two non-cancelled bookings may share any slot
NoDoubleBooking ==
  \A b1, b2 \in bookings :
    (b1.id # b2.id /\ b1.status # "CANCELLED" /\ b2.status # "CANCELLED")
      => (b1.slots \cap b2.slots = {})

=============================================================================
