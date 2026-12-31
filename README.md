# Query Engine — Legacy JavaScript Algorithms and Data Structures (V8)

> A lazy, immutable query engine for JSON collections.  
> Built to demonstrate JavaScript mastery through clean API design, not feature quantity.

[//]: # "🚀 Live Demo — https://onpux.github.io/legacy-javascript-algorithms-and-data-structures-v8/"

---

## What is this?

This is **not** an application. This is a **JavaScript library** that lets you query arrays of objects with a fluent, lazy, immutable API.

```javascript
import { query } from './src/query-engine.js';

const result = query(users)
    .where(user => user.age >= 18)
    .orderBy('age', 'desc')
    .select(['name', 'country'])
    .limit(10)
    .execute();
```

It demonstrates:

- **Fluent API design** — each method returns a new Query instance
- **Lazy execution** — nothing happens until `.execute()` is called
- **Immutability** — no mutation, no side effects
- **Consistent error handling** — every parameter is validated at call time
- **ES6+ patterns** — private fields, arrow functions, destructuring, modules
- **Testing** — comprehensive test suite with `node:test`

---

## Why does this exist?

The **Legacy JavaScript Algorithms and Data Structures (V8)** certificate from freeCodeCamp proves you completed exercises. This project proves you can **design a real library** with:

- Public API coherence
- Separation of concerns
- Defensive programming
- Test-driven planning
- Documentation that reveals engineering judgment

A badge says you passed. This code says you can build.

---

## Quick start

### Prerequisites

- Node.js 18+ (for `node:test`)

### Run the tests

```bash
npm test
```

Expected output: all 47 tests pass.

### Open the playground

Open `playground/index.html` in any modern browser. No server required.

Edit the JSON dataset, write a declarative query, and click **Execute**. The playground accepts only the documented query grammar; it does not run JavaScript supplied in the query field.

```javascript
query(data)
    .where(user => user.age >= 18 && user.active === true)
    .orderBy('age', 'desc')
    .select(['name', 'country'])
    .limit(10)
    .execute();
```

The playground supports `where` predicates with field paths, strings, numbers, booleans, `null`, parentheses, `!`, `&&`, `||`, `===`, `!==`, and numeric/string comparisons. Its only pipeline methods are `where`, `orderBy`, `select`, `limit`, and the final `execute`.

The parser exposes configurable limits through the second argument to
`parseQuerySource` and the third argument to `executeQuerySource`. Defaults are
4,096 query characters, 512 tokens, AST depth 32, and 10,000 evaluation steps.
Callers may lower these limits; the parser rejects values above those hard
ceilings.

## Security model and limitations

- The playground tokenizes the query and parses it into an AST; an interpreter evaluates only the operators and pipeline methods listed above. Arbitrary JavaScript, assignments, function calls, and prototype-sensitive field names are rejected. No `eval()` or `new Function()` is used.
- Dataset content is parsed as JSON and result/pipeline content is rendered as text. The playground's CSP allows only its local scripts and styles and disables network connections.
- This parser is a safer query language, not a general JavaScript sandbox or a defense against browser/runtime vulnerabilities. The exported library API still accepts JavaScript callback predicates in `.where()`; those callbacks are intended for trusted code, not user-entered query text.
- The parser enforces query length, token, AST-depth, and evaluation-step limits and throws a `RangeError` when a limit is exceeded. These limits cover query parsing/evaluation, not the size or nesting depth of JSON entered in the dataset editor. The exported library API still has no execution budget and its JavaScript callbacks are trusted-code only.

## Verification

```bash
npm test
```

The test command runs the query-engine and parser regression suites with Node.js's built-in test runner. The GitHub Actions workflow runs the same command with read-only repository permissions and a SHA-pinned checkout action.

---

## API Reference

### `query(collection)`

Creates a new Query instance.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `collection` | `Array<Object>` | Yes | Array of objects to query |

**Throws:** `TypeError` if not an array.

---

### `.where(predicate)`

Adds a filter. Multiple `where()` calls combine with AND.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `predicate` | `(item) => boolean` | Yes | Filter function |

```javascript
query(users).where(user => user.age >= 18);
query(users)
    .where(user => user.age >= 18)
    .where(user => user.country === 'MX');
```

**Throws:** `TypeError` if not a function.

---

### `.orderBy(key, direction?)`

Sorts by a key.

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `key` | `string` | Yes | — | Object key to sort by |
| `direction` | `'asc' \| 'desc'` | No | `'asc'` | Sort direction |

```javascript
query(users).orderBy('age');
query(users).orderBy('age', 'desc');
```

**Throws:** `TypeError` if key is not a string or direction is invalid.

---

### `.select(keys)`

Projects only the specified fields.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `keys` | `string[]` | Yes | Fields to include |

```javascript
query(users).select(['name', 'age']);
```

Non-existent keys are silently omitted.

**Throws:** `TypeError` if not an array of strings.

---

### `.limit(n)`

Limits the number of results.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `n` | `number` | Yes | Maximum results (positive integer) |

```javascript
query(users).limit(10);
```

**Throws:** `TypeError` if not an integer. `RangeError` if ≤ 0.

---

### `.execute()`

Executes the pipeline and returns results.

Execution order is always: **where → orderBy → select → limit**, regardless of chain order.

```javascript
const result = query(users)
    .limit(2)          // chained first
    .where(u => u.active)  // chained second
    .execute();
// Result: 2 active users (where runs before limit)
```

**Returns:** `Array<Object>` — a new array (original is never mutated).

---

## Project status

| Aspect | Status | Evidence |
|--------|--------|----------|
| Project structure | ✅ Exists | Tree below |
| API design | ✅ Exists | `docs/api-design.md` (frozen before implementation) |
| Implementation | ✅ Exists | `src/query-engine.js` |
| Test suite | ✅ Exists | `tests/query-engine.test.js` |
| Parser security tests | ✅ Exists | `tests/query-parser.test.js` |
| **Test execution** | **✅ Verified** | `npm test` → 47/47 passing |
| Playground UI | ✅ Exists | `playground/index.html` |
| **Playground tested** | **✅ Verified** | Browser run: default query works; assignment payload rejected; HTML-like pipeline value remains text |
| Documentation | ✅ Exists | `README.md` + 5 files in `docs/` |
| **GitHub Pages** | **⏳ Pending** | Requires deploy configuration |

> Las pruebas de seguridad del parser incluyen rechazos de asignaciones, llamadas arbitrarias, métodos no permitidos y acceso a propiedades sensibles de prototipos.

## Project tree

```
src/
  query-engine.js       ← Main library

tests/
  query-engine.test.js  ← Test suite (14 test groups)
  query-parser.test.js  ← Parser and injection regressions
  test-plan.md          ← Test plan document

playground/
  index.html            ← Demo UI
  styles.css            ← Dark theme styles
  app.js                ← Safe UI and query execution
  query-parser.js       ← Whitelisted tokenizer, parser, and evaluator

docs/
  product-discovery.md  ← Why this project exists
  requirements.md       ← Measurable requirements (R01-R16)
  api-design.md         ← API design (frozen before implementation)
  design-decisions.md   ← Architectural decisions with rationale

package.json            ← ES Module config
```

---

## Project structure principles

- **Código antes que documentación** — docs describe what exists, not what we plan to build
- **API congelada antes de implementar** — `docs/api-design.md` was frozen before the first line of `src/query-engine.js`
- **Tests antes que implementación** — test cases were defined while the API was being designed
- **Playground como demostración, no como producto** — minimal UI, exists only to demonstrate the library

---

## License

MIT. See [LICENSE](LICENSE).
