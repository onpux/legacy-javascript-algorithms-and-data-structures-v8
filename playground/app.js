/**
 * @file Playground — Query Engine Demo
 *
 * Wires the Query Engine to the HTML UI.
 * Allows editing a JSON dataset, writing a query, and seeing results.
 */

import { executeQuerySource, parseQuerySource } from './query-parser.js';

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
 * Converts parsed query operations into readable pipeline steps.
 * @param {Array} operations
 * @returns {string[]} Human-readable step descriptions
 */
function analyzePipeline(operations) {
    if (operations.length === 0) {
        return ['No operations — returns copy'];
    }

    return operations.map(operation => {
        if (operation.type === 'where') return 'Filter: where(...)';
        if (operation.type === 'orderBy') {
            return `Sort: orderBy("${operation.key}", "${operation.direction}")`;
        }
        if (operation.type === 'select') {
            return `Project: select(${JSON.stringify(operation.keys)})`;
        }
        return `Limit: ${operation.value}`;
    }).concat('Execute: .execute()');
}

/**
 * Renders pipeline steps as text, never as parsed HTML.
 * @param {Array} operations
 */
function renderPipeline(operations) {
    pipelineList.replaceChildren();
    for (const step of analyzePipeline(operations)) {
        const item = document.createElement('li');
        item.className = 'pipeline-list__item';
        item.textContent = step;
        pipelineList.append(item);
    }
}

function showResultMessage(message) {
    const code = document.createElement('code');
    code.textContent = message;
    resultOutput.replaceChildren(code);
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
        showResultMessage('Cannot execute: invalid dataset.');
        resultStats.textContent = '';
        return;
    }

    // Get query code
    const queryCode = queryInput.value.trim();
    if (!queryCode) {
        showResultMessage('Write a query and click Execute.');
        resultStats.textContent = '';
        return;
    }

    try {
        const outcome = executeQuerySource(queryCode, data);
        const result = outcome.result;

        // Render result
        resultOutput.textContent = JSON.stringify(result, null, 2);
        resultStats.textContent = `→ ${Array.isArray(result) ? result.length + ' item(s)' : typeof result}`;

        // Update pipeline visualization
        renderPipeline(outcome.operations);
    } catch (err) {
        showError(err.message || String(err));
        showResultMessage('Query rejected or failed. See details below.');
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
    showResultMessage('Click "Execute" to run the query.');
    resultStats.textContent = '';
    errorSection.hidden = true;
    errorOutput.textContent = '';

    // Re-parse dataset
    parseDataset();
    renderPipeline(parseQuerySource(queryInput.value));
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
renderPipeline(parseQuerySource(queryInput.value));
