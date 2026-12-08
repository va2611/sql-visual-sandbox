let SQL_ENGINE = null;
let currentSteps = [];
let currentStepIdx = 0;
let activeDb = null;

// Khởi tạo SQL.js WASM
initSqlJs({
    locateFile: file => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/${file}`
}).then(SQL => {
    SQL_ENGINE = SQL;
}).catch(err => {
    showError("Không thể tải SQLite WASM: " + err.message);
});

// Dữ liệu 3 kịch bản mẫu chạy ngay không cần API Key
const PRESETS = {
    1: {
        schema: `CREATE TABLE users (id INT PRIMARY KEY, name TEXT);\nCREATE TABLE orders (id INT PRIMARY KEY, user_id INT, amount INT);\nCREATE TABLE payments (id INT PRIMARY KEY, user_id INT, paid INT);`,
        buggy: `SELECT u.name, SUM(o.amount) AS total_order, SUM(p.paid) AS total_paid\nFROM users u\nLEFT JOIN orders o ON u.id = o.user_id\nLEFT JOIN payments p ON u.id = p.user_id\nGROUP BY u.id, u.name;`,
        cachedResult: {
            seed_sql: `INSERT INTO users VALUES (1, 'An'), (2, 'Bình');\nINSERT INTO orders VALUES (10, 1, 100), (11, 1, 200), (12, 2, 150);\nINSERT INTO payments VALUES (100, 1, 50), (101, 1, 50);`,
            bug_diagnosis: "Lỗi nhân bản dòng (Cartesian Fan-out): User 'An' có 2 đơn hàng và 2 thanh toán độc lập. Khi LEFT JOIN cả hai bảng cùng lúc theo user_id, SQL tạo ra 2 x 2 = 4 dòng tổ hợp, làm tổng tiền đơn hàng bị nhân đôi (600 thay vì 300) và tiền thanh toán cũng bị nhân đôi (200 thay vì 100).",
            fixed_sql: `SELECT u.name,\n  COALESCE(o.total_order, 0) AS total_order,\n  COALESCE(p.total_paid, 0) AS total_paid\nFROM users u\nLEFT JOIN (SELECT user_id, SUM(amount) AS total_order FROM orders GROUP BY user_id) o ON u.id = o.user_id\nLEFT JOIN (SELECT user_id, SUM(paid) AS total_paid FROM payments GROUP BY user_id) p ON u.id = p.user_id;`,
            execution_steps: [
                {
                    step_title: "1. Kết nối bảng orders",
                    clause: "LEFT JOIN orders",
                    explanation: "User 'An' (id=1) khớp với 2 đơn hàng nên tách thành 2 dòng.",
                    preview_sql: "SELECT u.name, o.id AS order_id, o.amount FROM users u LEFT JOIN orders o ON u.id = o.user_id;"
                },
                {
                    step_title: "2. Tiếp tục nối bảng payments (Điểm sinh lỗi)",
                    clause: "LEFT JOIN payments",
                    explanation: "Mỗi dòng đơn hàng của 'An' lại nhân chéo với 2 dòng thanh toán -> phình thành 4 dòng trùng lặp!",
                    preview_sql: "SELECT u.name, o.amount, p.paid FROM users u LEFT JOIN orders o ON u.id = o.user_id LEFT JOIN payments p ON u.id = p.user_id;"
                },
                {
                    step_title: "3. Gom nhóm tính tổng sai lệch",
                    clause: "GROUP BY u.id",
                    explanation: "Hàm SUM() cộng toàn bộ các dòng đã bị nhân bản, khiến kết quả của 'An' tăng gấp đôi.",
                    preview_sql: "SELECT u.name, SUM(o.amount) AS total_order, SUM(p.paid) AS total_paid FROM users u LEFT JOIN orders o ON u.id = o.user_id LEFT JOIN payments p ON u.id = p.user_id GROUP BY u.id, u.name;"
                }
            ]
        }
    },
    2: {
        schema: `CREATE TABLE employees (id INT, name TEXT, manager_id INT);`,
        buggy: `SELECT name FROM employees\nWHERE id NOT IN (SELECT manager_id FROM employees);`,
        cachedResult: {
            seed_sql: `INSERT INTO employees VALUES (1, 'Hùng (CEO)', NULL), (2, 'Lan (Lead)', 1), (3, 'Minh (Dev)', 2);`,
            bug_diagnosis: "Bẫy logic 3 giá trị (TRUE / FALSE / UNKNOWN) của SQL: Cột manager_id chứa giá trị NULL (của CEO Hùng). Trong SQL, biểu thức `id NOT IN (1, 2, NULL)` tương đương `id != 1 AND id != 2 AND id != NULL`, luôn trả về UNKNOWN, khiến truy vấn trả về 0 dòng thay vì trả về 'Minh (Dev)'.",
            fixed_sql: `SELECT name FROM employees\nWHERE id NOT IN (SELECT manager_id FROM employees WHERE manager_id IS NOT NULL);`,
            execution_steps: [
                {
                    step_title: "1. Tập danh sách manager_id trong subquery",
                    clause: "Subquery SELECT manager_id",
                    explanation: "Subquery trả về tập giá trị {NULL, 1, 2}. Sự xuất hiện của NULL sẽ làm hỏng phép so sánh NOT IN.",
                    preview_sql: "SELECT DISTINCT manager_id FROM employees;"
                },
                {
                    step_title: "2. Lọc bỏ NULL trước khi so sánh",
                    clause: "WHERE manager_id IS NOT NULL",
                    explanation: "Khi loại bỏ NULL, tập quản lý chỉ còn {1, 2}, giúp SQL xác định chính xác nhân viên id=3 không quản lý ai.",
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
            bug_diagnosis: "Lọc sớm sai tầng dữ liệu: Mệnh đề `WHERE amount > 100` đã loại bỏ giao dịch Laptop trị giá 90 trước khi gom nhóm. Do đó tổng doanh thu Laptop chỉ còn 250 (< 300) và bị loại oan khỏi báo cáo, dù thực tế tổng của nó là 340.",
            fixed_sql: `SELECT category, SUM(amount) AS revenue\nFROM sales\nGROUP BY category\nHAVING SUM(amount) > 300;`,
            execution_steps: [
                {
                    step_title: "1. Dữ liệu thô ban đầu",
                    clause: "FROM sales",
                    explanation: "Laptop có 2 đơn (250 và 90), tổng thực tế là 340.",
                    preview_sql: "SELECT * FROM sales;"
                },
                {
                    step_title: "2. Tác động của WHERE amount > 100",
                    clause: "WHERE",
                    explanation: "Đơn hàng 90 của Laptop bị xóa sổ ngay từ vòng gửi xe trước khi kịp tính tổng.",
                    preview_sql: "SELECT * FROM sales WHERE amount > 100;"
                }
            ]
        }
    }
};

let activePresetCache = null;

// Khôi phục API Key từ localStorage
const apiKeyInput = document.getElementById('apiKey');
apiKeyInput.value = localStorage.getItem('gemini_api_key') || '';
apiKeyInput.addEventListener('input', () => {
    localStorage.setItem('gemini_api_key', apiKeyInput.value.trim());
    activePresetCache = null; // Xóa cache nếu người dùng tự chỉnh sửa
});

document.getElementById('schemaSql').addEventListener('input', () => activePresetCache = null);
document.getElementById('buggySql').addEventListener('input', () => activePresetCache = null);

document.getElementById('toggleKeyBtn').addEventListener('click', (e) => {
    const isPass = apiKeyInput.type === 'password';
    apiKeyInput.type = isPass ? 'text' : 'password';
    e.target.textContent = isPass ? 'Ẩn key' : 'Hiện key';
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
        showError("Vui lòng nhập đầy đủ SQL Schema và Buggy Query (hoặc chọn 1 Kịch bản mẫu).");
        return;
    }

    // Nếu đang dùng preset chưa sửa đổi và không nhập API key -> chạy cache ngay
    if (activePresetCache && !apiKey) {
        executePipeline(schema, buggy, activePresetCache);
        return;
    }

    if (!apiKey) {
        showError("Vui lòng nhập Gemini API Key để phân tích câu truy vấn tùy chỉnh, hoặc bấm chọn 1 trong 3 Kịch bản mẫu ở trên.");
        return;
    }

    const btn = document.getElementById('runBtn');
    btn.disabled = true;
    btn.textContent = "Đang gọi Gemini AI & chạy SQLite...";
    hideError();

    try {
        const aiData = await callGeminiAPI(apiKey, schema, buggy);
        executePipeline(schema, buggy, aiData);
    } catch (err) {
        showError("Lỗi gọi Gemini API:\n" + err.message);
    } finally {
        btn.disabled = false;
        btn.textContent = "Phân tích & Chạy mô phỏng";
    }
});

async function callGeminiAPI(apiKey, schema, buggy) {
    const model = document.getElementById('modelSelect').value;
    const systemInstruction = `Bạn là chuyên gia SQL Debugger. Nhiệm vụ của bạn là nhận SQL Schema và một câu SQL Query có thể chứa lỗi logic, hiệu năng hoặc bẫy dữ liệu biên, sau đó trả về một đối tượng JSON chuẩn xác 100% cú pháp SQLite.
Cấu trúc JSON bắt buộc:
{
  "seed_sql": "Các câu lệnh INSERT INTO chuẩn SQLite tạo 4-8 dòng dữ liệu mẫu cố tình chứa edge-cases (NULL, trùng lặp, bản ghi mồ côi) để làm lộ rõ lỗi của query gốc.",
  "bug_diagnosis": "Giải thích ngắn gọn, rõ ràng bằng tiếng Việt nguyên nhân sai logic.",
  "fixed_sql": "Câu lệnh SELECT chuẩn cú pháp SQLite đã sửa hoàn chỉnh.",
  "execution_steps": [
    {
      "step_title": "Tên bước (VD: 1. Sau khi LEFT JOIN)",
      "clause": "Mệnh đề SQL tương ứng",
      "explanation": "Giải thích ngắn gọn dữ liệu đã biến đổi thế nào ở bước này",
      "preview_sql": "Một câu SELECT hợp lệ chạy được trên SQLite để hiển thị bảng dữ liệu trung gian ở bước này"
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

function executePipeline(schema, buggy, aiData) {
    if (!SQL_ENGINE) {
        showError("SQLite WASM chưa sẵn sàng, vui lòng tải lại trang.");
        return;
    }
    hideError();

    try {
        if (activeDb) activeDb.close();
        activeDb = new SQL_ENGINE.Database();

        // 1. Tạo bảng & nạp dữ liệu biên
        activeDb.run(schema);
        activeDb.run(aiData.seed_sql);

        // 2. Thực thi cả 2 câu query
        const origRes = activeDb.exec(buggy);
        const fixedRes = activeDb.exec(aiData.fixed_sql);

        // 3. Hiển thị UI
        document.getElementById('emptyState').classList.add('hidden');
        document.getElementById('dashboard').classList.remove('hidden');

        document.getElementById('diagnosisText').textContent = aiData.bug_diagnosis;
        document.getElementById('fixedSqlCode').textContent = aiData.fixed_sql;
        document.getElementById('seedSqlCode').textContent = aiData.seed_sql;

        renderDiffTables(origRes[0], fixedRes[0]);

        // 4. Khởi tạo Stepper
        currentSteps = aiData.execution_steps || [];
        currentStepIdx = 0;
        renderCurrentStep();
    } catch (sqlErr) {
        showError("Lỗi thực thi SQLite WASM:\n" + sqlErr.message + "\n\n(Gợi ý: Kiểm tra lại cú pháp SQLite của Schema/Query hoặc dữ liệu Seed của AI)");
    }
}

function renderDiffTables(origObj, fixedObj) {
    const fixedRowStrings = new Set(
        (fixedObj?.values || []).map(row => JSON.stringify(row))
    );
    const origRowStrings = new Set(
        (origObj?.values || []).map(row => JSON.stringify(row))
    );

    document.getElementById('origRowCount').textContent = `${origObj?.values?.length || 0} dòng`;
    document.getElementById('fixedRowCount').textContent = `${fixedObj?.values?.length || 0} dòng`;

    document.getElementById('origTableWrap').innerHTML = buildHtmlTable(origObj, row =>
        !fixedRowStrings.has(JSON.stringify(row)) ? 'row-diff-bad' : ''
    );
    document.getElementById('fixedTableWrap').innerHTML = buildHtmlTable(fixedObj, row =>
        !origRowStrings.has(JSON.stringify(row)) ? 'row-diff-good' : ''
    );
}

function buildHtmlTable(resObj, rowClassFn = () => '') {
    if (!resObj || !resObj.columns) {
        return `<div class="p-3 text-xs text-slate-500 italic bg-slate-950 rounded border border-slate-800">Truy vấn trả về 0 dòng dữ liệu (Empty Result Set).</div>`;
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
        wrap.innerHTML = `<p class="text-xs text-slate-500">Không có dữ liệu từng bước.</p>`;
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
        previewHtml = `<div class="p-2 text-xs text-rose-400 font-mono">Không chạy được preview_sql: ${escapeHtml(e.message)}</div>`;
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
    e.target.textContent = "Đã copy!";
    setTimeout(() => e.target.textContent = "Copy Fixed SQL", 1500);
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
    return str.replace(/[&<>"']/g, m => ({ '&': '&', '<': '<', '>': '>', '"': '"', "'": "'", }[m]));
}