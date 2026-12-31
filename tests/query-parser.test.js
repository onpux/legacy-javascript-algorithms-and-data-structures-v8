import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { executeQuerySource, parseQuerySource } from '../playground/query-parser.js';

const users = [
    { name: 'Ana', age: 25, country: 'MX', active: true, address: { city: 'Bogota' } },
    { name: 'Luis', age: 17, country: 'MX', active: true, address: { city: 'Lima' } },
    { name: 'Carlos', age: 30, country: 'CO', active: false, address: { city: 'Bogota' } },
];

describe('declarative playground query parser', () => {
    it('evaluates whitelisted filters, ordering, projection, and limit', () => {
        const { result } = executeQuerySource(
            `query(data)
                .where(user => user.age >= 18 && user.active === true)
                .orderBy('age', 'desc')
                .select(['name', 'age'])
                .limit(1)
                .execute();`,
            users
        );

        assert.deepEqual(result, [{ name: 'Ana', age: 25 }]);
    });

    it('supports nested own properties, strict comparisons, and logical grouping', () => {
        const { result } = executeQuerySource(
            `query(data)
                .where(row => (row.address.city === 'Bogota' || row.age < 18) && !row.active === false)
                .select(['name'])
                .execute()`,
            users
        );

        assert.deepEqual(result, [{ name: 'Ana' }, { name: 'Luis' }]);
    });

    it('parses an empty pipeline', () => {
        const operations = parseQuerySource('query(data).execute()');
        assert.deepEqual(operations, []);
    });

    it('rejects arbitrary JavaScript without executing it', () => {
        globalThis.__queryParserProbe = false;
        const payloads = [
            'query(data).where(row => globalThis.__queryParserProbe = true).execute()',
            'query(data).where(row => process.exit()).execute()',
            "query(data).where(row => row.constructor.constructor('return globalThis')()).execute()",
            'query(data).map(row => row).execute()',
            'query(data).where(row => row.age = 0).execute()',
            'query(data).where(row => row.age >= 18); globalThis.__queryParserProbe = true',
        ];

        for (const payload of payloads) {
            assert.throws(() => executeQuerySource(payload, users), SyntaxError);
        }
        assert.equal(globalThis.__queryParserProbe, false);
        delete globalThis.__queryParserProbe;
    });

    it('rejects prototype-sensitive property access', () => {
        assert.throws(
            () => parseQuerySource('query(data).where(row => row.__proto__).execute()'),
            /not allowed/
        );
        assert.throws(
            () => parseQuerySource('query(data).where(row => row.address.prototype).execute()'),
            /not allowed/
        );
        assert.throws(
            () => parseQuerySource("query(data).select(['constructor']).execute()"),
            /not allowed/
        );
    });

    it('rejects queries over the configured source length and token limits', () => {
        assert.throws(
            () => parseQuerySource('query(data).execute()', { maxQueryLength: 10 }),
            /maximum length of 10 characters/
        );
        assert.throws(
            () => parseQuerySource('query(data).execute()', { maxTokens: 4 }),
            /maximum of 4 tokens/
        );
    });

    it('rejects excessive nested expression depth', () => {
        assert.throws(
            () => parseQuerySource(
                'query(data).where(row => (((row.age > 1)))).execute()',
                { maxAstDepth: 2 }
            ),
            /maximum AST depth of 2/
        );
    });

    it('stops evaluation when the configured step budget is exhausted', () => {
        assert.throws(
            () => executeQuerySource(
                'query(data).where(row => row.age >= 18).execute()',
                [{ age: 25 }],
                { maxEvaluationSteps: 3 }
            ),
            /maximum of 3 evaluation steps/
        );
    });

    it('rejects unsupported operators, fields, and malformed limits', () => {
        const invalidQueries = [
            'query(data).where(row => row.age == 18).execute()',
            'query(data).where(row => other.age > 18).execute()',
            'query(data).limit(1.5).execute()',
            'query(data).execute().where(row => row.age > 18)',
            'query(data).where(row => row.age >= 18)',
        ];

        for (const source of invalidQueries) {
            assert.throws(() => parseQuerySource(source), SyntaxError);
        }
    });
});
