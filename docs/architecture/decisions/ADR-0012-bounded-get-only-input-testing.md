# ADR-0012: Bounded GET-Only Input Testing

## Status
Accepted

## Context
Automated security scanners testing web forms frequently encounter `POST`, `PUT`, or `DELETE` endpoints. Fuzzing non-GET endpoints indiscriminately risks submitting destructive transactions—such as deleting database records, creating thousands of test user accounts, triggering emails, or modifying application state.

## Decision
Constrain active input testing to **observed `GET` parameters** (query parameters and GET form fields) in this release ([`tools/input_testing.py`](tools/input_testing.py) and [`tools/parameter_discovery.py`](tools/parameter_discovery.py)). Discovered `POST`, `PUT`, and `DELETE` forms are recorded as `ObservedInput` records for visibility, but assigned an explicit `skip_reason = "Skipped non-GET form"`.

## Alternatives Considered
1. **Automated POST Form Fuzzing:** Rejected due to the high risk of corrupting target application state, triggering irreversible database mutations, or creating uncontrolled spam in local databases.
2. **Ignoring POST Forms Completely:** Rejected because visibility into discovered POST attack surfaces is valuable for security analysts even when automated fuzzing is safely skipped.

## Consequences & Trade-offs
### Positive:
- **Non-Destructive Guarantee:** Protects development servers from state corruption, spam record insertion, and destructive mutations.
- **Surface Visibility:** Analysts can see all discovered POST forms in the **Observed Endpoints** tab, accompanied by explicit skip reasons.

### Negative:
- **Coverage Limitation:** Injection vulnerabilities located exclusively in POST request bodies are not actively tested by the automated tools in this release.
