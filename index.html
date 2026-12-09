<!DOCTYPE html>
<html lang="en" class="dark">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>SQL-to-Visual Sandbox & Debugger</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/sql-wasm.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/mermaid@10/dist/mermaid.min.js"></script>
    <link rel="stylesheet" href="style.css">
</head>
<body class="bg-slate-950 text-slate-100 min-h-screen font-sans">
    <div class="flex flex-col lg:flex-row lg:h-screen lg:overflow-hidden">
        <!-- Left Sidebar: Input & Controls -->
        <aside class="w-full lg:w-[38%] p-5 bg-slate-900 border-b lg:border-b-0 lg:border-r border-slate-800 overflow-y-auto flex flex-col gap-4">
            <div class="flex items-center justify-between">
                <div>
                    <h1 class="text-xl font-bold text-emerald-400 tracking-tight">SQL Visual Sandbox</h1>
                    <p class="text-xs text-slate-400">In-Browser SQLite WASM + Gemini AI Debugger</p>
                </div>
                <span class="px-2 py-1 text-[11px] font-mono bg-emerald-950 text-emerald-300 border border-emerald-800 rounded">Client-Side</span>
            </div>

            <!-- API Key & Model Selector -->
            <div class="p-3 bg-slate-950/70 rounded-lg border border-slate-800 space-y-2.5">
                <div class="flex justify-between items-center">
                    <label for="apiKey" class="text-xs font-semibold text-slate-300">Gemini API Key</label>
                    <button type="button" id="toggleKeyBtn" class="text-[11px] text-sky-400 hover:underline">Show key</button>
                </div>
                <input type="password" id="apiKey" placeholder="Paste AIza... (Leave blank for Instant Presets)"
                    class="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded text-xs font-mono focus:outline-none focus:border-emerald-500">
                <div class="flex items-center justify-between gap-2">
                    <label for="modelSelect" class="text-[11px] text-slate-400">Model:</label>
                    <select id="modelSelect" class="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs font-mono text-slate-200 focus:outline-none">
                        <option value="gemini-3-flash-preview">gemini-3-flash-preview</option>
                        <option value="gemini-3.1-flash-lite-preview">gemini-3.1-flash-lite-preview</option>
                        <option value="gemini-2.5-flash">gemini-2.5-flash</option>
                    </select>
                </div>
            </div>

            <!-- Preset Cases -->
            <div>
                <p class="text-xs font-semibold text-slate-300 mb-2">Instant Presets (Zero API Key Required):</p>
                <div class="grid grid-cols-1 gap-1.5">
                    <button type="button" onclick="loadPreset(1)" class="preset-btn text-left px-3 py-2 rounded bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-xs transition flex justify-between items-center">
                        <span>1. Cartesian Fan-Out in Multi-Table LEFT JOIN</span>
                        <span class="text-[10px] text-emerald-400 font-mono">Demo</span>
                    </button>
                    <button type="button" onclick="loadPreset(2)" class="preset-btn text-left px-3 py-2 rounded bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-xs transition flex justify-between items-center">
                        <span>2. Three-Valued NULL Trap in NOT IN Subquery</span>
                        <span class="text-[10px] text-emerald-400 font-mono">Demo</span>
                    </button>
                    <button type="button" onclick="loadPreset(3)" class="preset-btn text-left px-3 py-2 rounded bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-xs transition flex justify-between items-center">
                        <span>3. Premature Filtering: WHERE vs. HAVING</span>
                        <span class="text-[10px] text-emerald-400 font-mono">Demo</span>
                    </button>
                </div>
            </div>

            <!-- SQL Inputs -->
            <div class="flex-1 flex flex-col gap-3">
                <div>
                    <label for="schemaSql" class="block text-xs font-semibold text-slate-300 mb-1">SQL Schema (CREATE TABLE...)</label>
                    <textarea id="schemaSql" rows="5" class="w-full p-2.5 bg-slate-950 border border-slate-700 rounded font-mono text-xs text-sky-200 focus:outline-none focus:border-emerald-500" placeholder="CREATE TABLE users (id INT, name TEXT);"></textarea>
                </div>
                <div>
                    <label for="buggySql" class="block text-xs font-semibold text-slate-300 mb-1">Buggy SQL Query</label>
                    <textarea id="buggySql" rows="4" class="w-full p-2.5 bg-slate-950 border border-slate-700 rounded font-mono text-xs text-amber-200 focus:outline-none focus:border-emerald-500" placeholder="SELECT * FROM users..."></textarea>
                </div>
            </div>

            <button type="button" id="runBtn" class="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 text-white font-semibold rounded-lg text-sm shadow-lg shadow-emerald-950/50 transition cursor-pointer">
                Debug & Visualize Query
            </button>
        </aside>

        <!-- Right Main Pane: Visual Debugger & Results -->
        <main class="w-full lg:w-[62%] p-5 overflow-y-auto space-y-6" id="resultsPane">
            <!-- Empty State -->
            <div id="emptyState" class="h-full flex flex-col items-center justify-center text-center text-slate-500 py-16">
                <p class="text-base font-medium text-slate-400">No Simulation Loaded</p>
                <p class="text-xs mt-1 max-w-md">Select one of the 3 <b>Instant Presets</b> on the left for an immediate live SQLite demo, or paste your own schema, query, and Gemini API key.</p>
            </div>

            <!-- Error Alert -->
            <div id="errorBox" class="hidden p-4 rounded-lg bg-rose-950/60 border border-rose-700 text-rose-200 text-xs font-mono whitespace-pre-wrap"></div>

            <!-- Main Results Container -->
            <div id="dashboard" class="hidden space-y-6">
                <!-- 1. AI Diagnosis & Fixed SQL -->
                <section class="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <h2 class="text-sm font-bold text-amber-400 uppercase tracking-wider">1. Logic Diagnosis & Fixed Query</h2>
                        <div class="flex items-center gap-2">
                            <button type="button" id="exportReportBtn" class="px-2.5 py-1 text-xs bg-sky-900/70 hover:bg-sky-800 rounded border border-sky-700 text-sky-200">Export Report (.md)</button>
                            <button type="button" id="copyFixedBtn" class="px-2.5 py-1 text-xs bg-slate-800 hover:bg-slate-700 rounded border border-slate-600 text-slate-200">Copy Fixed SQL</button>
                        </div>
                    </div>
                    <p id="diagnosisText" class="text-sm text-slate-200 leading-relaxed"></p>
                    <pre id="fixedSqlCode" class="p-3 rounded bg-slate-950 border border-emerald-800/60 font-mono text-xs text-emerald-300 overflow-x-auto"></pre>
                    <details class="text-xs text-slate-400">
                        <summary class="cursor-pointer hover:text-slate-200 select-none">Inspect Adversarial Edge-Case Seed Data injected into SQLite</summary>
                        <pre id="seedSqlCode" class="mt-2 p-3 rounded bg-slate-950 border border-slate-800 font-mono text-[11px] text-slate-300 overflow-x-auto"></pre>
                    </details>
                </section>

                <!-- 2. Visual Execution Dataflow Graph (Mermaid.js) -->
                <section class="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
                    <div class="flex items-center justify-between">
                        <h2 class="text-sm font-bold text-cyan-400 uppercase tracking-wider">2. Query Execution Dataflow Graph</h2>
                        <span class="text-[11px] text-slate-400">Live Row-Count Pipeline</span>
                    </div>
                    <div id="mermaidContainer" class="p-3 rounded-lg bg-slate-950 border border-slate-800 overflow-x-auto flex justify-center min-h-[110px]"></div>
                </section>

                <!-- 3. Side-by-Side Execution Diff -->
                <section class="space-y-3">
                    <div class="flex items-center justify-between">
                        <h2 class="text-sm font-bold text-sky-400 uppercase tracking-wider">3. Side-by-Side Execution Diff (SQLite WASM)</h2>
                        <span class="text-[11px] text-slate-400">Red: Erroneous/Extra Rows | Green: Expected Rows</span>
                    </div>
                    <div class="grid grid-cols-1 xl:grid-cols-2 gap-4">
                        <div class="p-3 rounded-xl bg-slate-900 border border-rose-900/50">
                            <div class="flex justify-between items-center mb-2">
                                <span class="text-xs font-bold text-rose-400">Original Query Output (Buggy)</span>
                                <span id="origRowCount" class="text-[11px] font-mono text-slate-400">0 rows</span>
                            </div>
                            <div id="origTableWrap" class="overflow-x-auto"></div>
                        </div>
                        <div class="p-3 rounded-xl bg-slate-900 border border-emerald-900/50">
                            <div class="flex justify-between items-center mb-2">
                                <span class="text-xs font-bold text-emerald-400">Fixed Query Output (Verified)</span>
                                <span id="fixedRowCount" class="text-[11px] font-mono text-slate-400">0 rows</span>
                            </div>
                            <div id="fixedTableWrap" class="overflow-x-auto"></div>
                        </div>
                    </div>
                </section>

                <!-- 4. Interactive Step-by-Step Stepper -->
                <section class="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-4">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <h2 class="text-sm font-bold text-purple-400 uppercase tracking-wider">4. Step-by-Step Intermediate Transformations</h2>
                        <div class="flex items-center gap-2">
                            <button type="button" id="prevStepBtn" class="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-medium">← Prev Step</button>
                            <span id="stepIndicator" class="text-xs font-mono text-slate-300 px-2">1 / 1</span>
                            <button type="button" id="nextStepBtn" class="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-medium">Next Step →</button>
                        </div>
                    </div>
                    <div id="stepContent" class="space-y-3"></div>
                </section>
            </div>
        </main>
    </div>

    <script src="app.js"></script>
</body>
</html>