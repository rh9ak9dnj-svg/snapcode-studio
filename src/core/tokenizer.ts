/**
 * A small, dependency-free syntax tokenizer.
 *
 * Full TextMate grammars are far too heavy to ship for a screenshot tool, so
 * SnapCode uses a hand-written scanner that produces TextMate-like scope stacks
 * for the constructs that actually show up in shared snippets (keywords,
 * strings, comments, numbers, calls, types, tags, attributes, selectors…).
 * The theme resolver then maps those scopes to the colours of the user's real
 * VS Code theme, which is what makes the output match the editor.
 */

export interface RawToken {
  text: string;
  scope: string[];
}

interface CLikeConfig {
  lineComments: string[];
  blockComment?: [string, string];
  quotes: string[];
  keywords: Set<string>;
  storageKeywords: Set<string>;
  wordOperators: Set<string>;
  constants: Set<string>;
  builtinTypes: Set<string>;
  decorators?: boolean;
  preprocessor?: boolean;
  regexLiterals?: boolean;
  pythonTriple?: boolean;
  keywordCaseInsensitive?: boolean;
}

const set = (values: string[]) => new Set(values);

const C_KEYWORDS = set([
  'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default', 'break', 'continue',
  'return', 'goto', 'try', 'catch', 'finally', 'throw', 'throws', 'new', 'delete',
  'public', 'private', 'protected', 'internal', 'static', 'final', 'abstract', 'virtual',
  'override', 'extends', 'implements', 'interface', 'class', 'enum', 'struct', 'namespace',
  'using', 'import', 'export', 'package', 'module', 'template', 'typename', 'operator',
  'this', 'super', 'self', 'async', 'await', 'yield', 'synchronized', 'volatile', 'transient',
  'native', 'sealed', 'permits', 'record', 'fun', 'val', 'var', 'when', 'object', 'companion',
  'data', 'suspend', 'inline', 'lateinit', 'by', 'where', 'init', 'reified', 'typealias',
  'func', 'guard', 'defer', 'inout', 'repeat', 'protocol', 'extension', 'mutating', 'lazy',
  'weak', 'unowned', 'convenience', 'required', 'dispatch', 'didSet', 'willSet', 'throws',
  'rethrows', 'typealias', 'indirect', 'actor', 'nonisolated', 'some', 'any',
  'go', 'defer', 'chan', 'select', 'range', 'map', 'fallthrough', 'panic', 'recover',
  'fn', 'pub', 'crate', 'impl', 'trait', 'dyn', 'loop', 'match', 'move', 'mut', 'ref',
  'unsafe', 'extern', 'macro_rules', 'let', 'const', 'static', 'where', 'become', 'box',
]);

const C_STORAGE = set([
  'const', 'let', 'var', 'function', 'def', 'class', 'struct', 'enum', 'interface', 'type',
  'typedef', 'fn', 'func', 'trait', 'impl', 'namespace', 'module', 'package', 'record',
  'protocol', 'extension', 'union', 'declare', 'abstract', 'export', 'import', 'from',
]);

const C_WORD_OPERATORS = set([
  'and', 'or', 'not', 'in', 'of', 'is', 'as', 'instanceof', 'typeof', 'void', 'sizeof',
  'alignof', 'keyof', 'infer', 'satisfies', 'with', 'instanceof',
]);

const C_CONSTANTS = set([
  'true', 'false', 'null', 'undefined', 'nil', 'None', 'True', 'False', 'NaN', 'Infinity',
  'nullptr', 'NULL', 'this', 'super',
]);

const C_BUILTIN_TYPES = set([
  'int', 'long', 'short', 'byte', 'char', 'float', 'double', 'boolean', 'bool', 'string',
  'String', 'number', 'any', 'unknown', 'never', 'Object', 'Array', 'Promise', 'void',
  'u8', 'u16', 'u32', 'u64', 'i8', 'i16', 'i32', 'i64', 'f32', 'f64', 'usize', 'isize',
  'str', 'Self', 'uint', 'ulong', 'decimal', 'dynamic', 'List', 'Dictionary', 'Set',
]);

const JS_CONFIG: CLikeConfig = {
  lineComments: ['//'],
  blockComment: ['/*', '*/'],
  quotes: ['"', "'", '`'],
  keywords: C_KEYWORDS,
  storageKeywords: C_STORAGE,
  wordOperators: C_WORD_OPERATORS,
  constants: C_CONSTANTS,
  builtinTypes: C_BUILTIN_TYPES,
  decorators: true,
  regexLiterals: true,
};

const PY_KEYWORDS = set([
  'if', 'elif', 'else', 'for', 'while', 'break', 'continue', 'return', 'pass', 'raise',
  'try', 'except', 'finally', 'with', 'as', 'import', 'from', 'global', 'nonlocal',
  'assert', 'del', 'yield', 'lambda', 'async', 'await', 'match', 'case', 'in', 'is', 'not',
  'and', 'or', 'print', 'self',
]);

const PY_STORAGE = set(['def', 'class', 'import', 'from', 'global', 'nonlocal', 'lambda']);

const PY_CONSTANTS = set(['True', 'False', 'None', 'NotImplemented', 'Ellipsis', 'self', 'cls']);

const PY_CONFIG: CLikeConfig = {
  lineComments: ['#'],
  quotes: ['"', "'"],
  keywords: PY_KEYWORDS,
  storageKeywords: PY_STORAGE,
  wordOperators: set(['and', 'or', 'not', 'in', 'is', 'as', 'await', 'async']),
  constants: PY_CONSTANTS,
  builtinTypes: set(['int', 'float', 'str', 'bool', 'list', 'dict', 'set', 'tuple', 'bytes', 'object', 'Any']),
  pythonTriple: true,
  decorators: true,
};

const RUBY_KEYWORDS = set([
  'if', 'elsif', 'else', 'unless', 'while', 'until', 'for', 'in', 'do', 'end', 'begin',
  'rescue', 'ensure', 'return', 'yield', 'break', 'next', 'redo', 'retry', 'raise', 'then',
  'case', 'when', 'and', 'or', 'not', 'def', 'class', 'module', 'require', 'require_relative',
  'attr_accessor', 'attr_reader', 'attr_writer', 'include', 'extend', 'self', 'nil', 'true',
  'false', 'lambda', 'proc', 'puts', 'super',
]);

const RUBY_CONFIG: CLikeConfig = {
  lineComments: ['#'],
  quotes: ['"', "'"],
  keywords: RUBY_KEYWORDS,
  storageKeywords: set(['def', 'class', 'module', 'require', 'include', 'extend']),
  wordOperators: set(['and', 'or', 'not', 'in']),
  constants: set(['nil', 'true', 'false', 'self']),
  builtinTypes: set(['String', 'Integer', 'Float', 'Array', 'Hash', 'Symbol', 'Object']),
};

const LUA_KEYWORDS = set([
  'and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function', 'goto', 'if',
  'in', 'local', 'nil', 'not', 'or', 'repeat', 'return', 'then', 'true', 'until', 'while',
]);

const LUA_CONFIG: CLikeConfig = {
  lineComments: ['--'],
  blockComment: ['--[[', ']]'],
  quotes: ['"', "'"],
  keywords: LUA_KEYWORDS,
  storageKeywords: set(['local', 'function']),
  wordOperators: set(['and', 'or', 'not', 'in']),
  constants: set(['true', 'false', 'nil']),
  builtinTypes: set([]),
};

const SHELL_KEYWORDS = set([
  'if', 'then', 'else', 'elif', 'fi', 'for', 'while', 'until', 'do', 'done', 'case', 'esac',
  'function', 'in', 'select', 'time', 'export', 'local', 'readonly', 'declare', 'return',
  'exit', 'break', 'continue', 'source', 'alias', 'unset', 'shift', 'trap', 'set', 'test',
]);

const SHELL_CONFIG: CLikeConfig = {
  lineComments: ['#'],
  quotes: ['"', "'"],
  keywords: SHELL_KEYWORDS,
  storageKeywords: set(['function', 'export', 'local', 'readonly', 'declare', 'source']),
  wordOperators: set([]),
  constants: set(['true', 'false']),
  builtinTypes: set([]),
};

const SQL_KEYWORDS = set([
  'select', 'from', 'where', 'insert', 'into', 'values', 'update', 'set', 'delete', 'create',
  'table', 'alter', 'drop', 'index', 'view', 'join', 'inner', 'left', 'right', 'full', 'outer',
  'on', 'group', 'by', 'order', 'having', 'limit', 'offset', 'distinct', 'as', 'and', 'or',
  'not', 'null', 'is', 'in', 'between', 'like', 'exists', 'union', 'all', 'case', 'when',
  'then', 'else', 'end', 'primary', 'key', 'foreign', 'references', 'default', 'unique',
  'constraint', 'with', 'recursive', 'asc', 'desc', 'count', 'sum', 'avg', 'min', 'max',
  'begin', 'commit', 'rollback', 'transaction',
]);

const SQL_CONFIG: CLikeConfig = {
  lineComments: ['--'],
  blockComment: ['/*', '*/'],
  quotes: ['"', "'"],
  keywords: SQL_KEYWORDS,
  storageKeywords: set(['create', 'alter', 'drop', 'insert', 'update', 'delete', 'select']),
  wordOperators: set(['and', 'or', 'not', 'is', 'in', 'between', 'like', 'exists', 'as', 'on']),
  constants: set(['true', 'false', 'null']),
  builtinTypes: set(['int', 'integer', 'text', 'varchar', 'boolean', 'timestamp', 'date', 'numeric', 'uuid', 'json', 'jsonb']),
  keywordCaseInsensitive: true,
};

const JSON_SCOPE_STRING = ['string.quoted.double', 'meta.structure.dictionary.json'];
const JSON_SCOPE_KEY = ['support.type.property-name.json', 'meta.structure.dictionary.json'];

export type LanguageFamily =
  | 'clike'
  | 'javascript'
  | 'python'
  | 'ruby'
  | 'lua'
  | 'shell'
  | 'sql'
  | 'json'
  | 'yaml'
  | 'css'
  | 'html'
  | 'markdown'
  | 'plaintext';

export function languageFamily(languageId: string): LanguageFamily {
  const id = (languageId || '').toLowerCase();
  switch (id) {
    case 'javascript':
    case 'javascriptreact':
    case 'typescript':
    case 'typescriptreact':
      return 'javascript';
    case 'python':
      return 'python';
    case 'ruby':
      return 'ruby';
    case 'lua':
      return 'lua';
    case 'shellscript':
    case 'shell':
    case 'bash':
    case 'sh':
    case 'zsh':
    case 'fish':
    case 'ps1':
    case 'powershell':
      return 'shell';
    case 'sql':
    case 'mysql':
    case 'pgsql':
    case 'plsql':
    case 'sqlite':
      return 'sql';
    case 'json':
    case 'jsonc':
    case 'json5':
    case 'hjson':
      return 'json';
    case 'yaml':
    case 'yml':
    case 'dockercompose':
      return 'yaml';
    case 'css':
    case 'scss':
    case 'less':
    case 'sass':
    case 'stylus':
      return 'css';
    case 'html':
    case 'xml':
    case 'svg':
    case 'vue':
    case 'svelte':
    case 'astro':
    case 'razor':
    case 'xsl':
    case 'blade':
      return 'html';
    case 'markdown':
    case 'mdx':
    case 'md':
      return 'markdown';
    case 'plaintext':
    case 'text':
    case 'log':
      return 'plaintext';
    default:
      return 'clike';
  }
}

function configFor(family: LanguageFamily): CLikeConfig {
  switch (family) {
    case 'javascript':
      return JS_CONFIG;
    case 'python':
      return PY_CONFIG;
    case 'ruby':
      return RUBY_CONFIG;
    case 'lua':
      return LUA_CONFIG;
    case 'shell':
      return SHELL_CONFIG;
    case 'sql':
      return SQL_CONFIG;
    default:
      return JS_CONFIG;
  }
}

const ID_START = /[\p{L}_$]/u;
const ID_PART = /[\p{L}\p{N}_$]/u;

/** Scan C-like source into per-line token arrays. */
function tokenizeCLike(source: string, cfg: CLikeConfig): RawToken[][] {
  const lines: RawToken[][] = [[]];
  let line = 0;
  let prevSignificant: RawToken | null = null;
  let pendingDecl: 'function' | 'type' | null = null;

  const emit = (text: string, scope: string[]): void => {
    if (!text) {
      return;
    }
    const parts = text.split('\n');
  parts.forEach((part, index) => {
      if (index > 0) {
        lines.push([]);
        line += 1;
      }
      if (part.length > 0) {
        lines[line].push({ text: part, scope });
      }
    });
  };

  const pushSignificant = (token: RawToken) => {
    if (token.text.trim().length > 0) {
      prevSignificant = token;
    }
  };

  const lastChar = (): string => {
    const current = lines[line];
    for (let i = current.length - 1; i >= 0; i -= 1) {
      const text = current[i].text;
      if (text.trim().length > 0) {
        return text.trimEnd().slice(-1);
      }
    }
    return '';
  };

  const canStartRegex = (): boolean => {
    if (!prevSignificant) {
      return true;
    }
    const text = prevSignificant.text;
    if (cfg.wordOperators.has(text) || cfg.keywords.has(text.toLowerCase())) {
      return /^(return|typeof|instanceof|in|of|new|delete|void|case|do|else|yield|await)$/.test(text);
    }
    return /[=(,:;[!&|?{}]$/.test(lastChar());
  };

  let i = 0;
  while (i < source.length) {
    const ch = source[i];

    // Newlines and whitespace.
    if (ch === '\n') {
      lines.push([]);
      line += 1;
      i += 1;
      continue;
    }
    if (ch === ' ' || ch === '\t' || ch === '\r') {
      let j = i;
      while (j < source.length && (source[j] === ' ' || source[j] === '\t' || source[j] === '\r')) {
        j += 1;
      }
      emit(source.slice(i, j), []);
      i = j;
      continue;
    }

    // Line comments.
    const lineComment = cfg.lineComments.find((prefix) => source.startsWith(prefix, i));
    if (lineComment && !(cfg.regexLiterals && lineComment === '//' && source[i - 1] === ':')) {
      let end = source.indexOf('\n', i);
      if (end === -1) {
        end = source.length;
      }
      const text = source.slice(i, end);
      emit(text, ['comment.line']);
      i = end;
      continue;
    }

    // Block comments.
    if (cfg.blockComment && source.startsWith(cfg.blockComment[0], i)) {
      const close = source.indexOf(cfg.blockComment[1], i + cfg.blockComment[0].length);
      const end = close === -1 ? source.length : close + cfg.blockComment[1].length;
      emit(source.slice(i, end), ['comment.block']);
      i = end;
      continue;
    }

    // Python triple-quoted strings.
    if (cfg.pythonTriple) {
      const triple = /^(?:[rbfuRBFU]{0,2})("""|''')/.exec(source.slice(i));
      if (triple) {
        const marker = triple[1];
        const start = i + triple[0].length - marker.length;
        const close = source.indexOf(marker, start + marker.length);
        const end = close === -1 ? source.length : close + marker.length;
        emit(source.slice(i, end), ['string.quoted.docstring']);
        i = end;
        continue;
      }
    }

    // Strings (with optional prefix letters such as f"", r'' or b"").
    const stringMatch = /^(?:[rbfuRBFU]{0,2})("|'|`)/.exec(source.slice(i));
    if (stringMatch && cfg.quotes.includes(stringMatch[1])) {
      const quote = stringMatch[1];
      const prefixLength = stringMatch[0].length - 1;
      const start = i + prefixLength;
      let j = start + 1;
      while (j < source.length) {
        const c = source[j];
        if (c === '\\') {
          j += 2;
          continue;
        }
        if (c === quote) {
          j += 1;
          break;
        }
        if (c === '\n' && quote !== '`') {
          break;
        }
        j += 1;
      }
      const scope =
        quote === '`'
          ? ['string.quoted.template']
          : quote === '"'
            ? ['string.quoted.double']
            : ['string.quoted.single'];
      const text = source.slice(i, Math.min(j, source.length));
      emit(text, scope);
      pushSignificant({ text, scope });
      i += text.length;
      continue;
    }

    // Numbers.
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(source[i + 1] ?? ''))) {
      const match = /^(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d+)?)[a-zA-Z_]*/.exec(
        source.slice(i),
      );
      if (match) {
        emit(match[0], ['constant.numeric']);
        pushSignificant({ text: match[0], scope: ['constant.numeric'] });
        i += match[0].length;
        continue;
      }
    }

    // Decorators, attributes, preprocessor.
    if (ch === '@' && cfg.decorators) {
      let j = i + 1;
      while (j < source.length && ID_PART.test(source[j])) {
        j += 1;
      }
      const text = source.slice(i, j);
      emit(text, ['meta.decorator', 'entity.name.function.decorator']);
      pushSignificant({ text, scope: ['meta.decorator'] });
      i = j;
      continue;
    }
    if (ch === '#' && cfg.preprocessor) {
      let end = source.indexOf('\n', i);
      if (end === -1) {
        end = source.length;
      }
      emit(source.slice(i, end), ['meta.preprocessor', 'keyword.control.directive']);
      i = end;
      continue;
    }

    // Identifiers and keywords.
    if (ID_START.test(ch)) {
      let j = i;
      while (j < source.length && ID_PART.test(source[j])) {
        j += 1;
      }
      const word = source.slice(i, j);
      const lookup = cfg.keywordCaseInsensitive ? word.toLowerCase() : word;
      const rest = source.slice(j);
      const nextSignificant = rest.replace(/^[ \t]+/, '');
      const isCall = nextSignificant.startsWith('(');
      const precededByDot = /\.$/.test(lastChar());

      let scope: string[];
      if (pendingDecl) {
        scope =
          pendingDecl === 'function'
            ? ['meta.function', 'entity.name.function']
            : ['meta.class', 'entity.name.type.class'];
        pendingDecl = null;
      } else if (cfg.constants.has(word)) {
        scope = ['constant.language'];
      } else if (cfg.storageKeywords.has(lookup)) {
        scope = ['storage.type'];
        const lower = lookup;
        if (/^(function|def|fn|func|class|struct|interface|enum|trait|protocol|type|typedef)$/.test(lower)) {
          pendingDecl = /^(class|struct|interface|enum|trait|protocol|type|typedef)$/.test(lower)
            ? 'type'
            : 'function';
        }
        if (lower === 'class' || lower === 'interface' || lower === 'struct' || lower === 'enum') {
          pendingDecl = 'type';
        }
      } else if (cfg.keywords.has(lookup)) {
        scope = ['keyword.control'];
        if (/^(new|delete|typeof|instanceof|in|of|is|as|and|or|not|sizeof|keyof|await)$/.test(lookup)) {
          scope = ['keyword.operator.word'];
        }
      } else if (cfg.builtinTypes.has(word)) {
        scope = ['support.type'];
      } else if (isCall) {
        scope = ['meta.function-call', 'entity.name.function'];
      } else if (precededByDot) {
        scope = ['variable.other.property'];
      } else if (/^[A-Z]/.test(word)) {
        scope = ['entity.name.type'];
      } else {
        scope = ['variable.other.readwrite'];
      }

      emit(word, scope);
      pushSignificant({ text: word, scope });
      i = j;
      continue;
    }

    // Regex literals (JavaScript).
    if (ch === '/' && cfg.regexLiterals && canStartRegex()) {
      let j = i + 1;
      let inClass = false;
      while (j < source.length) {
        const c = source[j];
        if (c === '\\') {
          j += 2;
          continue;
        }
        if (c === '[') {
          inClass = true;
        } else if (c === ']') {
          inClass = false;
        } else if (c === '/' && !inClass) {
          j += 1;
          break;
        } else if (c === '\n') {
          break;
        }
        j += 1;
      }
      while (j < source.length && /[a-z]/i.test(source[j])) {
        j += 1;
      }
      const text = source.slice(i, j);
      emit(text, ['string.regexp']);
      pushSignificant({ text, scope: ['string.regexp'] });
      i = j;
      continue;
    }

    // Operators.
    if (/[+\-*/%=&|^!<>~?:]/.test(ch)) {
      let j = i;
      while (j < source.length && /[+\-*/%=&|^!<>~?:.]/.test(source[j])) {
        // Do not swallow a comment start.
        if (source.startsWith('//', j) || source.startsWith('/*', j)) {
          break;
        }
        j += 1;
      }
      if (j === i) {
        j = i + 1;
      }
      const text = source.slice(i, j);
      emit(text, ['keyword.operator']);
      pushSignificant({ text, scope: ['keyword.operator'] });
      i = j;
      continue;
    }

    if (/[(){}[\],;]/.test(ch)) {
      const scope = /[{}[\]]/.test(ch) ? ['punctuation.section'] : ['punctuation.separator'];
      emit(ch, scope);
      pushSignificant({ text: ch, scope });
      i += 1;
      continue;
    }

    // Anything else is punctuation.
    emit(ch, ['punctuation']);
    pushSignificant({ text: ch, scope: ['punctuation'] });
    i += 1;
  }

  return lines;
}

function tokenizeJson(source: string): RawToken[][] {
  const lines: RawToken[][] = [[]];
  let line = 0;
  const emit = (text: string, scope: string[]) => {
    if (!text) {
      return;
    }
    text.split('\n').forEach((part, index) => {
      if (index > 0) {
        lines.push([]);
        line += 1;
      }
      if (part.length > 0) {
        lines[line].push({ text: part, scope });
      }
    });
  };

  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    if (ch === '\n') {
      lines.push([]);
      line += 1;
      i += 1;
      continue;
    }
    if (ch === ' ' || ch === '\t' || ch === '\r') {
      let j = i;
      while (j < source.length && /[ \t\r]/.test(source[j])) {
        j += 1;
      }
      emit(source.slice(i, j), []);
      i = j;
      continue;
    }
    if (source.startsWith('//', i)) {
      let end = source.indexOf('\n', i);
      if (end === -1) end = source.length;
      emit(source.slice(i, end), ['comment.line']);
      i = end;
      continue;
    }
    if (source.startsWith('/*', i)) {
      const close = source.indexOf('*/', i + 2);
      const end = close === -1 ? source.length : close + 2;
      emit(source.slice(i, end), ['comment.block']);
      i = end;
      continue;
    }
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < source.length) {
        if (source[j] === '\\') {
          j += 2;
          continue;
        }
        if (source[j] === ch) {
          j += 1;
          break;
        }
        j += 1;
      }
      const text = source.slice(i, j);
      const after = source.slice(j).replace(/^[ \t]+/, '');
      emit(text, after.startsWith(':') ? JSON_SCOPE_KEY : JSON_SCOPE_STRING);
      i = j;
      continue;
    }
    if (/[0-9-]/.test(ch)) {
      const match = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(source.slice(i));
      if (match) {
        emit(match[0], ['constant.numeric']);
        i += match[0].length;
        continue;
      }
    }
    if (/[a-zA-Z_]/.test(ch)) {
      const match = /^[a-zA-Z_][\w]*/.exec(source.slice(i))!;
      const scope = /^(true|false)$/.test(match[0]) ? ['constant.language'] : ['constant.language.json'];
      emit(match[0], scope);
      i += match[0].length;
      continue;
    }
    emit(ch, /[{[\]]/.test(ch) ? ['punctuation.section'] : ['punctuation.separator']);
    i += 1;
  }
  return lines;
}

function tokenizeMarkup(source: string): RawToken[][] {
  const lines: RawToken[][] = [[]];
  let line = 0;
  const emit = (text: string, scope: string[]) => {
    if (!text) return;
    text.split('\n').forEach((part, index) => {
      if (index > 0) {
        lines.push([]);
        line += 1;
      }
      if (part.length > 0) {
        lines[line].push({ text: part, scope: scope.slice() });
      }
    });
  };

  let i = 0;
  while (i < source.length) {
    if (source.startsWith('<!--', i)) {
      const close = source.indexOf('-->', i + 4);
      const end = close === -1 ? source.length : close + 3;
      emit(source.slice(i, end), ['comment.block.html']);
      i = end;
      continue;
    }
    if (source[i] === '<' && /[a-zA-Z/!?]/.test(source[i + 1] ?? '')) {
      const closing = source[i + 1] === '/';
      emit(closing ? '</' : '<', ['punctuation.definition.tag']);
      let j = i + (closing ? 2 : 1);
      if (source[j] === '!') {
        let end = source.indexOf('>', j);
        if (end === -1) end = source.length;
        emit(source.slice(i, end + 1), ['meta.tag.sgml', 'punctuation.definition.tag']);
        i = end + 1;
        continue;
      }
      let nameEnd = j;
      while (nameEnd < source.length && /[\w:.-]/.test(source[nameEnd])) {
        nameEnd += 1;
      }
      const tagName = source.slice(j, nameEnd);
      if (tagName) {
        emit(tagName, ['meta.tag', 'entity.name.tag']);
      }
      j = nameEnd;
      // Attributes until '>' or '/>'.
      while (j < source.length && source[j] !== '>') {
        if (source[j] === '\n') {
          lines.push([]);
          line += 1;
          j += 1;
          continue;
        }
        if (/\s/.test(source[j])) {
          let k = j;
          while (k < source.length && /\s/.test(source[k])) k += 1;
          emit(source.slice(j, k), []);
          j = k;
          continue;
        }
        if (/[\w:.@-]/.test(source[j])) {
          let k = j;
          while (k < source.length && /[\w:.@-]/.test(source[k])) k += 1;
          emit(source.slice(j, k), ['meta.tag', 'entity.other.attribute-name']);
          j = k;
          continue;
        }
        if (source[j] === '=') {
          emit('=', ['punctuation.separator.key-value']);
          j += 1;
          continue;
        }
        if (source[j] === '"' || source[j] === "'") {
          const quote = source[j];
          let k = j + 1;
          while (k < source.length && source[k] !== quote) {
            k += 1;
          }
          k = Math.min(k + 1, source.length);
          emit(source.slice(j, k), ['string.quoted']);
          j = k;
          continue;
        }
        emit(source[j], ['punctuation']);
        j += 1;
      }
      if (source[j] === '>') {
        emit('>', ['punctuation.definition.tag']);
        j += 1;
      }
      i = j;
      continue;
    }
    // Plain text until the next tag.
    let next = source.indexOf('<', i + 1);
    if (next === -1) {
      next = source.length;
    }
    emit(source.slice(i, next), []);
    i = next;
  }
  return lines;
}

function tokenizeCss(source: string): RawToken[][] {
  const lines: RawToken[][] = [[]];
  let line = 0;
  let inBlock = false;
  const emit = (text: string, scope: string[]) => {
    if (!text) return;
    text.split('\n').forEach((part, index) => {
      if (index > 0) {
        lines.push([]);
        line += 1;
      }
      if (part.length > 0) {
        lines[line].push({ text: part, scope });
      }
    });
  };

  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    if (ch === '\n') {
      lines.push([]);
      line += 1;
      i += 1;
      continue;
    }
    if (/\s/.test(ch)) {
      let j = i;
      while (j < source.length && /\s/.test(source[j]) && source[j] !== '\n') j += 1;
      emit(source.slice(i, j), []);
      i = j;
      continue;
    }
    if (source.startsWith('/*', i)) {
      const close = source.indexOf('*/', i + 2);
      const end = close === -1 ? source.length : close + 2;
      emit(source.slice(i, end), ['comment.block']);
      i = end;
      continue;
    }
    if (ch === '@') {
      const match = /^@[\w-]+/.exec(source.slice(i))!;
      emit(match[0], ['keyword.control.at-rule']);
      i += match[0].length;
      continue;
    }
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < source.length && source[j] !== ch) {
        if (source[j] === '\\') j += 1;
        j += 1;
      }
      j = Math.min(j + 1, source.length);
      emit(source.slice(i, j), ['string.quoted']);
      i = j;
      continue;
    }
    if (ch === '{') {
      inBlock = true;
      emit(ch, ['punctuation.section.block']);
      i += 1;
      continue;
    }
    if (ch === '}') {
      inBlock = false;
      emit(ch, ['punctuation.section.block']);
      i += 1;
      continue;
    }
    if (ch === ':' && inBlock) {
      emit(ch, ['punctuation.separator.key-value']);
      i += 1;
      continue;
    }
    if (ch === '#' && !inBlock) {
      const match = /^#[\w-]+/.exec(source.slice(i))!;
      emit(match[0], ['entity.other.attribute-name.id.css']);
      i += match[0].length;
      continue;
    }
    if (ch === '.' && !inBlock) {
      const match = /^\.[\w-]+/.exec(source.slice(i))!;
      emit(match[0], ['entity.other.attribute-name.class.css']);
      i += match[0].length;
      continue;
    }
    if (ch === '#' && inBlock) {
      const match = /^#[0-9a-fA-F]{3,8}\b/.exec(source.slice(i))!;
      emit(match[0], ['constant.other.color.rgb-value']);
      i += match[0].length;
      continue;
    }
    if (inBlock && /[a-zA-Z-]/.test(ch)) {
      const match = /^[a-zA-Z-]+/.exec(source.slice(i))!;
      const after = source.slice(i + match[0].length).replace(/^\s+/, '');
      emit(match[0], after.startsWith(':') ? ['support.type.property-name.css'] : ['variable.other']);
      i += match[0].length;
      continue;
    }
    if (/[a-zA-Z-]/.test(ch)) {
      const match = /^[a-zA-Z-]+/.exec(source.slice(i))!;
      emit(match[0], ['entity.name.tag.css']);
      i += match[0].length;
      continue;
    }
    if (/[0-9]/.test(ch)) {
      const match = /^\d+(?:\.\d+)?(?:px|em|rem|%|vh|vw|s|ms|deg|fr)?/.exec(source.slice(i))!;
      emit(match[0], ['constant.numeric']);
      i += match[0].length;
      continue;
    }
    emit(ch, ['punctuation']);
    i += 1;
  }
  return lines;
}

function tokenizeMarkdown(source: string): RawToken[][] {
  const lines: string[] = source.split('\n');
  return lines.map((text) => {
    if (/^\s*```/.test(text)) {
      return [{ text, scope: ['markup.raw.block', 'punctuation.definition.markdown'] }];
    }
    if (/^\s*#{1,6}\s/.test(text)) {
      return [{ text, scope: ['markup.heading'] }];
    }
    const tokens: RawToken[] = [];
    const pattern =
      /(`[^`]*`)|(\*\*[^*]+\*\*)|(__[^_]+__)|(\*[^*]+\*)|(_[^_]+_)|(\[[^\]]*\]\([^)]*\))|(^\s*[-*+]\s)|(^\s*>\s?)|(\|)/g;
    let last = 0;
    for (const match of text.matchAll(pattern)) {
      const index = match.index ?? 0;
      if (index > last) {
        tokens.push({ text: text.slice(last, index), scope: [] });
      }
      const value = match[0];
      let scope: string[] = [];
      if (value.startsWith('`')) scope = ['markup.inline.raw'];
      else if (value.startsWith('**') || value.startsWith('__')) scope = ['markup.bold'];
      else if (value.startsWith('*') || value.startsWith('_')) scope = ['markup.italic'];
      else if (value.startsWith('[')) scope = ['markup.underline.link'];
      else if (value.startsWith('>')) scope = ['punctuation.definition.quote'];
      else if (value.startsWith('|')) scope = ['punctuation.separator.table'];
      else scope = ['punctuation.definition.list'];
      tokens.push({ text: value, scope });
      last = index + value.length;
    }
    if (last < text.length) {
      tokens.push({ text: text.slice(last), scope: [] });
    }
    return tokens;
  });
}

function tokenizeYaml(source: string): RawToken[][] {
  const lines = source.split('\n');
  return lines.map((text) => {
    if (/^\s*#/.test(text)) {
      return [{ text, scope: ['comment.line.number-sign'] }];
    }
    const keyMatch = /^(\s*)(-\s+)?([\w.-]+)(:)(.*)$/.exec(text);
    if (keyMatch) {
      const tokens: RawToken[] = [];
      if (keyMatch[1]) tokens.push({ text: keyMatch[1], scope: [] });
      if (keyMatch[2]) tokens.push({ text: keyMatch[2], scope: ['punctuation.definition.block.sequence.item'] });
      tokens.push({ text: keyMatch[3], scope: ['entity.name.tag.yaml'] });
      tokens.push({ text: keyMatch[4], scope: ['punctuation.separator.key-value'] });
      if (keyMatch[5]) tokens.push({ text: keyMatch[5], scope: ['string.unquoted'] });
      return tokens;
    }
    const tokens: RawToken[] = [];
    const pattern = /("[^"]*"|'[^']*')|(#.*$)|(\b\d+(?:\.\d+)?\b)|(\b(?:true|false|null|yes|no|on|off)\b)/g;
    let last = 0;
    for (const match of text.matchAll(pattern)) {
      const index = match.index ?? 0;
      if (index > last) tokens.push({ text: text.slice(last, index), scope: [] });
      const value = match[0];
      let scope: string[] = [];
      if (value.startsWith('"') || value.startsWith("'")) scope = ['string.quoted'];
      else if (value.startsWith('#')) scope = ['comment.line.number-sign'];
      else if (/^\d/.test(value)) scope = ['constant.numeric'];
      else scope = ['constant.language'];
      tokens.push({ text: value, scope });
      last = index + value.length;
    }
    if (last < text.length) tokens.push({ text: text.slice(last), scope: [] });
    return tokens;
  });
}

function tokenizePlaintext(source: string): RawToken[][] {
  return source.split('\n').map((text) => (text ? [{ text, scope: [] }] : []));
}

export function tokenize(source: string, languageId: string): RawToken[][] {
  const family = languageFamily(languageId);
  switch (family) {
    case 'json':
      return tokenizeJson(source);
    case 'css':
      return tokenizeCss(source);
    case 'html':
      return tokenizeMarkup(source);
    case 'markdown':
      return tokenizeMarkdown(source);
    case 'yaml':
      return tokenizeYaml(source);
    case 'plaintext':
      return tokenizePlaintext(source);
    default:
      return tokenizeCLike(source, configFor(family));
  }
}
