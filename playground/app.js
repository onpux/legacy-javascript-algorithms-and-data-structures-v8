/**
 * @file Playground — Query Engine Demo
 *
 * Wires the Query Engine to the HTML UI.
 * Allows editing a JSON dataset, writing a query, and seeing results.
 */

import { query } from '../src/query-engine.js';

// ============================================================
// DOM references
// ============================================================
const datasetInput = document.getElementById('dataset-input');
const queryInput = document.getElementById('query-input');
const datasetStatus = document.getElementById('dataset-status');
const pipelineList = document.getElementById('pipeline-list');
const resultOutput = document.getElementById('result-output');
const resultStats = document.getElementById('result-stats');
const errorSection = document.getElementById('error-section');
const errorOutput = document.getElementById('error-output');

const btnRun = document.getElementById('btn-run');
const btnReset = document.getElementById('btn-reset');
const btnValidateJson = document.getElementById('btn-validate-json');
const btnCopyCode = document.getElementById('btn-copy-code');

// ============================================================
// State
// ============================================================
let currentData = [];

/**
 * Tries to parse the dataset JSON.
 * Updates UI status. Returns parsed array or null.
 * @returns {Array|null}
 */
function parseDataset() {
    const raw = datasetInput.value.trim();

    if (!raw) {
        setDatasetStatus('Dataset is empty.', false);
        currentData = [];
        return null;
    }

    try {
        const parsed = JSON.parse(raw);

        if (!Array.isArray(parsed)) {
            setDatasetStatus('Dataset must be a JSON array.', false);
            currentData = [];
            return null;
        }

        setDatasetStatus(`Valid JSON — ${parsed.length} item(s)`, true);
        currentData = parsed;
        return parsed;
    } catch (err) {
        setDatasetStatus(`Invalid JSON: ${err.message}`, false);
        currentData = [];
        return null;
    }
}

/**
 * @param {string} msg
 * @param {boolean} ok
 */
function setDatasetStatus(msg, ok) {
    datasetStatus.textContent = ok ? `✅ ${msg}` : `❌ ${msg}`;
    datasetStatus.className = 'panel__status ' + (ok ? 'panel__status--ok' : 'panel__status--err');
}

// ============================================================
// Pipeline analysis
// ============================================================

/**
 * Analyzes query source code and extracts pipeline steps.
 * Uses simple string matching (not a full parser).
 * @param {string} code
 * @returns {string[]} Human-readable step descriptions
 */
function analyzePipeline(code) {
    const steps = [];

    // Count where() calls
    const whereMatches = code.match(/\.where\(/g);
    if (whereMatches) {
        const descriptions = [];
        // Try to extract inline predicate content for display
        const whereBlocks = code.match(/\.where\(([^)]*)\)/g);
        if (whereBlocks) {
            for (const block of whereBlocks) {
                const inner = block.replace('.where(', '').replace(')', '').trim();
                descriptions.push(`\`where(${inner.length > 30 ? inner.slice(0, 30) + '…' : inner})\``);
            }
        }
        steps.push(`Filters: ${descriptions.join(', ')}`);
    }

    // orderBy
    const orderByMatch = code.match(/\.orderBy\(([^)]*)\)/);
    if (orderByMatch) {
        steps.push(`Sort: \`orderBy(${orderByMatch[1]})\``);
    }

    // select
    const selectMatch = code.match(/\.select\(([^)]*)\)/);
    if (selectMatch) {
        steps.push(`Project: \`select(${selectMatch[1]})\``);
    }

    // limit
    const limitMatch = code.match(/\.limit\(([^)]*)\)/);
    if (limitMatch) {
        steps.push(`Limit: \`limit(${limitMatch[1]})\``);
    }

    steps.push('Execute: \`.execute()\`');

    if (steps.length === 1) {
        steps[0] = 'No operations — returns shallow copy';
    }

    return steps;
}

/**
 * Renders pipeline steps in the UI.
 * @param {string} queryCode
 */
function renderPipeline(queryCode) {
    const steps = analyzePipeline(queryCode);
    pipelineList.innerHTML = steps
        .map((step, i) => `<li class="pipeline-list__item">${step}</li>`)
        .join('');
}

// ============================================================
// Query execution
// ============================================================

/**
 * Evaluates the user's query in a safe scope.
 *
 * The query code is wrapped in a function that has access to:
 * - `data` — the parsed dataset
 * - `query` — the query engine function
 *
 * @param {string} code
 * @returns {*}
 * @throws {Error}
 */
function evaluateQuery(code) {
    // Create a function from the user's code
    // `data` is injected as a local variable
    const fn = new Function('data', 'query', code);
    return fn(currentData, query);
}

/**
 * Runs the current query and updates the UI.
 */
function runQuery() {
    // Hide any previous error
    errorSection.hidden = true;
    errorOutput.textContent = '';

    // Validate dataset
    const data = parseDataset();
    if (!data) {
        resultOutput.innerHTML = '<code>Cannot execute: invalid dataset.</code>';
        resultStats.textContent = '';
        return;
    }

    // Get query code
    const queryCode = queryInput.value.trim();
    if (!queryCode) {
        resultOutput.innerHTML = '<code>Write a query and click Execute.</code>';
        resultStats.textContent = '';
        return;
    }

    // Build execution code
    // We wrap with try/catch and use the injected `data` and `query`
    const execCode = `
        try {
            const result = ${queryCode};
            return { ok: true, result };
        } catch (err) {
            return { ok: false, error: err.message || String(err) };
        }
    `;

    try {
        const outcome = evaluateQuery(execCode);

        if (!outcome.ok) {
            showError(outcome.error);
            resultOutput.innerHTML = '<code>Query failed. See error below.</code>';
            resultStats.textContent = '';
            return;
        }

        const result = outcome.result;

        // Render result
        resultOutput.textContent = JSON.stringify(result, null, 2);
        resultStats.textContent = `→ ${Array.isArray(result) ? result.length + ' item(s)' : typeof result}`;

        // Update pipeline visualization
        renderPipeline(queryCode);
    } catch (err) {
        showError(err.message || String(err));
        resultOutput.innerHTML = '<code>Unexpected error. See details below.</code>';
        resultStats.textContent = '';
    }
}

/**
 * @param {string} msg
 */
function showError(msg) {
    errorSection.hidden = false;
    errorOutput.textContent = msg;
}

// ============================================================
// Reset
// ============================================================
function resetAll() {
    // Reset dataset
    datasetInput.value = `[
  { "name": "Ana",     "age": 25, "country": "MX", "active": true  },
  { "name": "Luis",    "age": 17, "country": "MX", "active": true  },
  { "name": "Carlos",  "age": 30, "country": "CO", "active": false },
  { "name": "Sofia",   "age": 22, "country": "MX", "active": true  },
  { "name": "Pedro",   "age": 15, "country": "CO", "active": true  }
]`;
    setDatasetStatus('Ready', true);
    currentData = [];

    // Reset query
    queryInput.value = `query(data)
    .where(u => u.age >= 18)
    .where(u => u.active)
    .orderBy('age', 'asc')
    .select(['name', 'country'])
    .execute();`;

    // Reset output
    resultOutput.innerHTML = '<code>Click "Execute" to run the query.</code>';
    resultStats.textContent = '';
    errorSection.hidden = true;
    errorOutput.textContent = '';

    // Re-parse dataset
    parseDataset();
    renderPipeline(queryInput.value);
}

// ============================================================
// Copy code
// ============================================================
function copyQueryCode() {
    const code = queryInput.value.trim();

    if (!code) return;

    navigator.clipboard.writeText(code).catch(() => {
        // Fallback: select text
        queryInput.select();
    });
}

// ============================================================
// Event wiring
// ============================================================
btnRun.addEventListener('click', runQuery);
btnReset.addEventListener('click', resetAll);
btnValidateJson.addEventListener('click', parseDataset);
btnCopyCode.addEventListener('click', copyQueryCode);

// Run on Ctrl+Enter
queryInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        runQuery();
    }
});

// Re-parse dataset on input change
datasetInput.addEventListener('input', () => {
    // Don't show errors while typing — only update status
    parseDataset();
});

// ============================================================
// Init
// ============================================================
// Parse initial dataset and render pipeline
parseDataset();
renderPipeline(queryInput.value);
