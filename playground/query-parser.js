import { query } from '../src/query-engine.js';

const forbiddenProperties = new Set(['__proto__', 'constructor', 'prototype']);

export const QUERY_RESOURCE_LIMITS = Object.freeze({
    maxQueryLength: 4096,
    maxTokens: 512,
    maxAstDepth: 32,
    maxEvaluationSteps: 10000,
});

function resolveLimits(overrides = {}) {
    if (overrides === null || typeof overrides !== 'object' || Array.isArray(overrides)) {
        throw new TypeError('Query limits must be an object.');
    }

    for (const key of Object.keys(overrides)) {
        if (!Object.hasOwn(QUERY_RESOURCE_LIMITS, key)) {
            throw new TypeError(`Unknown query limit "${key}".`);
        }
    }

    return Object.fromEntries(
        Object.entries(QUERY_RESOURCE_LIMITS).map(([key, maximum]) => {
            const value = overrides[key] ?? maximum;
            if (!Number.isSafeInteger(value) || value < 1 || value > maximum) {
                throw new RangeError(`${key} must be an integer between 1 and ${maximum}.`);
            }
            return [key, value];
        })
    );
}

function tokenize(source, limits) {
    if (typeof source !== 'string') {
        throw new TypeError('Query must be text.');
    }
    if (source.length > limits.maxQueryLength) {
        throw new RangeError(`Query exceeds the maximum length of ${limits.maxQueryLength} characters.`);
    }

    const tokens = [];
    let index = 0;
    const pushToken = token => {
        if (tokens.length >= limits.maxTokens) {
            throw new RangeError(`Query exceeds the maximum of ${limits.maxTokens} tokens.`);
        }
        tokens.push(token);
    };

    while (index < source.length) {
        const char = source[index];
        if (/\s/.test(char)) {
            index++;
            continue;
        }

        if (char === '"' || char === "'") {
            const quote = char;
            let value = '';
            index++;
            let closed = false;

            while (index < source.length) {
                const current = source[index++];
                if (current === quote) {
                    closed = true;
                    break;
                }
                if (current === '\\') {
                    const escaped = source[index++];
                    const escapes = {
                        '"': '"',
                        "'": "'",
                        '\\': '\\',
                        n: '\n',
                        r: '\r',
                        t: '\t',
                    };
                    if (!Object.hasOwn(escapes, escaped)) {
                        throw new SyntaxError('Unsupported string escape.');
                    }
                    value += escapes[escaped];
                } else {
                    value += current;
                }
            }

            if (!closed) {
                throw new SyntaxError('Unterminated string literal.');
            }
            pushToken({ type: 'string', value });
            continue;
        }

        const numberMatch = source.slice(index).match(/^(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/);
        if (numberMatch) {
            pushToken({ type: 'number', value: Number(numberMatch[0]) });
            index += numberMatch[0].length;
            continue;
        }

        const identifierMatch = source.slice(index).match(/^[A-Za-z_$][\w$]*/);
        if (identifierMatch) {
            pushToken({ type: 'identifier', value: identifierMatch[0] });
            index += identifierMatch[0].length;
            continue;
        }

        const operator = ['===', '!==', '>=', '<=', '&&', '||', '=>']
            .find(candidate => source.startsWith(candidate, index));
        if (operator) {
            pushToken({ type: 'operator', value: operator });
            index += operator.length;
            continue;
        }

        if ('!><-'.includes(char)) {
            pushToken({ type: 'operator', value: char });
            index++;
            continue;
        }

        if ('().,[];'.includes(char)) {
            pushToken({ type: 'punctuation', value: char });
            index++;
            continue;
        }

        throw new SyntaxError(`Unsupported character "${char}".`);
    }

    tokens.push({ type: 'eof', value: '' });
    return tokens;
}

function assertSafeProperty(name) {
    if (forbiddenProperties.has(name)) {
        throw new SyntaxError(`Property "${name}" is not allowed.`);
    }
    return name;
}

export function parseQuerySource(source, options = {}) {
    const limits = resolveLimits(options);
    const tokens = tokenize(source, limits);
    let position = 0;
    let parserDepth = 0;
    const expressionDepths = new WeakMap();

    function parseNested(parse) {
        if (parserDepth >= limits.maxAstDepth) {
            throw new RangeError(`Query exceeds the maximum AST depth of ${limits.maxAstDepth}.`);
        }
        parserDepth++;
        try {
            return parse();
        } finally {
            parserDepth--;
        }
    }

    function expression(node, children = []) {
        const depth = 1 + children.reduce(
            (maximum, child) => Math.max(maximum, expressionDepths.get(child) ?? 0),
            0
        );
        if (depth > limits.maxAstDepth) {
            throw new RangeError(`Query exceeds the maximum AST depth of ${limits.maxAstDepth}.`);
        }
        expressionDepths.set(node, depth);
        return node;
    }

    function current() {
        return tokens[position];
    }

    function match(type, value) {
        if (current().type !== type || (value !== undefined && current().value !== value)) {
            return false;
        }
        position++;
        return true;
    }

    function expect(type, value, description = value) {
        if (!match(type, value)) {
            throw new SyntaxError(`Expected ${description}.`);
        }
        return tokens[position - 1];
    }

    function expectIdentifier(description = 'an identifier') {
        return expect('identifier', undefined, description).value;
    }

    function parsePrimary(alias) {
        if (match('punctuation', '(')) {
            return parseNested(() => {
                const nestedExpression = parseOr(alias);
                expect('punctuation', ')');
                return nestedExpression;
            });
        }

        if (match('number')) {
            return expression({ type: 'literal', value: tokens[position - 1].value });
        }
        if (match('string')) {
            return expression({ type: 'literal', value: tokens[position - 1].value });
        }
        if (current().type === 'identifier') {
            const name = current().value;
            position++;
            if (name === 'true' || name === 'false' || name === 'null') {
                return {
                    type: 'literal',
                    value: name === 'null' ? null : name === 'true',
                };
            }
            if (name !== alias) {
                throw new SyntaxError(`Only the row variable "${alias}" can be used.`);
            }

            const path = [];
            while (match('punctuation', '.')) {
                path.push(assertSafeProperty(expectIdentifier('a field name')));
                if (path.length > limits.maxAstDepth) {
                    throw new RangeError(`Query exceeds the maximum AST depth of ${limits.maxAstDepth}.`);
                }
            }
            return expression({ type: 'field', path });
        }
        throw new SyntaxError('Expected a field, literal, or parenthesized expression.');
    }

    function parseUnary(alias) {
        if (match('operator', '!')) {
            const value = parseNested(() => parseUnary(alias));
            return expression({ type: 'unary', operator: '!', value }, [value]);
        }
        if (match('operator', '-')) {
            const value = parseNested(() => parseUnary(alias));
            return expression({ type: 'unary', operator: '-', value }, [value]);
        }
        return parsePrimary(alias);
    }

    function parseComparison(alias) {
        let expression = parseUnary(alias);
        while (['>', '>=', '<', '<='].includes(current().value)) {
            const operator = current().value;
            position++;
            expression = createExpression({
                type: 'binary',
                operator,
                left: expression,
                right: parseUnary(alias),
            });
        }
        return expression;
    }

    function parseEquality(alias) {
        let expression = parseComparison(alias);
        while (['===', '!=='].includes(current().value)) {
            const operator = current().value;
            position++;
            expression = createExpression({
                type: 'binary',
                operator,
                left: expression,
                right: parseComparison(alias),
            });
        }
        return expression;
    }

    function parseAnd(alias) {
        let expression = parseEquality(alias);
        while (match('operator', '&&')) {
            expression = createExpression({
                type: 'binary',
                operator: '&&',
                left: expression,
                right: parseEquality(alias),
            });
        }
        return expression;
    }

    function parseOr(alias) {
        let expression = parseAnd(alias);
        while (match('operator', '||')) {
            expression = createExpression({
                type: 'binary',
                operator: '||',
                left: expression,
                right: parseAnd(alias),
            });
        }
        return expression;
    }

    function createExpression(node) {
        return expression(node, [node.left, node.right].filter(Boolean));
    }

    function parseFieldList() {
        expect('punctuation', '[');
        const fields = [];
        if (!match('punctuation', ']')) {
            do {
                const field = expect('string', undefined, 'a quoted field name').value;
                fields.push(assertSafeProperty(field));
            } while (match('punctuation', ','));
            expect('punctuation', ']');
        }
        return fields;
    }

    expect('identifier', 'query');
    expect('punctuation', '(');
    expect('identifier', 'data', '"data"');
    expect('punctuation', ')');

    const operations = [];
    let executed = false;

    while (match('punctuation', '.')) {
        const method = expectIdentifier('an allowed query method');
        expect('punctuation', '(');

        if (method === 'where') {
            const alias = expectIdentifier('a row variable');
            expect('operator', '=>');
            operations.push({ type: 'where', alias, predicate: parseOr(alias) });
            expect('punctuation', ')');
        } else if (method === 'orderBy') {
            const key = assertSafeProperty(expect('string', undefined, 'a quoted sort field').value);
            let direction = 'asc';
            if (match('punctuation', ',')) {
                direction = expect('string', undefined, 'a quoted sort direction').value;
            }
            if (!['asc', 'desc'].includes(direction)) {
                throw new SyntaxError('Sort direction must be "asc" or "desc".');
            }
            operations.push({ type: 'orderBy', key, direction });
            expect('punctuation', ')');
        } else if (method === 'select') {
            operations.push({ type: 'select', keys: parseFieldList() });
            expect('punctuation', ')');
        } else if (method === 'limit') {
            const value = expect('number', undefined, 'a positive integer').value;
            if (!Number.isInteger(value) || value <= 0) {
                throw new SyntaxError('Limit must be a positive integer.');
            }
            operations.push({ type: 'limit', value });
            expect('punctuation', ')');
        } else if (method === 'execute') {
            expect('punctuation', ')');
            executed = true;
            break;
        } else {
            throw new SyntaxError(`Method "${method}" is not allowed.`);
        }
    }

    if (!executed) {
        throw new SyntaxError('Query must end with .execute().');
    }
    match('punctuation', ';');
    expect('eof', undefined, 'the end of the query');
    return operations;
}

function readField(item, path, consumeStep) {
    let value = item;
    for (const key of path) {
        consumeStep();
        if (value === null || typeof value !== 'object' || !Object.hasOwn(value, key)) {
            return undefined;
        }
        value = value[key];
    }
    return value;
}

function evaluate(expression, item, consumeStep) {
    consumeStep();
    if (expression.type === 'literal') return expression.value;
    if (expression.type === 'field') {
        return expression.path.length === 0 ? item : readField(item, expression.path, consumeStep);
    }
    if (expression.type === 'unary') {
        const value = evaluate(expression.value, item, consumeStep);
        if (expression.operator === '!') return !value;
        if (typeof value !== 'number') return Number.NaN;
        return -value;
    }

    const left = evaluate(expression.left, item, consumeStep);
    if (expression.operator === '&&') {
        return left && evaluate(expression.right, item, consumeStep);
    }
    if (expression.operator === '||') {
        return left || evaluate(expression.right, item, consumeStep);
    }

    const right = evaluate(expression.right, item, consumeStep);
    switch (expression.operator) {
        case '===': return left === right;
        case '!==': return left !== right;
        case '>':
        case '>=':
        case '<':
        case '<=':
            if (
                typeof left !== typeof right
                || !['number', 'string'].includes(typeof left)
                || (typeof left === 'number' && (!Number.isFinite(left) || !Number.isFinite(right)))
            ) {
                return false;
            }
            if (expression.operator === '>') return left > right;
            if (expression.operator === '>=') return left >= right;
            if (expression.operator === '<') return left < right;
            return left <= right;
        default:
            throw new Error('Unexpected operator in parsed query.');
    }
}

function createStepCounter(maximum) {
    let steps = 0;
    return () => {
        if (steps >= maximum) {
            throw new RangeError(`Query exceeds the maximum of ${maximum} evaluation steps.`);
        }
        steps++;
    };
}

export function executeQuerySource(source, data, options = {}) {
    const limits = resolveLimits(options);
    const operations = parseQuerySource(source, limits);
    const consumeStep = createStepCounter(limits.maxEvaluationSteps);
    let result = query(data);

    for (const operation of operations) {
        switch (operation.type) {
            case 'where':
                result = result.where(item => Boolean(
                    evaluate(operation.predicate, item, consumeStep)
                ));
                break;
            case 'orderBy':
                result = result.orderBy(operation.key, operation.direction);
                break;
            case 'select':
                result = result.select(operation.keys);
                break;
            case 'limit':
                result = result.limit(operation.value);
                break;
        }
    }

    return { result: result.execute({ consumeStep }), operations };
}
