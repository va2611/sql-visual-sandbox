let SQL_ENGINE = null;
let currentSteps = [];
let currentStepIdx = 0;
let activeDb = null;
let lastRunSnapshot = null;

// Initialize Mermaid.js in Dark Theme
if (window.mermaid) {
    mermaid.initialize({
        startOnLoad: false,
        theme: 'dark',
        securityLevel: 'loose',
        flowchart: { curve: 'basis' }
    });
}

// Initialize SQL.js WASM
initSqlJs({
    locateFile: file => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/${file}`
}).then(SQL => {
    SQL_ENGINE = SQL;
}).catch(err => {
    showError("Failed to load SQLite WASM: " + err.message);
});

// 3 Built-in Instant Presets (Zero API Key Required)
const PRESETS = {
    1: {
        schema: `CREATE TABLE users (id INT PRIMARY KEY, name TEXT);\nCREATE TABLE orders (id INT PRIMARY KEY, user_id INT, amount INT);\nCREATE TABLE payments (id INT PRIMARY KEY, user_id INT, paid INT);`,
        buggy: `SELECT u.name, SUM(o.amount) AS total_order, SUM(p.paid) AS total_paid\nFROM users u\nLEFT JOIN orders o ON u.id = o.user_id\nLEFT JOIN payments p ON u.id = p.user_id\nGROUP BY u.id, u.name;`,
        cachedResult: {
            seed_sql: `INSERT INTO users VALUES (1, 'Alice'), (2, 'Bob');\nINSERT INTO orders VALUES (10, 1, 100), (11, 1, 200), (12, 2, 150);\nINSERT INTO payments VALUES (100, 1, 50), (101, 1, 50);`,
            bug_diagnosis: "Cartesian Fan-Out Bug: User 'Alice' has 2 independent orders and 2 independent payments. Chaining two LEFT JOINs directly on user_id creates a 2 x 2 = 4-row cross-multiplication, doubling both total_order (600 instead of 300) and total_paid (200 instead of 100).",
            fixed_sql: `SELECT u.name,\n  COALESCE(o.total_order, 0) AS total_order,\n  COALESCE(p.total_paid, 0) AS total_paid\nFROM users u\nLEFT JOIN (SELECT user_id, SUM(amount) AS total_order FROM orders GROUP BY user_id) o ON u.id = o.user_id\nLEFT JOIN (SELECT user_id, SUM(paid) AS total_paid FROM payments GROUP BY user_id) p ON u.id = p.user_id;`,
            execution_steps: [
                {
                    step_title: "1. Join users with orders",
                    clause: "LEFT JOIN orders",
                    explanation: "Alice (id=1) matches 2 order records, expanding her representation to 2 rows.",
                    preview_sql: "SELECT u.name, o.id AS order_id, o.amount FROM users u LEFT JOIN orders o ON u.id = o.user_id;"
                },
                {
                    step_title: "2. Chain second LEFT JOIN with payments (Fan-Out Point)",
                    clause: "LEFT JOIN payments",
                    explanation: "Each of Alice's 2 order rows multiplies with her 2 payment rows, inflating the intermediate set to 4 duplicated rows.",
                    preview_sql: "SELECT u.name, o.amount, p.paid FROM users u LEFT JOIN orders o ON u.id = o.user_id LEFT JOIN payments p ON u.id = p.user_id;"
                },
                {
                    step_title: "3. Aggregate over duplicated rows",
                    clause: "GROUP BY u.id",
                    explanation: "SUM() aggregates across the multiplied rows, artificially doubling Alice's totals.",
                    preview_sql: "SELECT u.name, SUM(o.amount) AS total_order, SUM(p.paid) AS total_paid FROM users u LEFT JOIN orders o ON u.id = o.user_id LEFT JOIN payments p ON u.id = p.user_id GROUP BY u.id, u.name;"
                }
            ]
        }
    },
    2: {
        schema: `CREATE TABLE employees (id INT, name TEXT, manager_id INT);`,
        buggy: `SELECT name FROM employees\nWHERE id NOT IN (SELECT manager_id FROM employees);`,
        cachedResult: {
            seed_sql: `INSERT INTO employees VALUES (1, 'Sarah (CEO)', NULL), (2, 'David (Lead)', 1), (3, 'Emma (Dev)', 2);`,
            bug_diagnosis: "Three-Valued Logic Trap (TRUE / FALSE / UNKNOWN): The manager_id column contains a NULL value (for CEO Sarah). In SQL, `id NOT IN (1, 2, NULL)` evaluates to `id != 1 AND id != 2 AND id != NULL`, which always yields UNKNOWN—returning 0 rows instead of 'Emma (Dev)'.",
            fixed_sql: `SELECT name FROM employees\nWHERE id NOT IN (SELECT manager_id FROM employees WHERE manager_id IS NOT NULL);`,
            execution_steps: [
                {
                    step_title: "1. Inspect raw subquery result set",
                    clause: "Subquery SELECT manager_id",
                    explanation: "The subquery returns {NULL, 1, 2}. That single NULL poisons the entire NOT IN comparison.",
                    preview_sql: "SELECT DISTINCT manager_id FROM employees;"
                },
                {
                    step_title: "2. Filter out NULLs before comparison",
                    clause: "WHERE manager_id IS NOT NULL",
                    explanation: "Excluding NULL narrows the manager set to {1, 2}, allowing SQL to accurately identify Emma (id=3) as a non-manager.",
                    preview_sql: "SELECT name FROM employees WHERE id NOT IN (SELECT manager_id FROM employees WHERE manager_id IS NOT NULL);"
                }
            ]
        }
    },
    3: {
        schema: `CREATE TABLE sales (id INT, category TEXT, amount INT);`,
        buggy: `SELECT category, SUM(amount) AS revenue\nFROM sales\nWHERE amount > 100\nGROUP BY category\nHAVING SUM(amount) > 300;`,
        cachedResult: {
            seed_sql: `INSERT INTO sales VALUES (1, 'Laptop', 250), (2, 'Laptop', 90), (3, 'Phone', 400);`,
            bug_diagnosis: "Premature Row-Level Filtering: `WHERE amount > 100` discards the $90 Laptop order before grouping occurs. As a result, Laptop's summed revenue drops to 250 (< 300) and gets excluded, even though its true total revenue is 340.",
            fixed_sql: `SELECT category, SUM(amount) AS revenue\nFROM sales\nGROUP BY category\nHAVING SUM(amount) > 300;`,
            execution_steps: [
                {
                    step_title: "1. Raw base table",
                    clause: "FROM sales",
                    explanation: "Laptop has two orders (250 and 90), totaling 340.",
                    preview_sql: "SELECT * FROM sales;"
                },
                {
                    step_title: "2. Row elimination by WHERE clause",
                    clause: "WHERE amount > 100",
                    explanation: "The $90 Laptop order is dropped before GROUP BY can aggregate it.",
                    preview_sql: "SELECT * FROM sales WHERE amount > 100;"
                }
            ]
        }
    }
};

let activePresetCache = null;

// Persist API Key in localStorage
const apiKeyInput = document.getElementById('apiKey');
apiKeyInput.value = localStorage.getItem('gemini_api_key') || '';
apiKeyInput.addEventListener('input', () => {
    localStorage.setItem('gemini_api_key', apiKeyInput.value.trim());
    activePresetCache = null;
});

document.getElementById('schemaSql').addEventListener('input', () => activePresetCache = null);
document.getElementById('buggySql').addEventListener('input', () => activePresetCache = null);

document.getElementById('toggleKeyBtn').addEventListener('click', (e) => {
    const isPass = apiKeyInput.type === 'password';
    apiKeyInput.type = isPass ? 'text' : 'password';
    e.target.textContent = isPass ? 'Hide key' : 'Show key';
});

function loadPreset(id) {
    const p = PRESETS[id];
    if (!p) return;
    document.getElementById('schemaSql').value = p.schema;
    document.getElementById('buggySql').value = p.buggy;
    activePresetCache = p.cachedResult;
    executePipeline(p.schema, p.buggy, p.cachedResult);
}

document.getElementById('runBtn').addEventListener('click', async () => {
    const schema = document.getElementById('schemaSql').value.trim();
    const buggy = document.getElementById('buggySql').value.trim();
    const apiKey = apiKeyInput.value.trim();

    if (!schema || !buggy) {
        showError("Please enter both SQL Schema and Buggy Query (or select one of the Instant Presets).");
        return;
    }

    if (activePresetCache && !apiKey) {
        executePipeline(schema, buggy, activePresetCache);
        return;
    }

    if (!apiKey) {
        showError("Please enter your Gemini API Key to debug custom queries, or click one of the 3 Instant Presets above.");
        return;
    }

    const btn = document.getElementById('runBtn');
    btn.disabled = true;
    btn.textContent = "Analyzing with Gemini & Running SQLite...";
    hideError();

    try {
        const aiData = await callGeminiAPI(apiKey, schema, buggy);
        executePipeline(schema, buggy, aiData);
    } catch (err) {
        showError("Gemini API Error:\n" + err.message);
    } finally {
        btn.disabled = false;
        btn.textContent = "Debug & Visualize Query";
    }
});

async function callGeminiAPI(apiKey, schema, buggy) {
    const model = document.getElementById('modelSelect').value;
    const systemInstruction = `You are an expert SQL Debugger. Given a SQLite-compatible CREATE TABLE schema and a potentially buggy SQL query, synthesize adversarial edge-case data that exposes silent logic flaws and return a strict JSON object.
Required JSON schema:
{
  "seed_sql": "Valid SQLite INSERT INTO statements creating 4-8 rows with tricky edge cases (NULLs, duplicate keys, orphaned rows) that expose the flaw in the original query.",
  "bug_diagnosis": "Clear, concise explanation in English of why the original query fails logically.",
  "fixed_sql": "Valid SQLite SELECT query that resolves the bug.",
  "execution_steps": [
    {
      "step_title": "Step name (e.g., 1. After LEFT JOIN)",
      "clause": "SQL clause",
      "explanation": "Brief explanation of how the intermediate dataset transforms at this step.",
      "preview_sql": "A valid SQLite SELECT query that materializes the intermediate table state for this step."
    }
  ]
}`;

    const userPrompt = `Schema:\n${schema}\n\nBuggy Query:\n${buggy}`;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents: [{ parts: [{ text: userPrompt }] }],
            generationConfig: {
                responseMimeType: "application/json",
                temperature: 0.2
            }
        })
    });

    const json = await res.json();
    if (!res.ok) {
        throw new Error(json.error?.message || `HTTP ${res.status}`);
    }
    const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    return JSON.parse(rawText);
}

async function executePipeline(schema, buggy, aiData) {
    if (!SQL_ENGINE) {
        showError("SQLite WASM is still loading. Please try again in a moment.");
        return;
    }
    hideError();

    try {
        if (activeDb) activeDb.close();
        activeDb = new SQL_ENGINE.Database();

        // 1. Create tables & inject adversarial seed data
        activeDb.run(schema);
        activeDb.run(aiData.seed_sql);

        // 2. Execute original query safely (catch syntax/window errors without blocking dashboard)
        let origObj = null;
        let origError = null;
        try {
            const origRes = activeDb.exec(buggy);
            origObj = origRes[0] || null;
        } catch (e) {
            origError = e.message;
        }

        // 3. Execute verified fixed query
        const fixedRes = activeDb.exec(aiData.fixed_sql);
        const fixedObj = fixedRes[0] || null;

        const origCount = origError ? 'ERR' : (origObj?.values?.length || 0);
        const fixedCount = fixedObj?.values?.length || 0;

        lastRunSnapshot = { schema, buggy, aiData, origCount, fixedCount };

        // 4. Render Dashboard UI
        document.getElementById('emptyState').classList.add('hidden');
        document.getElementById('dashboard').classList.remove('hidden');

        document.getElementById('diagnosisText').textContent = aiData.bug_diagnosis;
        document.getElementById('fixedSqlCode').textContent = aiData.fixed_sql;
        document.getElementById('seedSqlCode').textContent = aiData.seed_sql;

        // 5. Render Mermaid Dataflow Graph
        await renderMermaidFlow(aiData.execution_steps || [], origCount, fixedCount);

        // 6. Render Side-by-Side Diff Tables
        renderDiffTables(origObj, fixedObj, origError);

        // 7. Initialize Stepper
        currentSteps = aiData.execution_steps || [];
        currentStepIdx = 0;
        renderCurrentStep();
    } catch (sqlErr) {
        showError("SQLite WASM Setup Error:\n" + sqlErr.message + "\n\n(Tip: Ensure your Schema uses valid SQLite syntax.)");
    }
}
async function renderMermaidFlow(steps, origCount, fixedCount) {
    const container = document.getElementById('mermaidContainer');
    if (!window.mermaid) {
        container.innerHTML = `<p class="text-xs text-slate-500">Mermaid library not loaded.</p>`;
        return;
    }

    const lines = ['flowchart LR'];
    lines.push(`    START(["Seed Data Injected"])`);

    let prevNode = 'START';
    steps.forEach((step, idx) => {
        let rowCount = '?';
        try {
            const res = activeDb.exec(step.preview_sql);
            rowCount = res[0]?.values?.length ?? 0;
        } catch (e) {
            rowCount = 'err';
        }
        const safeClause = (step.clause || `Step ${idx + 1}`).replace(/["()[\]]/g, '');
        const nodeId = `S${idx}`;
        lines.push(`    ${nodeId}["${safeClause}<br/><b>${rowCount} rows</b>"]`);
        lines.push(`    ${prevNode} --> ${nodeId}`);
        prevNode = nodeId;
    });

    lines.push(`    BUGGY["Buggy Output<br/><b>${origCount} rows</b>"]:::bad`);
    lines.push(`    FIXED["Fixed Output<br/><b>${fixedCount} rows</b>"]:::good`);
    lines.push(`    ${prevNode} -.-> BUGGY`);
    lines.push(`    ${prevNode} ==> FIXED`);
    lines.push(`    classDef bad fill:#4c0519,stroke:#f43f5e,color:#fecdd3;`);
    lines.push(`    classDef good fill:#022c22,stroke:#10b981,color:#a7f3d0;`);

    const graphDefinition = lines.join('\n');
    try {
        const { svg } = await mermaid.render('mermaidSvg_' + Date.now(), graphDefinition);
        container.innerHTML = svg;
    } catch (err) {
        container.innerHTML = `<pre class="text-xs text-slate-400">${escapeHtml(graphDefinition)}</pre>`;
    }
}

function renderDiffTables(origObj, fixedObj, origError = null) {
    const fixedRowStrings = new Set(
        (fixedObj?.values || []).map(row => JSON.stringify(row))
    );
    const origRowStrings = new Set(
        (origObj?.values || []).map(row => JSON.stringify(row))
    );

    document.getElementById('origRowCount').textContent = origError
        ? 'Syntax / Runtime Error'
        : `${origObj?.values?.length || 0} rows`;
    document.getElementById('fixedRowCount').textContent = `${fixedObj?.values?.length || 0} rows`;

    if (origError) {
        document.getElementById('origTableWrap').innerHTML =
            `<div class="p-3 text-xs text-rose-300 font-mono bg-rose-950/60 rounded border border-rose-800">SQLite Execution Error:<br/>${escapeHtml(origError)}</div>`;
    } else {
        document.getElementById('origTableWrap').innerHTML = buildHtmlTable(origObj, row =>
            !fixedRowStrings.has(JSON.stringify(row)) ? 'row-diff-bad' : ''
        );
    }

    document.getElementById('fixedTableWrap').innerHTML = buildHtmlTable(fixedObj, row =>
        (origError || !origRowStrings.has(JSON.stringify(row))) ? 'row-diff-good' : ''
    );
}
function buildHtmlTable(resObj, rowClassFn = () => '') {
    if (!resObj || !resObj.columns) {
        return `<div class="p-3 text-xs text-slate-500 italic bg-slate-950 rounded border border-slate-800">Query returned 0 rows (Empty Result Set).</div>`;
    }
    const headers = resObj.columns.map(c => `<th>${escapeHtml(c)}</th>`).join('');
    const rows = resObj.values.map(row => {
        const cls = rowClassFn(row);
        const cells = row.map(val =>
            val === null
                ? `<td><span class="null-badge">NULL</span></td>`
                : `<td>${escapeHtml(String(val))}</td>`
        ).join('');
        return `<tr class="${cls}">${cells}</tr>`;
    }).join('');

    return `<table class="sql-table"><thead><tr>${headers}</tr></thead><tbody>${rows}</tbody></table>`;
}

function renderCurrentStep() {
    const wrap = document.getElementById('stepContent');
    const indicator = document.getElementById('stepIndicator');
    const prevBtn = document.getElementById('prevStepBtn');
    const nextBtn = document.getElementById('nextStepBtn');

    if (!currentSteps.length) {
        indicator.textContent = "0 / 0";
        wrap.innerHTML = `<p class="text-xs text-slate-500">No intermediate steps available.</p>`;
        return;
    }

    const step = currentSteps[currentStepIdx];
    indicator.textContent = `${currentStepIdx + 1} / ${currentSteps.length}`;
    prevBtn.disabled = currentStepIdx === 0;
    nextBtn.disabled = currentStepIdx === currentSteps.length - 1;

    let previewHtml = '';
    try {
        const stepRes = activeDb.exec(step.preview_sql);
        previewHtml = buildHtmlTable(stepRes[0]);
    } catch (e) {
        previewHtml = `<div class="p-2 text-xs text-rose-400 font-mono">Could not execute preview_sql: ${escapeHtml(e.message)}</div>`;
    }

    wrap.innerHTML = `
        <div class="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-2">
            <div class="flex items-center justify-between gap-2">
                <h3 class="text-xs font-bold text-purple-300">${escapeHtml(step.step_title)}</h3>
                <span class="px-2 py-0.5 text-[10px] font-mono bg-purple-950 text-purple-300 border border-purple-800 rounded">${escapeHtml(step.clause)}</span>
            </div>
            <p class="text-xs text-slate-300">${escapeHtml(step.explanation)}</p>
            <pre class="text-[11px] font-mono text-slate-400 bg-slate-900 p-2 rounded overflow-x-auto">${escapeHtml(step.preview_sql)}</pre>
            <div class="overflow-x-auto pt-1">${previewHtml}</div>
        </div>
    `;
}

document.getElementById('prevStepBtn').addEventListener('click', () => {
    if (currentStepIdx > 0) { currentStepIdx--; renderCurrentStep(); }
});
document.getElementById('nextStepBtn').addEventListener('click', () => {
    if (currentStepIdx < currentSteps.length - 1) { currentStepIdx++; renderCurrentStep(); }
});

document.getElementById('copyFixedBtn').addEventListener('click', (e) => {
    const text = document.getElementById('fixedSqlCode').textContent;
    navigator.clipboard.writeText(text);
    e.target.textContent = "Copied!";
    setTimeout(() => e.target.textContent = "Copy Fixed SQL", 1500);
});

document.getElementById('exportReportBtn').addEventListener('click', () => {
    if (!lastRunSnapshot) return;
    const { schema, buggy, aiData, origCount, fixedCount } = lastRunSnapshot;
    const md = [
        `# SQL-to-Visual Sandbox Debug Report`,
        ``,
        `## 1. Logic Diagnosis`,
        aiData.bug_diagnosis,
        ``,
        `## 2. SQL Schema`,
        "```sql",
        schema,
        "```",
        ``,
        `## 3. Adversarial Edge-Case Seed Data`,
        "```sql",
        aiData.seed_sql,
        "```",
        ``,
        `## 4. Original Buggy Query (${origCount} rows returned)`,
        "```sql",
        buggy,
        "```",
        ``,
        `## 5. Verified Fixed Query (${fixedCount} rows returned)`,
        "```sql",
        aiData.fixed_sql,
        "```"
    ].join('\n');

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sql-debug-report-${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(url);
});

function showError(msg) {
    const box = document.getElementById('errorBox');
    box.textContent = msg;
    box.classList.remove('hidden');
}
function hideError() {
    document.getElementById('errorBox').classList.add('hidden');
}
function escapeHtml(str) {
    return str.replace(/[&<>"']/g, m => ({ '&': '&', '<': '<', '>': '>', '"': '"', "'": "'" }[m]));
}