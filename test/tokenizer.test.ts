import assert from 'node:assert/strict';
import test from 'node:test';

import { tokenize, languageFamily, RawToken } from '../src/core/tokenizer';

function flat(lines: RawToken[][]): RawToken[] {
  return lines.flat();
}

function scopeOf(lines: RawToken[][], text: string): string[] | undefined {
  return flat(lines).find((token) => token.text === text)?.scope;
}

test('language families map VS Code ids', () => {
  assert.equal(languageFamily('typescript'), 'javascript');
  assert.equal(languageFamily('typescriptreact'), 'javascript');
  assert.equal(languageFamily('python'), 'python');
  assert.equal(languageFamily('shellscript'), 'shell');
  assert.equal(languageFamily('jsonc'), 'json');
  assert.equal(languageFamily('scss'), 'css');
  assert.equal(languageFamily('vue'), 'html');
  assert.equal(languageFamily('markdown'), 'markdown');
  assert.equal(languageFamily('plaintext'), 'plaintext');
  assert.equal(languageFamily('some-unknown-lang'), 'clike');
});

test('JavaScript: keywords, storage, strings, numbers, comments and calls', () => {
  const source = [
    '// greet someone',
    'const add = (a, b) => a + b;',
    'function greet(name) {',
    '  return `Hello, ${name}!`;',
    '}',
    'const total = sum(1, 2);',
  ].join('\n');
  const lines = tokenize(source, 'javascript');
  assert.equal(lines.length, 6);
  assert.deepEqual(scopeOf(lines, '// greet someone'), ['comment.line']);
  assert.deepEqual(scopeOf(lines, 'const'), ['storage.type']);
  assert.deepEqual(scopeOf(lines, 'return'), ['keyword.control']);
  assert.deepEqual(scopeOf(lines, 'greet'), ['meta.function', 'entity.name.function']);
  assert.deepEqual(scopeOf(lines, '`Hello, ${name}!`'), ['string.quoted.template']);
  assert.deepEqual(scopeOf(lines, '1'), ['constant.numeric']);
  assert.deepEqual(scopeOf(lines, 'sum'), ['meta.function-call', 'entity.name.function']);
});

test('JavaScript: block comments, decorators and regex literals', () => {
  const source = ['/* a', '   block comment */', '@sealed', 'const pattern = /ab+c/gi;'].join('\n');
  const lines = tokenize(source, 'typescript');
  assert.equal(lines.length, 4);
  assert.deepEqual(scopeOf(lines, '/* a'), ['comment.block']);
  assert.deepEqual(scopeOf(lines, '@sealed'), ['meta.decorator', 'entity.name.function.decorator']);
  assert.deepEqual(scopeOf(lines, '/ab+c/gi'), ['string.regexp']);
});

test('Python: def names, docstrings, comments and f-strings', () => {
  const source = [
    'def greet(name: str) -> str:',
    '    """Say hello."""',
    '    # build the message',
    '    return f"Hi {name}"',
  ].join('\n');
  const lines = tokenize(source, 'python');
  assert.deepEqual(scopeOf(lines, 'def'), ['storage.type']);
  assert.deepEqual(scopeOf(lines, 'greet'), ['meta.function', 'entity.name.function']);
  assert.deepEqual(scopeOf(lines, '"""Say hello."""'), ['string.quoted.docstring']);
  assert.deepEqual(scopeOf(lines, '# build the message'), ['comment.line']);
  assert.deepEqual(scopeOf(lines, 'f"Hi {name}"'), ['string.quoted.double']);
  assert.deepEqual(scopeOf(lines, 'True'), undefined);
});

test('Python: True/False/None are constants', () => {
  const lines = tokenize('flag = True\nnothing = None', 'python');
  assert.deepEqual(scopeOf(lines, 'True'), ['constant.language']);
  assert.deepEqual(scopeOf(lines, 'None'), ['constant.language']);
});

test('JSON: keys and values get different scopes', () => {
  const lines = tokenize('{"name": "SnapCode", "count": 3, "ok": true}', 'json');
  assert.deepEqual(scopeOf(lines, '"name"'), [
    'support.type.property-name.json',
    'meta.structure.dictionary.json',
  ]);
  assert.deepEqual(scopeOf(lines, '"SnapCode"'), [
    'string.quoted.double',
    'meta.structure.dictionary.json',
  ]);
  assert.deepEqual(scopeOf(lines, '3'), ['constant.numeric']);
  assert.deepEqual(scopeOf(lines, 'true'), ['constant.language']);
});

test('HTML: tags, attributes and text', () => {
  const lines = tokenize('<div class="box">Hi</div>', 'html');
  assert.deepEqual(scopeOf(lines, 'div'), ['meta.tag', 'entity.name.tag']);
  assert.deepEqual(scopeOf(lines, 'class'), ['meta.tag', 'entity.other.attribute-name']);
  assert.deepEqual(scopeOf(lines, '"box"'), ['string.quoted']);
  assert.deepEqual(scopeOf(lines, 'Hi'), []);
});

test('CSS: class selectors, properties and colours', () => {
  const lines = tokenize('.card {\n  color: #fff;\n}', 'css');
  assert.deepEqual(scopeOf(lines, '.card'), ['entity.other.attribute-name.class.css']);
  assert.deepEqual(scopeOf(lines, 'color'), ['support.type.property-name.css']);
  assert.deepEqual(scopeOf(lines, '#fff'), ['constant.other.color.rgb-value']);
});

test('Shell: comments, keywords and variables', () => {
  const lines = tokenize('#!/bin/sh\nif [ -f "$HOME/x" ]; then\n  echo ok\nfi', 'shellscript');
  assert.deepEqual(scopeOf(lines, '#!/bin/sh'), ['comment.line']);
  assert.deepEqual(scopeOf(lines, 'if'), ['keyword.control']);
  assert.deepEqual(scopeOf(lines, 'then'), ['keyword.control']);
});

test('tokenizing preserves the number of lines and trailing spaces are kept', () => {
  const source = 'a\n\n  b  \n';
  const lines = tokenize(source, 'typescript');
  assert.equal(lines.length, 4);
  assert.deepEqual(lines[1], []);
  const joined = lines.map((line) => line.map((token) => token.text).join('')).join('\n');
  assert.equal(joined, source);
});

test('unknown languages still tokenize strings and comments', () => {
  const lines = tokenize('// note\nvalue = "x"', 'weirdlang');
  assert.deepEqual(scopeOf(lines, '// note'), ['comment.line']);
  assert.deepEqual(scopeOf(lines, '"x"'), ['string.quoted.double']);
});

test('unicode identifiers are tokenized as words', () => {
  const lines = tokenize('const 이름 = 1;', 'javascript');
  assert.deepEqual(scopeOf(lines, '이름'), ['variable.other.readwrite']);
});
