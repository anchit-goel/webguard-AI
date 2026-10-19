# ADR-0003: SQLite by Default with PostgreSQL Compatibility

## Status
Accepted

## Context
WebGuard AI must support two distinct deployment environments:
1. **Local Developer / Academic Machine:** Frictionless single-command setup on developer laptops without requiring a background database daemon.
2. **Production / Docker Environments:** Multi-user shared deployments requiring multi-process concurrency, automated backups, and client-server database architecture.

## Decision
Use **SQLAlchemy 2.0 ORM** with **Alembic** migrations, configuring **SQLite** as the zero-configuration default (`sqlite:///webguard.db`), while maintaining full **PostgreSQL** compatibility via the `psycopg` driver when `DATABASE_URL` is set.

## Alternatives Considered
1. **PostgreSQL Only:** Rejected because requiring a local Postgres instance adds significant friction for first-time evaluators and students.
2. **SQLite Only:** Rejected because SQLite file locking prevents scale-out deployments and concurrent database operations in production containers.
3. **NoSQL / Document Store (MongoDB):** Rejected because relational constraints, foreign keys, and atomic cascades are critical for tracking findings, verifications, and evidence.

## Consequences & Trade-offs
### Positive:
- **Instant Setup:** Developers can clone the repository and run migrations immediately without provisioning database servers.
- **Portability:** Seamless migration to enterprise PostgreSQL by changing a single environment variable.

### Negative:
- **Constraint Discipline:** Database queries and migrations must avoid SQLite-specific or Postgres-specific SQL syntax to ensure cross-database compatibility.
