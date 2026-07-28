/**
 * @file Tests for Query Engine
 * Run: node tests/query-engine.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { query } from '../src/query-engine.js';

// ============================================================
// Fixtures
// ============================================================
const users = [
    { name: 'Ana', age: 25, country: 'MX', active: true },
    { name: 'Luis', age: 17, country: 'MX', active: true },
    { name: 'Carlos', age: 30, country: 'CO', active: false },
    { name: 'Sofia', age: 22, country: 'MX', active: true },
    { name: 'Pedro', age: 15, country: 'CO', active: true },
];

// ============================================================
// R01 — Entry point
// ============================================================
describe('R01 — query() entry point', () => {
    it('should return an object with query methods', () => {
        const q = query(users);
        assert.equal(typeof q.where, 'function');
        assert.equal(typeof q.orderBy, 'function');
        assert.equal(typeof q.select, 'function');
        assert.equal(typeof q.limit, 'function');
        assert.equal(typeof q.execute, 'function');
    });

    it('should throw TypeError if collection is not an array', () => {
        assert.throws(() => query('not array'), TypeError);
        assert.throws(() => query(null), TypeError);
        assert.throws(() => query(undefined), TypeError);
        assert.throws(() => query(42), TypeError);
        assert.throws(() => query({}), TypeError);
    });
});

// ============================================================
// R02 — where()
// ============================================================
describe('R02 — where()', () => {
    it('should filter elements by predicate', () => {
        const result = query(users).where(u => u.age >= 18).execute();
        assert.equal(result.length, 3);
        assert.equal(result[0].name, 'Ana');
        assert.equal(result[1].name, 'Carlos');
        assert.equal(result[2].name, 'Sofia');
    });

    it('should throw TypeError if predicate is not a function', () => {
        assert.throws(() => query(users).where('string'), TypeError);
        assert.throws(() => query(users).where(42), TypeError);
        assert.throws(() => query(users).where(null), TypeError);
    });
});

// ============================================================
// R03 — Multiple where() (AND)
// ============================================================
describe('R03 — Multiple where() (AND)', () => {
    it('should combine multiple predicates with AND', () => {
        const result = query(users)
            .where(u => u.age >= 18)
            .where(u => u.country === 'MX')
            .execute();
        assert.equal(result.length, 2);
        assert.equal(result[0].name, 'Ana');
        assert.equal(result[1].name, 'Sofia');
    });

    it('should return empty array if no element passes all filters', () => {
        const result = query(users)
            .where(u => u.age > 100)
            .where(u => u.country === 'MX')
            .execute();
        assert.equal(result.length, 0);
    });
});

// ============================================================
// R04 — orderBy()
// ============================================================
describe('R04 — orderBy()', () => {
    it('should sort ascending by default', () => {
        const result = query(users).orderBy('age').execute();
        assert.equal(result[0].name, 'Pedro');   // 15
        assert.equal(result[1].name, 'Luis');    // 17
        assert.equal(result[2].name, 'Sofia');   // 22
        assert.equal(result[3].name, 'Ana');     // 25
        assert.equal(result[4].name, 'Carlos');  // 30
    });

    it('should sort descending when specified', () => {
        const result = query(users).orderBy('age', 'desc').execute();
        assert.equal(result[0].name, 'Carlos');  // 30
        assert.equal(result[1].name, 'Ana');     // 25
        assert.equal(result[2].name, 'Sofia');   // 22
        assert.equal(result[3].name, 'Luis');    // 17
        assert.equal(result[4].name, 'Pedro');   // 15
    });

    it('should throw TypeError if key is not a string', () => {
        assert.throws(() => query(users).orderBy(123), TypeError);
        assert.throws(() => query(users).orderBy(null), TypeError);
    });

    it('should throw TypeError if direction is invalid', () => {
        assert.throws(() => query(users).orderBy('age', 'invalid'), TypeError);
        assert.throws(() => query(users).orderBy('age', 1), TypeError);
    });

    it('should sort null values to the end', () => {
        const data = [
            { name: 'A', value: 10 },
            { name: 'B', value: null },
            { name: 'C', value: 5 },
        ];
        const result = query(data).orderBy('value', 'asc').execute();
        assert.equal(result[0].name, 'C');
        assert.equal(result[1].name, 'A');
        assert.equal(result[2].name, 'B');
    });
});

// ============================================================
// R05 — select()
// ============================================================
describe('R05 — select()', () => {
    it('should project only the specified fields', () => {
        const result = query(users).select(['name', 'age']).execute();
        assert.equal(result.length, 5);
        assert.equal(Object.keys(result[0]).length, 2);
        assert.equal(result[0].name, 'Ana');
        assert.equal(result[0].age, 25);
        assert.equal(result[0].country, undefined);
    });

    it('should throw TypeError if keys is not an array', () => {
        assert.throws(() => query(users).select('name'), TypeError);
        assert.throws(() => query(users).select(null), TypeError);
    });

    it('should throw TypeError if any key is not a string', () => {
        assert.throws(() => query(users).select(['name', 42]), TypeError);
    });

    it('should omit keys that do not exist', () => {
        const result = query(users).select(['name', 'nonexistent']).execute();
        assert.equal(result[0].name, 'Ana');
        assert.equal('nonexistent' in result[0], false);
    });
});

// ============================================================
// R06 — limit()
// ============================================================
describe('R06 — limit()', () => {
    it('should limit the number of results', () => {
        const result = query(users).limit(2).execute();
        assert.equal(result.length, 2);
    });

    it('should return all elements if fewer than limit', () => {
        const result = query(users).limit(100).execute();
        assert.equal(result.length, 5);
    });

    it('should throw TypeError if n is not a number', () => {
        assert.throws(() => query(users).limit('5'), TypeError);
        assert.throws(() => query(users).limit(null), TypeError);
    });

    it('should throw TypeError if n is not an integer', () => {
        assert.throws(() => query(users).limit(3.5), TypeError);
    });

    it('should throw RangeError if n is zero or negative', () => {
        assert.throws(() => query(users).limit(0), RangeError);
        assert.throws(() => query(users).limit(-1), RangeError);
    });
});

// ============================================================
// R07 — execute()
// ============================================================
describe('R07 — execute()', () => {
    it('should return a processed result with operations', () => {
        const result = query(users)
            .where(u => u.active)
            .execute();
        assert.equal(result.length, 4);
    });

    it('should return a copy of the array without operations', () => {
        const result = query(users).execute();
        assert.equal(result.length, 5);
        assert.notEqual(result, users); // different reference
    });
});

// ============================================================
// R08 — Lazy execution
// ============================================================
describe('R08 — Lazy execution', () => {
    it('should not execute until execute() is called', () => {
        let called = false;
        const q = query(users).where(() => {
            called = true;
            return true;
        });
        assert.equal(called, false, 'Predicate should not be called before execute()');
        q.execute();
        assert.equal(called, true, 'Predicate should be called during execute()');
    });
});

// ============================================================
// R09 — Immutability
// ============================================================
describe('R09 — Immutability', () => {
    it('where() should not modify the original query', () => {
        const q1 = query(users).where(u => u.age >= 18);
        const q2 = q1.where(u => u.country === 'MX');

        const r1 = q1.execute();
        const r2 = q2.execute();

        assert.equal(r1.length, 3, 'q1 should have 3 results (age >= 18)');
        assert.equal(r2.length, 2, 'q2 should have 2 results (age >= 18 AND MX)');
    });

    it('orderBy() should not modify the original query', () => {
        const q1 = query(users).orderBy('age');
        const q2 = q1.orderBy('name');

        const r1 = q1.execute();
        const r2 = q2.execute();

        // q1 sorted by age
        assert.equal(r1[0].name, 'Pedro');
        // q2 sorted by name
        assert.equal(r2[0].name, 'Ana');
    });

    it('select() should not modify the original query', () => {
        const q1 = query(users);
        const q2 = q1.select(['name']);

        const r1 = q1.execute();
        const r2 = q2.execute();

        assert.equal(Object.keys(r2[0]).length, 1, 'select should project');
        assert.equal(Object.keys(r1[0]).length, 4, 'original should keep all fields');
    });

    it('limit() should not modify the original query', () => {
        const q1 = query(users);
        const q2 = q1.limit(2);

        assert.equal(q2.execute().length, 2);
        assert.equal(q1.execute().length, 5);
    });
});

// ============================================================
// R10 — Result immutability
// ============================================================
describe('R10 — Result immutability', () => {
    it('modifying result should not affect original data', () => {
        const result = query(users).execute();
        result[0].name = 'MODIFIED';
        assert.equal(users[0].name, 'Ana');
    });

    it('execute() should return a new array', () => {
        const result = query(users).execute();
        assert.notEqual(result, users);
    });
});

// ============================================================
// R11 — Empty collection
// ============================================================
describe('R11 — Empty collection', () => {
    it('should return empty array for empty input', () => {
        const result = query([]).where(u => u.age > 0).execute();
        assert.deepEqual(result, []);
    });
});

// ============================================================
// R12 — No operations
// ============================================================
describe('R12 — No operations', () => {
    it('should return a shallow copy', () => {
        const result = query(users).execute();
        assert.equal(result.length, 5);
        assert.equal(result[0].name, 'Ana');
        assert.notEqual(result, users);
    });
});

// ============================================================
// R13 — Full chaining
// ============================================================
describe('R13 — Full chaining', () => {
    it('should support complete chain: where → orderBy → select → limit', () => {
        const result = query(users)
            .where(u => u.active)
            .orderBy('age', 'asc')
            .select(['name', 'country'])
            .limit(2)
            .execute();

        assert.equal(result.length, 2);
        assert.equal(Object.keys(result[0]).length, 2);
        assert.equal(result[0].name, 'Pedro');
        assert.equal(result[0].country, 'CO');
        assert.equal(result[1].name, 'Luis');
    });

    it('should work with methods in any chain order', () => {
        // select before where — should still execute where first
        const result = query(users)
            .select(['name'])
            .where(u => u.age >= 18)
            .execute();

        // The where filter should still work even though select was chained first
        assert.equal(result.length, 3);
        // Each result should only have 'name'
        assert.equal(Object.keys(result[0]).length, 1);
        assert.equal(result[0].name, 'Ana');
    });
});

// ============================================================
// R14 — Error handling
// ============================================================
describe('R14 — Error handling', () => {
    it('all errors should be TypeError or RangeError', () => {
        const errors = [
            () => query('not array'),
            () => query(users).where('not function'),
            () => query(users).orderBy(123),
            () => query(users).orderBy('age', 'invalid'),
            () => query(users).select('not array'),
            () => query(users).select(['valid', 42]),
            () => query(users).limit('not number'),
            () => query(users).limit(3.5),
            () => query(users).limit(0),
            () => query(users).limit(-1),
        ];

        for (const fn of errors) {
            try {
                fn();
                assert.fail('Should have thrown');
            } catch (e) {
                const ok = e instanceof TypeError || e instanceof RangeError;
                assert.ok(ok, `Expected TypeError or RangeError, got ${e.constructor.name}: ${e.message}`);
            }
        }
    });
});

// ============================================================
// R15 — Deep clone contract (nested JSON)
// ============================================================
describe('R15 — Deep clone contract (nested JSON)', () => {
    const nestedUsers = [
        {
            name: 'Ana',
            address: { city: 'Bogotá', country: 'CO' },
            skills: ['JavaScript', 'Node.js'],
        },
    ];

    it('mutating a nested object in the result must not affect the source', () => {
        const result = query(nestedUsers).execute();
        result[0].address.city = 'MODIFIED';
        assert.equal(nestedUsers[0].address.city, 'Bogotá');
    });

    it('mutating a nested array in the result must not affect the source', () => {
        const result = query(nestedUsers).execute();
        result[0].skills.push('MODIFIED');
        assert.equal(nestedUsers[0].skills.length, 2);
    });

    it('nested objects in the result must not be the same reference', () => {
        const result = query(nestedUsers).execute();
        assert.notStrictEqual(result[0].address, nestedUsers[0].address);
        assert.notStrictEqual(result[0].skills, nestedUsers[0].skills);
    });
});

// ============================================================
// Pipeline execution order
// ============================================================
describe('Pipeline execution order', () => {
    it('should execute in order: where → orderBy → select → limit', () => {
        const result = query(users)
            .limit(2)         // would limit to 2 first...
            .where(u => u.active)  // then filter...
            .orderBy('age', 'asc')
            .select(['name'])
            .execute();

        // If limit ran first, we'd get 2 unfiltered results with all fields
        // If it runs last, we get 2 filtered, ordered, projected results.
        // Active users sorted by age asc: Pedro(15), Luis(17), Sofia(22), Ana(25)
        assert.equal(result.length, 2);
        assert.equal(result[0].name, 'Pedro');
        assert.equal(result[1].name, 'Luis');
        assert.equal(Object.keys(result[0]).length, 1);
    });
});
