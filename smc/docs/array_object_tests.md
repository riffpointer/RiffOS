The following test suite assumes arrays are homogeneous, zero-based indexed, bounds-checked, iterable, and compatible with `[@len]`. Objects (maps) assume string keys, dot and bracket access, iteration, and built-in helpers such as `[@keys]` and `[@has_key]`. All tests are written to validate interpreter and compiled (`smcc`) behavior.

Test Group 1 — Array Creation and Typing

```smc
# Basic array creation
var $a = [1, 2, 3]
if [?typeof $a] != "array" then
    echo "FAIL: array type detection"
end

# Empty array
var $empty = []
if [?typeof $empty] != "array" then
    echo "FAIL: empty array type"
end

# Homogeneous enforcement
var $nums = [10, 20, 30]
# Expect runtime error if mixed types not allowed
# var $bad = [1, "two"]   # should fail without allow_casting
```

Test Group 2 — Indexing and Mutation

```smc
var $arr = [5, 6, 7]

if $arr[0] != 5 then
    echo "FAIL: index 0"
end

if $arr[2] != 7 then
    echo "FAIL: index 2"
end

$arr[1] = 99
if $arr[1] != 99 then
    echo "FAIL: mutation"
end

# Bounds test (should error)
# var $x = $arr[10]
```

Test Group 3 — Length and Structural Operations

```smc
var $arr = [1, 2, 3]

if [@len $arr] != 3 then
    echo "FAIL: len"
end

[@push $arr, 4]
if [@len $arr] != 4 then
    echo "FAIL: push"
end

var $last = [@pop $arr]
if $last != 4 then
    echo "FAIL: pop value"
end

if [@len $arr] != 3 then
    echo "FAIL: pop size"
end
```

Test Group 4 — Insert, Remove, Slice

```smc
var $arr = [1, 2, 4]
[@insert $arr, 2, 3]

if $arr[2] != 3 then
    echo "FAIL: insert"
end

[@remove_at $arr, 1]
if $arr[1] != 3 then
    echo "FAIL: remove_at"
end

var $slice = [@slice $arr, 0, 2]
if [@len $slice] != 2 then
    echo "FAIL: slice length"
end
```

Test Group 5 — Array Iteration

```smc
var $arr = [1, 2, 3, 4]
var $sum = 0

for $n in $arr do
    $sum = $sum + $n
end

if $sum != 10 then
    echo "FAIL: iteration sum"
end
```

Test Group 6 — Nested Arrays

```smc
var $matrix = [
    [1, 2],
    [3, 4]
]

if $matrix[1][0] != 3 then
    echo "FAIL: nested indexing"
end
```

Test Group 7 — Object Creation and Access

```smc
var $user = {
    "name": "Alice",
    "age": 25
}

if [?typeof $user] != "object" then
    echo "FAIL: object type"
end

if $user.name != "Alice" then
    echo "FAIL: dot access"
end

if $user["age"] != 25 then
    echo "FAIL: bracket access"
end
```

Test Group 8 — Object Mutation

```smc
var $obj = {"x": 1}
$obj.x = 2

if $obj.x != 2 then
    echo "FAIL: object mutation"
end

$obj["y"] = 10
if $obj.y != 10 then
    echo "FAIL: dynamic key assignment"
end
```

Test Group 9 — Object Built-ins

```smc
var $o = {"a": 1, "b": 2}

if ![@has_key $o, "a"] then
    echo "FAIL: has_key"
end

var $keys = [@keys $o]
if [?typeof $keys] != "array" then
    echo "FAIL: keys return type"
end

if [@len $keys] != 2 then
    echo "FAIL: keys length"
end
```

Test Group 10 — Object Iteration (Key, Value Form)

```smc
var $o = {"a": 1, "b": 2}
var $sum = 0

for $k, $v in $o do
    $sum = $sum + $v
end

if $sum != 3 then
    echo "FAIL: object iteration"
end
```

Test Group 11 — Nested Objects and Arrays

```smc
var $data = {
    "users": [
        {"name": "A", "age": 10},
        {"name": "B", "age": 20}
    ]
}

if $data.users[1].age != 20 then
    echo "FAIL: deep access"
end
```

Test Group 12 — none and Missing Keys

```smc
var $o = {"a": 1}

if $o["missing"] != none then
    echo "FAIL: missing key should be none"
end
```

Test Group 13 — Scope Interaction

```smc
var $arr = [1,2,3]

proc @mutate : $a do
    $a[0] = 99
end

[@mutate $arr]

if $arr[0] != 99 then
    echo "FAIL: reference semantics"
end
```

Test Group 14 — Result Integration with Access Errors

```smc
var $arr = [1,2]

var $res = try $arr[5] catch $err do
    var $msg = $err
    return [:ok "caught"]
end

if $res != "caught" then
    echo "FAIL: bounds error handling"
end
```

Test Group 15 — Large Scale Stress Test

```smc
var $arr = []
var $i = 0

while $i < 10000 do
    [@push $arr, $i]
    $i = $i + 1
end

if [@len $arr] != 10000 then
    echo "FAIL: stress push"
end
```

Test Group 16 — Compiler Parity

For each above test:

1. Run under interpreter.
2. Compile using smcc.
3. Run compiled binary.
4. Assert identical output and behavior.

This ensures parity between interpreter and generated C code.

Coverage Summary

These tests validate:

* Type recognition
* Bounds safety
* Mutation semantics
* Structural operations
* Iteration correctness
* Nesting
* Reference semantics
* Error propagation
* Stress memory behavior
* Interpreter/compiler consistency

If all groups pass under both interpreter and compiled execution, array and object support can be considered robust at semantic, runtime, and compilation levels.
