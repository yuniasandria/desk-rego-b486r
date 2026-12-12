// L026-array-compr: array comprehensions `[t | body]` (DESIGN.md "Leaves").
//
// The collections leaf reads the head term and hands this leaf the parser standing just past the `|`; the body is
// an ordinary body up to the closing `]`, and it must hold at least one literal. An empty body is a parse error,
// which also lets the collections leaf tell a comprehension from a list whose first element is a set difference:
// in `[a | b, c]` the body read fails at the comma and the `|` is read as the operator after all.
//
// Evaluation follows OPA: the body runs under the environment the comprehension stands in, so a variable bound
// around it is captured, and the head term is read once for every environment the body yields, in the order the
// body yields them. Every value of the head term is kept, duplicates included, and a head term that is undefined
// under one environment contributes nothing for that environment. The comprehension itself is always defined: a
// body that never holds gives the empty array. Nothing the body binds escapes: the value is yielded under the
// outer environment, unchanged.
//
// A name the body itself declares, by `:=` or by `some`, is a local of the comprehension and shadows a variable
// of the same name bound around it, so those names are taken out of the environment the body starts from. A name
// the body only binds by unification is not declared there: it is the outer variable, captured, and compared
// against when the outer variable already holds a value.

import { Env } from '../core/env.js';
import { evalBody, evaluate } from '../core/eval.js';
import { defineNode, defineSyntax } from '../core/registry.js';
import { arrayOf } from '../core/value.js';

// The variables a `:=` target pattern declares: itself, or an array's items and an object's values.
function patternVars(term, out) {
  if (term.kind === 'Var') out.add(term.name);
  else if (term.kind === 'ArrayTerm') term.items.forEach((item) => patternVars(item, out));
  else if (term.kind === 'ObjectTerm') term.entries.forEach(([, value]) => patternVars(value, out));
}

// Whether a literal is a `:=` declaration, by its infix spelling or by the builtin it resolved to.
function isAssign(literal) {
  const term = literal.kind === 'Expr' ? literal.term : null;
  if (!term || term.kind !== 'Call' || term.args.length !== 2) return false;
  return term.infix === ':=' || term.target?.name === 'assign';
}

// The names the literals of `body` declare at this level, by `:=` or by `some`. A nested comprehension, an
// `every` body or any other nested body declares its own names inside itself, not here.
function declaredNames(body) {
  const out = new Set();
  for (const literal of body) {
    if (literal.kind === 'Some') literal.vars.forEach((v) => out.add(v.name));
    else if (isAssign(literal)) patternVars(literal.term.args[0], out);
  }
  return out;
}

// `env` with every binding of a name in `names` removed, the remaining bindings in their original order.
function withoutNames(env, names) {
  if (names.size === 0) return env;
  const kept = [];
  for (let frame = env.frame; frame !== null; frame = frame.next) {
    if (!names.has(frame.name)) kept.push(frame);
  }
  if (kept.length === 0) return new Env(env.ctx);
  let frame = null;
  for (let i = kept.length - 1; i >= 0; i--) {
    frame = { name: kept[i].name, value: kept[i].value, next: frame };
  }
  return new Env(env.ctx, frame);
}

// `[t | body]`: `first` is the head term, already read, `open` the `[` token, and the parser stands just past
// the `|`. The body runs to the closing `]`, which is consumed.
function parseArrayCompr(p, first, open) {
  const body = p.parseBody(']');
  if (body.length === 0) p.fail('unexpected ] token');
  return { kind: 'ArrayCompr', text: p.text(open), term: first, body };
}

function* evalArrayCompr(node, env) {
  const inner = withoutNames(env, declaredNames(node.body));
  const values = [];
  for (const e of evalBody(node.body, inner)) {
    for (const [value] of evaluate(node.term, e)) values.push(value);
  }
  yield [arrayOf(values), env];
}

defineSyntax('comprehension', 'array', parseArrayCompr);
defineNode('ArrayCompr', evalArrayCompr);
