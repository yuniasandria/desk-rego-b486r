// L026-array-compr: array comprehensions `[t | body]`. Expected outcomes are OPA v1.23.0's: the body runs under
// the environment around the comprehension, the head term is read once for every environment the body yields, in
// that order, duplicates kept, and nothing the body binds escapes.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rego } from '../src/index.js';

const input = '{"a":[1,2,2],"o":{"x":1,"y":2},"f":false}';
const run = (query, extra = {}) => rego({ query, input, ...extra });
const value = (query, extra = {}) => JSON.parse(run(query, extra))[0].expressions.at(-1).value;

test('the head term once for every body environment, in order, duplicates kept', () => {
  assert.deepEqual(value('[x | x := input.a[_]]'), [1, 2, 2]);
  assert.deepEqual(value('[x | x = input.a[_]]'), [1, 2, 2]);
  assert.deepEqual(value('[i | input.a[i]]'), [0, 1, 2]);
  assert.deepEqual(value('[k | input.o[k]]'), ['x', 'y']);
  assert.deepEqual(value('[x | x := 1; x == 1]'), [1]);
  assert.deepEqual(value('[x | x := 1; x == 2]'), []);
});

test('a body that never holds gives the empty array, and the comprehension is defined', () => {
  assert.equal(run('[x | x := input.zzz]'), '[{"expressions":[{"text":"[x | x := input.zzz]","value":[]}]}]');
  assert.deepEqual(value('y := [x | x := input.zzz]; y'), []);
});

test('a variable bound around the comprehension is captured', () => {
  assert.deepEqual(value('y := 10; [x | x := y]'), [10]);
  assert.deepEqual(value('y := 2; [x | x := input.a[_]; x == y]'), [2, 2]);
  const rows = JSON.parse(run('y := 10; [x | x := y]'));
  assert.deepEqual(rows[0].bindings, { y: 10 });
});

test('a name the body declares shadows the outer variable and does not escape', () => {
  assert.deepEqual(value('x := 1; [x | x := 2]'), [2]);
  const rows = JSON.parse(run('x := 1; z := [x | x := 2]; x'));
  assert.deepEqual(rows[0].bindings, { x: 1, z: [2] });
  assert.deepEqual(value('x := 1; [[a, b] | [a, b] := [x, 2]]'), [[1, 2]]);
});

test('an undefined head term contributes nothing for that environment', () => {
  assert.deepEqual(value('[input.o[k] | k := "x"]'), [1]);
  assert.deepEqual(value('[input.o[k] | k := "zz"]'), []);
  assert.deepEqual(value('[input.a[i] | i := 1]'), [2]);
});

test('comprehensions nest, and a comprehension is a term like any other', () => {
  assert.deepEqual(value('[[y | y := x] | x := input.a[_]]'), [[1], [2], [2]]);
  assert.deepEqual(value('[[x | x := 1], [x | x := 2]]'), [[1], [2]]);
  assert.deepEqual(value('[x | x := [y | y := input.a[_]]]'), [[1, 2, 2]]);
  assert.deepEqual(value('count := [x | x := input.a[_]]; count'), [1, 2, 2]);
});

test('in a rule body and a rule head', () => {
  const modules = ['package t\np := [x | x = input.a[_]]\nq contains [x | x := 1]\nr := y if { y := [x | x := input.o[_]] }'];
  assert.deepEqual(value('data.t.p', { modules }), [1, 2, 2]);
  assert.deepEqual(value('data.t.q', { modules }), [[1]]);
  assert.deepEqual(value('data.t.r', { modules }), [1, 2]);
});

test('a list whose first element is a set difference is still a list', () => {
  assert.deepEqual(value('[{1, 2} | {2}, 3]'), [[1], 3]);
});

test('an empty body is a parse error', () => {
  assert.throws(() => run('[x | ]'), (err) => err.code === 'rego_parse_error');
  assert.throws(() => run('[x |]'), (err) => err.code === 'rego_parse_error');
});
