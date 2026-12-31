/**
 * @file Query Engine for JSON Collections
 * @module query-engine
 *
 * A lazy, immutable query engine for filtering, sorting, projecting,
 * and limiting arrays of objects using a fluent API.
 *
 * @example
 * import { query } from './query-engine.js';
 *
 * const result = query(users)
 *     .where(user => user.age >= 18)
 *     .orderBy('age', 'desc')
 *     .select(['name', 'country'])
 *     .limit(10)
 *     .execute();
 */

// ============================================================
// Internal operation type definitions
// ============================================================

/**
 * @typedef {Object} WhereOp
 * @property {'where'} type
 * @property {(item: Object) => boolean} predicate
 */

/**
 * @typedef {Object} OrderByOp
 * @property {'orderBy'} type
 * @property {string} key
 * @property {'asc'|'desc'} direction
 */

/**
 * @typedef {Object} SelectOp
 * @property {'select'} type
 * @property {string[]} keys
 */

/**
 * @typedef {Object} LimitOp
 * @property {'limit'} type
 * @property {number} n
 */

/**
 * @typedef {WhereOp | OrderByOp | SelectOp | LimitOp} Operation
 */

// ============================================================
// Validation helpers
// ============================================================

/**
 * Validates that the collection is an array.
 * @param {*} collection
 * @throws {TypeError}
 */
function assertArray(collection) {
    if (!Array.isArray(collection)) {
        throw new TypeError(
            `query(): expected an array, got ${collection === null ? 'null' : typeof collection}`
        );
    }
}

/**
 * Validates that the argument is a function.
 * @param {*} fn
 * @param {string} method
 * @throws {TypeError}
 */
function assertFunction(fn, method) {
    if (typeof fn !== 'function') {
        throw new TypeError(
            `Query.${method}(): expected a function, got ${fn === null ? 'null' : typeof fn}`
        );
    }
}

/**
 * Validates that the argument is a string.
 * @param {*} value
 * @param {string} method
 * @param {string} paramName
 * @throws {TypeError}
 */
function assertString(value, method, paramName) {
    if (typeof value !== 'string') {
        throw new TypeError(
            `Query.${method}(): expected ${paramName} to be a string, got ${value === null ? 'null' : typeof value}`
        );
    }
}

/**
 * Validates that direction is 'asc' or 'desc'.
 * @param {*} direction
 * @param {string} method
 * @throws {TypeError}
 */
function assertValidDirection(direction, method) {
    if (direction !== 'asc' && direction !== 'desc') {
        throw new TypeError(
            `Query.${method}(): direction must be "asc" or "desc", got "${String(direction)}"`
        );
    }
}

/**
 * Validates that the argument is an array of strings.
 * @param {*} keys
 * @param {string} method
 * @throws {TypeError}
 */
function assertStringArray(keys, method) {
    if (!Array.isArray(keys)) {
        throw new TypeError(
            `Query.${method}(): expected an array, got ${keys === null ? 'null' : typeof keys}`
        );
    }
    for (let i = 0; i < keys.length; i++) {
        if (typeof keys[i] !== 'string') {
            throw new TypeError(
                `Query.${method}(): all keys must be strings, but key at index ${i} is ${typeof keys[i]}`
            );
        }
    }
}

/**
 * Validates that the argument is a positive integer.
 * @param {*} n
 * @param {string} method
 * @throws {TypeError|RangeError}
 */
function assertPositiveInteger(n, method) {
    if (typeof n !== 'number' || !Number.isInteger(n)) {
        throw new TypeError(
            `Query.${method}(): expected a positive integer, got ${typeof n === 'number' ? n : typeof n}`
        );
    }
    if (n <= 0) {
        throw new RangeError(
            `Query.${method}(): expected a positive integer, got ${n}`
        );
    }
}

// ============================================================
// Comparison helpers
// ============================================================

/**
 * Compares two values for sorting.
 * Handles null/undefined (sorted to end), strings (localeCompare),
 * and everything else (numeric comparison).
 *
 * @param {*} a
 * @param {*} b
 * @returns {number} -1, 0, or 1
 */
function compare(a, b) {
    // null/undefined sort to end
    if (a == null && b == null) return 0;
    if (a == null) return 1;
    if (b == null) return -1;

    // String comparison
    if (typeof a === 'string' && typeof b === 'string') {
        return a.localeCompare(b);
    }

    // Numeric (or mixed) comparison
    if (a < b) return -1;
    if (a > b) return 1;
    return 0;
}

// ============================================================
// Pipeline executors
// ============================================================

/**
 * @typedef {Object} PipelineGroups
 * @property {WhereOp[]} filters
 * @property {OrderByOp|null} orderByOp
 * @property {SelectOp|null} selectOp
 * @property {LimitOp|null} limitOp
 */

/**
 * Groups pipeline operations by type.
 * For non-where operations, only the last occurrence is kept.
 * @param {Operation[]} pipeline
 * @returns {PipelineGroups}
 */
function groupPipeline(pipeline, consumeStep) {
    /** @type {PipelineGroups} */
    const groups = {
        filters: [],
        orderByOp: null,
        selectOp: null,
        limitOp: null,
    };

    for (const op of pipeline) {
        consumeStep();
        switch (op.type) {
            case 'where':
                groups.filters.push(op);
                break;
            case 'orderBy':
                groups.orderByOp = op;
                break;
            case 'select':
                groups.selectOp = op;
                break;
            case 'limit':
                groups.limitOp = op;
                break;
        }
    }

    return groups;
}

/**
 * Applies all filter operations (AND).
 * @param {Object[]} data
 * @param {WhereOp[]} filters
 * @returns {Object[]}
 */
function applyFilters(data, filters, consumeStep) {
    if (filters.length === 0) return data;

    let result = data;
    for (const filter of filters) {
        result = result.filter(item => {
            consumeStep();
            return filter.predicate(item);
        });
    }
    return result;
}

/**
 * Applies an orderBy operation.
 * @param {Object[]} data
 * @param {OrderByOp} op
 * @returns {Object[]}
 */
function applyOrderBy(data, op, consumeStep) {
    if (!op) return data;

    // Create a copy before sorting (sort mutates in place)
    const sorted = [];
    for (const item of data) {
        consumeStep();
        sorted.push(item);
    }
    const direction = op.direction;

    sorted.sort((a, b) => {
        consumeStep();
        const cmp = compare(a[op.key], b[op.key]);
        return direction === 'desc' ? -cmp : cmp;
    });

    return sorted;
}

/**
 * Applies a select (projection) operation.
 * @param {Object[]} data
 * @param {SelectOp} op
 * @returns {Object[]}
 */
function applySelect(data, op, consumeStep) {
    if (!op) return data;

    return data.map(item => {
        consumeStep();
        const projected = {};
        for (const key of op.keys) {
            consumeStep();
            if (Object.prototype.hasOwnProperty.call(item, key)) {
                projected[key] = item[key];
            }
        }
        return projected;
    });
}

/**
 * Applies a limit operation.
 * @param {Object[]} data
 * @param {LimitOp} op
 * @returns {Object[]}
 */
function applyLimit(data, op, consumeStep) {
    if (!op) return data;

    const result = [];
    for (let index = 0; index < Math.min(data.length, op.n); index++) {
        consumeStep();
        result.push(data[index]);
    }
    return result;
}

/**
 * Creates a fully independent copy of a JSON-serializable value.
 *
 * Scope (intentionally limited — see docs/design-decisions.md):
 *   Supported:    Object, Array, String, Number, Boolean, null
 *   Not supported: Date, Map, Set, Function, Symbol, WeakMap, WeakSet,
 *                  circular references
 *
 * Implemented recursively (rather than via structuredClone) to
 * demonstrate recursion and traversal of nested data structures,
 * which is part of what this project sets out to evidence.
 *
 * @param {*} value - A JSON-serializable value
 * @returns {*} An independent deep copy of value
 */
function deepClone(value, consumeStep) {
    consumeStep();
    if (value === null || typeof value !== 'object') {
        // Primitives (string, number, boolean) and null are already
        // independent — no reference is shared.
        return value;
    }

    if (Array.isArray(value)) {
        return value.map(item => deepClone(item, consumeStep));
    }

    const result = {};
    for (const key of Object.keys(value)) {
        result[key] = deepClone(value[key], consumeStep);
    }
    return result;
}

// ============================================================
// Query class
// ============================================================

/**
 * A Query instance represents a deferred query over a collection.
 *
 * Each method returns a **new** Query instance with the operation
 * appended to the pipeline. The original instance is never modified.
 *
 * Operations are **not** executed until {@link execute} is called.
 */
class Query {
    /** @type {Object[]} */
    #collection;

    /** @type {Operation[]} */
    #pipeline;

    /**
     * @param {Object[]} collection
     * @param {Operation[]} pipeline
     */
    constructor(collection, pipeline = []) {
        this.#collection = collection;
        this.#pipeline = pipeline;
    }

    /**
     * Adds a filter predicate to the query pipeline.
     * Multiple calls to `where()` are combined with AND logic.
     *
     * @param {(item: Object) => boolean} predicate - Filter function
     * @returns {Query} A new Query instance with the filter added
     * @throws {TypeError} If predicate is not a function
     */
    where(predicate) {
        assertFunction(predicate, 'where');
        return new Query(this.#collection, [
            ...this.#pipeline,
            { type: 'where', predicate },
        ]);
    }

    /**
     * Adds a sort operation to the query pipeline.
     * Only the last `orderBy()` call in the chain takes effect.
     *
     * @param {string} key - Object key to sort by
     * @param {'asc'|'desc'} [direction='asc'] - Sort direction
     * @returns {Query} A new Query instance with the sort added
     * @throws {TypeError} If key is not a string or direction is invalid
     */
    orderBy(key, direction = 'asc') {
        assertString(key, 'orderBy', 'key');
        assertValidDirection(direction, 'orderBy');
        return new Query(this.#collection, [
            ...this.#pipeline,
            { type: 'orderBy', key, direction },
        ]);
    }

    /**
     * Adds a projection operation to the query pipeline.
     * Only the last `select()` call in the chain takes effect.
     *
     * @param {string[]} keys - Array of field names to include
     * @returns {Query} A new Query instance with the projection added
     * @throws {TypeError} If keys is not an array of strings
     */
    select(keys) {
        assertStringArray(keys, 'select');
        return new Query(this.#collection, [
            ...this.#pipeline,
            { type: 'select', keys },
        ]);
    }

    /**
     * Adds a limit operation to the query pipeline.
     * Only the last `limit()` call in the chain takes effect.
     *
     * @param {number} n - Maximum number of results
     * @returns {Query} A new Query instance with the limit added
     * @throws {TypeError} If n is not a positive integer
     * @throws {RangeError} If n <= 0
     */
    limit(n) {
        assertPositiveInteger(n, 'limit');
        return new Query(this.#collection, [
            ...this.#pipeline,
            { type: 'limit', n },
        ]);
    }

    /**
     * Executes all queued operations and returns the result.
     *
     * The execution order is always:
     * 1. Filters (where) — applied in the order they were added
     * 2. Sort (orderBy)
     * 3. Projection (select)
     * 4. Limit (limit)
     *
     * This is independent of the order in which methods were chained.
     *
     * @param {{consumeStep?: Function}} [options]
     * @returns {Object[]} A new array with the processed results
     */
    execute({ consumeStep = () => {} } = {}) {
        // Start with a deep copy of the original collection so the
        // result is fully independent of the source data (immutability
        // contract — see docs/design-decisions.md).
        let result = this.#collection.map(item => {
            consumeStep();
            return deepClone(item, consumeStep);
        });
        const groups = groupPipeline(this.#pipeline, consumeStep);

        // 1. Apply all filters (AND)
        result = applyFilters(result, groups.filters, consumeStep);

        // 2. Apply ordering
        result = applyOrderBy(result, groups.orderByOp, consumeStep);

        // 3. Apply projection
        result = applySelect(result, groups.selectOp, consumeStep);

        // 4. Apply limit
        result = applyLimit(result, groups.limitOp, consumeStep);

        return result;
    }
}

// ============================================================
// Public API
// ============================================================

/**
 * Creates a new Query instance for the given collection.
 *
 * This is the main entry point for the Query Engine.
 *
 * @param {Object[]} collection - Array of objects to query
 * @returns {Query} A new Query instance
 * @throws {TypeError} If collection is not an array
 *
 * @example
 * const adults = query(people)
 *     .where(p => p.age >= 18)
 *     .orderBy('name')
 *     .execute();
 */
export function query(collection) {
    assertArray(collection);
    return new Query(collection);
}
