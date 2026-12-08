# SQL-to-Visual Sandbox & Debugger

**SQL-to-Visual Sandbox & Debugger** is an interactive, 100% client-side developer tool built for **AI OpenBuild 2026**. It combines **SQLite WebAssembly (`sql.js`)** with **Google Gemini AI** to automatically synthesize adversarial edge-case datasets, diagnose silent SQL logic bugs, compare buggy vs. fixed execution results side-by-side, and visualize intermediate query transformations step by step.

- **Live Demo:** https://va2611.github.io/sql-visual-sandbox/
- **Demo Video:** (Add YouTube link after recording)

---

## Why This Exists

Most SQL syntax errors are easy to spot, but **silent logic bugs**—such as Cartesian fan-out from multiple `LEFT JOIN`s, three-valued logic traps with `NULL` inside `NOT IN`, or filtering aggregates in `WHERE` instead of `HAVING`—return valid-looking tables with wrong numbers.

> **Core Positioning:** GitHub Copilot helps you **write** SQL faster; **SQL-to-Visual Sandbox** is a safe, isolated microscope that **proves and visualizes logic flaws** using adversarial edge-case data before your query ever touches a real database.

---

## How It Differs from SQL Copilots & Database Agents

| Dimension | SQL Copilot / Live DB Agents | SQL-to-Visual Sandbox (This Project) |
| :--- | :--- | :--- |
| **Environment & Data** | Connects directly to live Staging/Production databases with existing rows. | Spins up an isolated **in-browser SQLite WASM sandbox** and synthesizes 5–8 targeted edge-case rows. |
| **Primary Goal** | Autocomplete queries, text-to-SQL generation, and index tuning. | **Logic verification & visual debugging** across intermediate clauses (`JOIN`, `WHERE`, `GROUP BY`). |
| **Data Privacy & Safety** | Requires database credentials; risks exposing PII or running destructive queries. | **100% Privacy-First:** Only requires `CREATE TABLE` DDL; zero production data leaves your machine. |
| **Edge-Case Detection** | Misses silent bugs if production data does not yet contain `NULL`s or duplicate child records. | Actively **injects edge cases** (`NULL`s, fan-out duplicates) to force silent bugs to surface immediately. |

---

## Strengths & Trade-offs

### Key Strengths
- **Zero-Hallucination Execution:** Unlike chat-based LLMs that guess query outputs, every table rendered in the UI is executed by a real **SQLite WASM engine** running in browser RAM.
- **Side-by-Side Execution Diff:** Runs both the original and fixed queries against the exact same dataset, highlighting erroneous/extra rows in red and verified rows in green.
- **Interactive Step-by-Step Player:** Steps through intermediate SQL clauses (`FROM` -> `JOIN` -> `WHERE` -> `GROUP BY`) with live intermediate tables and row-count explanations.
- **Zero-Setup Instant Presets:** Includes 3 built-in classic SQL trap scenarios that execute immediately in the browser without requiring an API key.

### Known Limitations & Testing Observations
1. **No Query Performance / Index Profiling:** Because the sandbox operates on small, synthesized in-memory datasets, it is designed for **logic correctness** rather than benchmarking execution plans (`EXPLAIN ANALYZE`) on multi-million-row tables.
2. **SQLite Dialect Constraints:** Dialect-specific syntax from T-SQL or PostgreSQL (such as `SELECT TOP 5` or `ILIKE`) triggers SQLite syntax errors unless converted to standard SQLite syntax (`LIMIT 5`, `LOWER(...) LIKE ...`).
3. **Foreign Key Ordering in Complex Schemas:** On schemas with 5+ deeply nested foreign-key constraints, LLM-generated `INSERT` statements can occasionally violate insertion order when `PRAGMA foreign_keys = ON` is enforced.

---

## Tech Stack

- **Frontend:** HTML5, Tailwind CSS (CDN), Vanilla JavaScript (ES6+)
- **In-Browser Database:** [sql.js](https://github.com/sql-js/sql.js/) (SQLite compiled to WebAssembly)
- **AI Reasoning & Structured Output:** Google Gemini REST API (`gemini-3-flash-preview` / `gemini-3.1-flash-lite-preview` / `gemini-2.5-flash`) with JSON Schema enforcement (`responseMimeType: "application/json"`)

---

## Getting Started

Because modern browsers block loading `.wasm` binaries over the `file://` protocol, serve the project using any local static HTTP server:

### Option 1: VS Code Live Server
1. Clone or download this repository.
2. Open the folder in **Visual Studio Code**.
3. Right-click `index.html` and select **Open with Live Server**.

### Option 2: Python HTTP Server
    git clone https://github.com/va2611/sql-visual-sandbox.git
    cd sql-visual-sandbox
    python -m http.server 8000

Then open `http://localhost:8000` in your browser.

---

## License

MIT License
