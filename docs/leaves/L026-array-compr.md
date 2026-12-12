# L026-array-compr

Array comprehensions `[t | body]`, weight 2, parents L014-collections and L012-assign (both landed).

The collections leaf reads the head term and hands this leaf the parser standing just past the `|`; the body is an
ordinary body up to the closing `]`, and it must hold at least one literal. An empty body is a parse error, which
also lets the collections leaf tell a comprehension from a list whose first element is a set difference: in
`[a | b, c]` the body read fails at the comma and the `|` is read as the operator after all.

Evaluation follows OPA v1.23.0: the body runs under the environment the comprehension stands in, so a variable
bound around it is captured, and the head term is read once for every environment the body yields, in the order
the body yields them. Every value of the head term is kept, duplicates included; a head term that is undefined
under one environment contributes nothing for that environment. The comprehension itself is always defined: a
body that never holds gives the empty array. Nothing the body binds escapes: the value is yielded under the outer
environment, unchanged.

A name the body itself declares, by `:=` or by `some`, is a local of the comprehension and shadows a variable of
the same name bound around it, so those names are taken out of the environment the body starts from. A name the
body only binds by unification is not declared there: it is the outer variable, captured, and compared against
when the outer variable already holds a value.

Files: `src/lang/array-compr.js`, `test/L026-array-compr.js`, this note. No dependencies, no I/O; imports are
relative and inside `src/` (`core/env.js`, `core/eval.js`, `core/registry.js`, `core/value.js`).
