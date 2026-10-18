# WebGuard AI — Person 1 security engine

This component is restricted to localhost and loopback targets for the academic demonstration. It performs controlled reconnaissance, HTTP and cookie analysis, endpoint/parameter discovery, TLS inspection, and limited SQL/HTML-injection indicators. It does not perform data extraction, destructive tests, or browser-based XSS execution.

## Setup from a new clone

1. Install Python 3.11 or later and Nmap. Ensure `nmap` is available in your terminal.
2. Create and activate a virtual environment:

   ```powershell
   py -m venv .venv
   .\.venv\Scripts\Activate.ps1
   ```

3. Install Python dependencies:

   ```powershell
   python -m pip install --upgrade pip
   python -m pip install -r requirements.txt
python -m playwright install chromium
   ```

4. Run the test suite:

   ```powershell
   python -B -m unittest discover -s tests -v
   ```

## Local validation demo

Start the HTTP lab in one terminal:

```powershell
python -m demo.xss_lab
```

In a second terminal, use these checks:

```powershell
python -m demo.check_cookies
python -m demo.check_sqli
python -m demo.check_verification
python -m tools.run_assessment --target http://127.0.0.1:3001
```

For TLS, run the HTTPS lab in one terminal and inspect it from another:

```powershell
python -m demo.https_lab
python -m demo.check_tls
```

The generated private test certificate is stored under `demo/.tls/`, which Git ignores. It is never added to the computer's trust store.

## Tool handoff for Person 2

- `run_assessment(target)`: runs the complete local assessment and returns structured JSON.
- `verify_finding(target, finding)`: repeats supported evidence checks. Header/cookie configuration checks may become `confirmed`; SQL and HTML-injection indicators remain `potential` after reproduction.
- `results/assessment.json`: latest CLI assessment output.

Finding statuses: `potential`, `confirmed`, `false_positive`, `informational`, and `needs_review`. Severity names: `CRITICAL`, `HIGH`, `MEDIUM`, `LOW`, and `INFO`.

For a local `HTML_INJECTION_INDICATOR`, Person 2 can call `verify_finding(target, finding, browser_verify=True)`. This launches headless Chromium and uses a harmless unique marker to confirm execution. SQL indicators remain `potential` after reproduction and require manual review.
