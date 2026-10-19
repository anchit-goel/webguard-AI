# Contributing to WebGuard AI

Thank you for your interest in contributing to WebGuard AI! We welcome contributions from developers, security researchers, and technical writers of all experience levels.

---

## 1. Development Setup

### Prerequisites
- Python 3.11+
- Node.js 18+ and npm
- Nmap (optional but recommended)
- Git

### Initializing the Workspace
```bash
# 1. Clone repository
git clone https://github.com/anchit-goel/webguard-AI.git
cd WebGuardAI

# 2. Setup Python virtual environment
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
playwright install chromium

# 3. Setup Frontend dependencies
cd frontend
npm install
cd ..

# 4. Initialize SQLite database & apply migrations
alembic upgrade head

# 5. Create local administrative account
python -m backend.auth create-user dev admin@webguard.internal "DeveloperPassphrase123!"
```

---

## 2. Running Verification & Tests

Always ensure both backend and frontend test suites pass before submitting a pull request:

```bash
# Run backend test suite (67 unit & integration tests)
pytest -v

# Run backend test coverage
pytest --cov=backend --cov=tools tests/

# Run frontend unit tests (28 Vitest tests)
cd frontend
npm test -- --run
npm run build
cd ..
```

---

## 3. Architecture & Extension Guides

When modifying or expanding WebGuard AI capabilities, consult the architectural documentation:

- **Adding a Security Tool**: See [Adding a Security Tool Guide](docs/guides/adding-a-tool.md). Tools must use grounded database record IDs and adhere to `RequestPolicy` rate limits and budgets.
- **Adding an LLM Provider**: See [Adding an LLM Provider Guide](docs/guides/adding-an-llm-provider.md). All providers implement `decide(state, options) -> Decision`.
- **System Architecture**: Read [System Overview](docs/architecture/system-overview.md) and [Architecture Decision Records](docs/architecture/decisions/README.md).

---

## 4. Branching & Commit Conventions

We follow [Conventional Commits](https://www.conventionalcommits.org/) for clear git history and automated changelog generation:

### Commit Message Format
```text
<type>(<scope>): <short description>

[optional body]
```

### Allowed Types
- `feat`: A new end-user feature or security tool
- `fix`: A bug fix or error handler correction
- `docs`: Documentation additions, guides, or corrections
- `refactor`: Code changes that neither fix a bug nor add a feature
- `test`: Adding missing tests or correcting existing tests
- `chore`: Maintenance tasks, dependency updates, or build configs

*Examples:*
- `feat(tools): add CORS misconfiguration analysis tool`
- `fix(agent): correctly handle timeout on unreachable port probe`
- `docs(api): update OpenAPI schema examples for scan cancellation`

---

## 5. Pull Request Checklist

Before submitting your pull request:
- [ ] Code strictly honors the loopback scope restriction (`127.0.0.1` and `localhost`).
- [ ] No raw untrusted payloads or URLs are passed directly through LLM reasoning without grounded record validation.
- [ ] All new functions and API routes include unit tests with $\ge 80\%$ test coverage.
- [ ] All existing tests pass (`pytest` and `npm test`).
- [ ] No hardcoded API keys, tokens, or local filesystem paths (`/Users/...`) remain in the codebase.
- [ ] Relevant documentation under `/docs` has been created or updated.

---

## 6. Code of Conduct

Participation in this project is governed by the [Contributor Covenant Code of Conduct](CODE_OF_CONDUCT.md). By contributing, you agree to uphold its standards.
