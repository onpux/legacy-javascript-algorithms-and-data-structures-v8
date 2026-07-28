# Query Engine — Legacy JavaScript Algorithms and Data Structures (V8)

> A lazy, immutable query engine for JSON collections.  
> Built to demonstrate JavaScript mastery through clean API design, not feature quantity.

[//]: # "🚀 Live Demo — https://usuario.github.io/legacy-javascript-algorithms-and-data-structures-v8/"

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
node tests/query-engine.test.js
```

Expected output: all tests pass.

### Open the playground

Open `playground/index.html` in any modern browser. No server required.

Edit the JSON dataset, write a query, click **Execute**. The pipeline visualization shows which operations run and in what order.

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
| **Test execution** | **✅ Verified** | `node tests/query-engine.test.js` → 38/38 passing (see note below) |
| Playground UI | ✅ Exists | `playground/index.html` |
| **Playground tested** | **⏳ Pending** | Requires opening in browser |
| Documentation | ✅ Exists | `README.md` + 5 files in `docs/` |
| **GitHub Pages** | **⏳ Pending** | Requires deploy configuration |

> **Nota sobre la verificación de tests (2026-07-28):** la primera ejecución real arrojó 31/35 passing. Se detectó un bug de inmutabilidad (shallow clone en `execute()` no protegía objetos anidados) y una aserción incorrecta en el test `Pipeline execution order`. Ambos se corrigieron: se implementó `deepClone` propio (ver decisión #11 en `docs/design-decisions.md`) y se añadieron 3 tests nuevos para el contrato de JSON anidado (`R15`). Resultado final: 38/38 passing, verificado en este entorno.

## Project tree

```
src/
  query-engine.js       ← Main library

tests/
  query-engine.test.js  ← Test suite (14 test groups)
  test-plan.md          ← Test plan document

playground/
  index.html            ← Demo UI
  styles.css            ← Dark theme styles
  app.js                ← Playground logic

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

MIT
