# Fastest Nested JSON Flattener to Dotted CSV

[![make.fun competition](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce.svg)](https://make.fun/c/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![rank](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/mytlyy0745/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce-20261215/rank.svg)](https://make.fun/c/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![reward](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/mytlyy0745/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce-20261215/reward.svg)](https://make.fun/c/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)

Flattens a JSON array of nested objects into one dotted-column CSV table,
as fast as possible in Node.js 22 (standard library only). `main.ts`
(plain JavaScript) reads the single `/input/<id>.in` file and writes
`/output/<id>.out`: nested plain objects expand with `.`-joined column
names, arrays stay compact JSON text, null/missing fields are empty,
columns are sorted in JavaScript's default string order, fields are
quoted exactly when they hold a comma, quote, LF or CR, and every line
ends with LF.

## Algorithm

One `JSON.parse`, then two light recursive walks — no per-row maps, no
intermediate row objects:

1. **Collect.** Walk every row, building dotted column names and interning
   them in a null-prototype object (safe for `__proto__`/`constructor`
   keys; a dotted key shares its column with the same nested path; empty
   objects name no column).
2. **Sort once.** `names.sort()` (default UTF-16 order, as specified),
   then rewrite the intern map in place to final column positions.
3. **Emit.** Walk each row again, writing converted cells (strings and
   arrays CSV-escaped via one regex test, numbers/booleans via `String`,
   null empty) into a single reused `fields` array; `join(',')` per row,
   reset only the touched slots, append each line to a rope string, and
   write the whole output with one `writeFileSync`.

Variants measured against this on practice-sized and synthetic inputs
(single-pass sparse rows, lines-array join, explicit-stack walk,
`Object.keys`, indexOf-based quoting, gap-emission for sparse tables)
were all slower or no faster; the two-pass rope version won on both the
practice example and a 30,000-row nested input.

## Run it

```sh
mkdir -p /tmp/in /tmp/out
cp your-test.in /tmp/in/
MAKEFUN_INPUT_DIR=/tmp/in MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts
cat /tmp/out/your-test.out
```

Without the environment variables it reads `/input` and writes `/output`,
as the grader mounts them.
