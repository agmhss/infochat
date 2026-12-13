# Security Specification: GTK AI Assistant Stats

## Data Invariants
1. A statistics document must always have `visitorCount`, `replyCount`, and `updatedAt`.
2. Counters can only be incremented by exactly 1 per update.
3. `updatedAt` must be set to the server timestamp.
4. Statistics cannot be deleted.
5. Statistics IDs must be valid strings.

## The "Dirty Dozen" Payloads (Deny Cases)
1. **Decrement Visitor Count**: `{ visitorCount: 0 }` (when existing is 1)
2. **Jump Visitor Count**: `{ visitorCount: 10 }` (when existing is 1)
3. **Ghost Field Injection**: `{ visitorCount: 2, ghost: "BOO" }`
4. **Invalid Type for Visitor Count**: `{ visitorCount: "many" }`
5. **Spoofed Timestamp**: `{ visitorCount: 2, updatedAt: timestamp("2000-01-01T00:00:00Z") }`
6. **Self-Deletion Request**: (Delete operation)
7. **Malformed ID**: `stats/!!!!!`
8. **Unauthorized Full Update**: `{ visitorCount: 2, replyCount: 5 }` (Trying to update both at once if logic only allows one)
9. **Creation with Shadow Field**: `{ visitorCount: 0, replyCount: 0, updatedAt: request.time, admin: true }`
10. **Incrementing by 0**: `{ visitorCount: 1, updatedAt: request.time }` (when existing is 1)
11. **Negative Count Initialization**: `{ visitorCount: -1, replyCount: 0, updatedAt: request.time }`
12. **Missing Required Fields on Create**: `{ visitorCount: 0, updatedAt: request.time }` (missing `replyCount`)
