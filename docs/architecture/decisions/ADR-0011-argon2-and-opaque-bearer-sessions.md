# ADR-0011: Argon2id Password Hashing and Opaque Bearer Sessions

## Status
Accepted

## Context
WebGuard AI requires local analyst authentication to protect assessment results and scan controls. JWT (JSON Web Tokens) are popular for stateless authentication, but JWTs cannot be easily revoked without distributed blacklists, and storing sensitive user claims inside signed tokens presents unnecessary complexity for a local security console.

## Decision
Implement authentication using **Argon2id** password hashing and **random opaque expiring bearer sessions** ([`backend/auth.py`](backend/auth.py)).
- Passwords are verified using `argon2-cffi`.
- On login, a 32-byte cryptographically secure random token is generated.
- The server stores only the **SHA-256 hash** of the token in the database, with a 12-hour expiration timestamp.
- User accounts are temporarily locked for 15 minutes after 5 consecutive failed login attempts.

## Alternatives Considered
1. **JSON Web Tokens (JWT):** Rejected because stateless JWTs cannot be instantly revoked upon logout without maintaining a token revocation list, and bearer hashes provide simpler, stronger security for this architecture.
2. **Bcrypt:** Modern, but Argon2id is the winner of the Password Hashing Competition (PHC) and provides superior resistance against GPU/ASIC-based cracking attacks.

## Consequences & Trade-offs
### Positive:
- **Instant Revocation:** Calling `POST /api/auth/logout` deletes the token hash immediately, instantly invalidating the session.
- **Database Leak Resilience:** If the database file (`webguard.db`) is leaked or committed by accident, session tokens cannot be derived from their SHA-256 digests.
- **Brute-Force Immunity:** Built-in account lockout prevents automated credential guessing attacks.

### Negative:
- **Database Lookup per Request:** Every authenticated request requires a fast indexed query against `session_tokens` to resolve the active user.
