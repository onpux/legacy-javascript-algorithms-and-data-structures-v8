import { query } from '../src/query-engine.js';

const forbiddenProperties = new Set(['__proto__', 'constructor', 'prototype']);

function tokenize(source) {
    if (typeof source !== 'string') {
        throw new TypeError('Query must be text.');
    }

    const tokens = [];
    let index = 0;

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
            tokens.push({ type: 'string', value });
            continue;
        }

        const numberMatch = source.slice(index).match(/^(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/);
        if (numberMatch) {
            tokens.push({ type: 'number', value: Number(numberMatch[0]) });
            index += numberMatch[0].length;
            continue;
        }

        const identifierMatch = source.slice(index).match(/^[A-Za-z_$][\w$]*/);
        if (identifierMatch) {
            tokens.push({ type: 'identifier', value: identifierMatch[0] });
            index += identifierMatch[0].length;
            continue;
        }

        const operator = ['===', '!==', '>=', '<=', '&&', '||', '=>']
            .find(candidate => source.startsWith(candidate, index));
        if (operator) {
            tokens.push({ type: 'operator', value: operator });
            index += operator.length;
            continue;
        }

        if ('!><-'.includes(char)) {
            tokens.push({ type: 'operator', value: char });
            index++;
            continue;
        }

        if ('().,[];'.includes(char)) {
            tokens.push({ type: 'punctuation', value: char });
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

export function parseQuerySource(source) {
    const tokens = tokenize(source);
    let position = 0;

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
            const expression = parseOr(alias);
            expect('punctuation', ')');
            return expression;
        }

        if (match('number')) {
            return { type: 'literal', value: tokens[position - 1].value };
        }
        if (match('string')) {
            return { type: 'literal', value: tokens[position - 1].value };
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
            }
            return { type: 'field', path };
        }
        throw new SyntaxError('Expected a field, literal, or parenthesized expression.');
    }

    function parseUnary(alias) {
        if (match('operator', '!')) {
            return { type: 'unary', operator: '!', value: parseUnary(alias) };
        }
        if (match('operator', '-')) {
            return { type: 'unary', operator: '-', value: parseUnary(alias) };
        }
        return parsePrimary(alias);
    }

    function parseComparison(alias) {
        let expression = parseUnary(alias);
        while (['>', '>=', '<', '<='].includes(current().value)) {
            const operator = current().value;
            position++;
            expression = {
                type: 'binary',
                operator,
                left: expression,
                right: parseUnary(alias),
            };
        }
        return expression;
    }

    function parseEquality(alias) {
        let expression = parseComparison(alias);
        while (['===', '!=='].includes(current().value)) {
            const operator = current().value;
            position++;
            expression = {
                type: 'binary',
                operator,
                left: expression,
                right: parseComparison(alias),
            };
        }
        return expression;
    }

    function parseAnd(alias) {
        let expression = parseEquality(alias);
        while (match('operator', '&&')) {
            expression = {
                type: 'binary',
                operator: '&&',
                left: expression,
                right: parseEquality(alias),
            };
        }
        return expression;
    }

    function parseOr(alias) {
        let expression = parseAnd(alias);
        while (match('operator', '||')) {
            expression = {
                type: 'binary',
                operator: '||',
                left: expression,
                right: parseAnd(alias),
            };
        }
        return expression;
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

function readField(item, path) {
    let value = item;
    for (const key of path) {
        if (value === null || typeof value !== 'object' || !Object.hasOwn(value, key)) {
            return undefined;
        }
        value = value[key];
    }
    return value;
}

function evaluate(expression, item) {
    if (expression.type === 'literal') return expression.value;
    if (expression.type === 'field') {
        return expression.path.length === 0 ? item : readField(item, expression.path);
    }
    if (expression.type === 'unary') {
        const value = evaluate(expression.value, item);
        if (expression.operator === '!') return !value;
        if (typeof value !== 'number') return Number.NaN;
        return -value;
    }

    const left = evaluate(expression.left, item);
    if (expression.operator === '&&') {
        return left && evaluate(expression.right, item);
    }
    if (expression.operator === '||') {
        return left || evaluate(expression.right, item);
    }

    const right = evaluate(expression.right, item);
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

export function executeQuerySource(source, data) {
    const operations = parseQuerySource(source);
    let result = query(data);

    for (const operation of operations) {
        switch (operation.type) {
            case 'where':
                result = result.where(item => Boolean(evaluate(operation.predicate, item)));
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

    return { result: result.execute(), operations };
}
