# SQL-to-Visual Sandbox & Debugger

**SQL-to-Visual Sandbox & Debugger** is an interactive, 100% client-side developer tool built for **AI OpenBuild 2026**. It combines **SQLite WebAssembly (`sql.js`)** with **Google Gemini AI** to automatically synthesize adversarial edge-case datasets, diagnose silent SQL logic bugs, compare buggy vs. fixed execution results side-by-side, and visualize intermediate query transformations via **Mermaid.js** flowcharts.

- **Live Demo:** https://va2611.github.io/sql-visual-sandbox/
- **Demo Video:** (Add YouTube link after recording)

---

## Why This Exists

Most SQL syntax errors are caught immediately by the parser, but **silent logic bugs**—such as Cartesian fan-out from multiple `LEFT JOIN`s, three-valued logic traps with `NULL` inside `NOT IN`, or filtering aggregates in `WHERE` instead of `HAVING`—return valid-looking tables with wrong numbers.

> **Core Positioning:** GitHub Copilot helps you **write** SQL faster; **SQL-to-Visual Sandbox** is a safe, isolated microscope that **proves and visualizes logic flaws** using adversarial edge-case data before your query ever touches a real database.

---

## How It Differs from SQL Copilots & Live Database Agents

| Dimension | SQL Copilot / Live DB Agents | SQL-to-Visual Sandbox (This Project) |
| :--- | :--- | :--- |
| **Environment & Data** | Connects directly to live Staging/Production databases with existing rows. | Spins up an isolated **in-browser SQLite WASM sandbox** and synthesizes 5–8 targeted edge-case rows. |
| **Primary Goal** | Autocomplete queries, text-to-SQL generation, and index tuning. | **Logic verification & visual debugging** across intermediate clauses (`JOIN`, `WHERE`, `GROUP BY`). |
| **Data Privacy & Safety** | Requires database credentials; risks exposing PII or running destructive queries. | **100% Privacy-First:** Only requires `CREATE TABLE` DDL; zero production data leaves your machine. |
| **Edge-Case Detection** | Misses silent bugs if production data does not yet contain `NULL`s or duplicate child records. | Actively **injects edge cases** (`NULL`s, fan-out duplicates) to force silent bugs to surface immediately. |

---

## Key Features

- **100% Client-Side SQL Engine (`sql.js` WASM):** Spins up an in-memory SQLite database directly in the browser with zero backend setup or server latency.
- **Adversarial Edge-Case Data Generation:** Gemini AI analyzes your `CREATE TABLE` schema and buggy query to synthesize `INSERT` statements containing tricky edge cases (`NULL` values, duplicate keys, orphaned records) designed to expose the flaw.
- **Live Query Execution Dataflow Graph (Mermaid.js):** Renders an interactive flowchart tracing row counts entering and exiting each intermediate SQL clause.
- **Side-by-Side Execution Diff:** Runs both the original and fixed queries on the exact same dataset, highlighting erroneous/extra rows in red and verified rows in green (gracefully isolating SQLite syntax errors in the buggy query while still proving the AI-repaired query).
- **Interactive Step-by-Step Execution Player & Report Export:** Steps through intermediate SQL clauses with live tables and exports full Markdown debug reports (`.md`).
- **Zero-Setup Instant Presets:** Includes 3 built-in classic SQL trap scenarios that run immediately in the browser without requiring an API key.

---

## Empirical Testing & Known Limitations

We stress-tested the sandbox across 5 progressively complex SQL scenarios (covering offline presets, three-valued `NULL` logic, window functions, cross-dialect SQL, and 4-table foreign-key schemas):

| Test Case | Scenario Tested | Observed Outcome | Engineering Takeaway / Limitation |
| :--- | :--- | :--- | :--- |
| **TC 1** | 3 Instant Presets (`LEFT JOIN` fan-out, `NOT IN` `NULL`, `WHERE` vs `HAVING`) + `.md` Export | **PASS** — Mermaid flowcharts, row-count diffs, and step-by-step tables rendered cleanly offline. | Verified deterministic zero-API-key experience. |
| **TC 2** | `WHERE discount_code = NULL` equality trap | **PASS** — AI injected `NULL` records, diagnosed three-valued `UNKNOWN` behavior, and rewrote to `IS NULL`. | Accurately catches beginner `NULL` comparison mistakes. |
| **TC 3** | Filtering window function alias directly in `WHERE` (`WHERE rnk = 1`) | **SQLite Error Caught:** `misuse of aliased window function rnk` | SQLite rejects window aliases in `WHERE`; UI isolates the parser error in the buggy pane while executing the AI's CTE-wrapped fix. |
| **TC 4** | T-SQL / PostgreSQL syntax (`SELECT TOP 2 ... ILIKE '%error%'`) | **SQLite Error Caught:** `near "2": syntax error` | **Dialect Limitation:** In-browser engine strictly enforces SQLite grammar; T-SQL `TOP` and Postgres `ILIKE` require translation to `LIMIT` and `LOWER() LIKE`. |
| **TC 5** | 4-table schema with `PRAGMA foreign_keys = ON` & `INNER JOIN` dropping zero-task departments | **PASS** — AI respected parent-child `INSERT` order (`departments -> teams -> members -> tasks`) and exposed omitted departments (`Sales`, `HR`). | Strong multi-table relational reasoning; however, schemas with 6+ circular foreign keys may occasionally challenge LLM insertion ordering. |

### Additional Architectural Trade-off
- **No Query Plan / Index Benchmarking:** Because the sandbox operates on small, synthesized in-memory datasets, it is built for **logic correctness** rather than profiling `EXPLAIN ANALYZE` performance on multi-million-row production tables.

---

## Tech Stack

- **Frontend:** HTML5, Tailwind CSS (CDN), Vanilla JavaScript (ES6+), [Mermaid.js](https://mermaid.js.org/)
- **In-Browser Database:** [sql.js](https://github.com/sql-js/sql.js/) (SQLite compiled to WebAssembly)
- **AI Reasoning & Structured Output:** Google Gemini REST API (`gemini-3-flash-preview` / `gemini-3.1-flash-lite-preview` / `gemini-2.5-flash`) with JSON Schema enforcement (`responseMimeType: "application/json"`)

---

## Getting Started

Because modern browsers block loading `.wasm` binaries over the `file://` protocol, serve the project using any local static HTTP server:

    git clone https://github.com/va2611/sql-visual-sandbox.git
    cd sql-visual-sandbox
    python -m http.server 8000

Then open `http://localhost:8000` in your browser.

---

## License

MIT License
'@ | Set-Content -Path README.md -Encoding UTF8