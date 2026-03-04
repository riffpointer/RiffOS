/**
 * SMC C Transpiler
 */
(function (root, factory) {
    if (typeof define === 'function' && define.amd) {
        define([], factory);
    } else if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.SmcCompiler = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    const generateC = (nodes, filename = 'script.smc', debug = false) => {
        const { SIGNAL_CONTINUE, SIGNAL_BREAK, SIGNAL_RETURN } = (typeof SmcConstants !== 'undefined') ? SmcConstants : (typeof global !== 'undefined' && global.SIGNAL_RETURN ? global : { SIGNAL_CONTINUE: Symbol('continue'), SIGNAL_BREAK: Symbol('break'), SIGNAL_RETURN: Symbol('return') });
        
        const _parseProcedureCallArgs = (typeof SmcParser !== 'undefined' && SmcParser.parseProcedureCallArgs) ? SmcParser.parseProcedureCallArgs : 
                                        (typeof parseProcedureCallArgs !== 'undefined' ? parseProcedureCallArgs : ((t, tok) => []));
        
        const robustTokenize = (s) => {
            const tokens = [];
            let curr = '';
            let depth = 0;
            let inQuotes = false;
            let quoteChar = '';
            for (let i = 0; i < s.length; i++) {
                const c = s[i];
                if ((c === '"' || c === "'") && (i === 0 || s[i - 1] !== '\\')) {
                    if (!inQuotes) { inQuotes = true; quoteChar = c; }
                    else if (c === quoteChar) { inQuotes = false; }
                }
                if (!inQuotes) {
                    if (c === '[' || c === '(' || c === '{') depth++;
                    if (c === ']' || c === ')' || c === '}') depth--;
                    if ((c === ' ' || c === ',') && depth === 0) {
                        if (curr) tokens.push(curr);
                        curr = ''; continue;
                    }
                }
                curr += c;
            }
            if (curr) tokens.push(curr);
            return tokens;
        };

        const splitByOp = (expr, op) => {
            let depth = 0, inQuotes = false, quoteChar = '';
            for (let i = expr.length - 1; i >= 0; i--) {
                const c = expr[i];
                if ((c === '"' || c === "'") && (i === 0 || expr[i - 1] !== '\\')) {
                    if (!inQuotes) { inQuotes = true; quoteChar = c; }
                    else if (c === quoteChar) { inQuotes = false; }
                }
                if (!inQuotes) {
                    if (c === ']' || c === ')' || c === '}') depth++;
                    if (c === '[' || c === '(' || c === '{') depth--;
                    if (depth === 0 && expr.substring(i - op.length + 1, i + 1) === op) {
                        return [expr.substring(0, i - op.length + 1), expr.substring(i + 1)];
                    }
                }
            }
            return null;
        };

        // Evaluation helper for constant folding
        const tryEvaluate = (expr) => {
            return null; // Skip for now to avoid complexity in transpiler
        };

        let output = '';
        let currentFile = filename;

        output += `
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdbool.h>
#include <math.h>
#include <time.h>
#include <unistd.h>
#include <ctype.h>

#define SMC_DEBUG ${debug ? 1 : 0}
#define SMC_DBG_PREFIX "[SMCRuntimeDebug]"

typedef enum {
    VAL_NONE,
    VAL_INT,
    VAL_FLOAT,
    VAL_STRING,
    VAL_BOOL,
    VAL_RANGE,
    VAL_RESULT,
    VAL_ARRAY,
    VAL_OBJECT
} ValueType;

struct Value;

typedef struct HashEntry {
    char* key;
    struct Value* val;
    struct HashEntry* next;
} HashEntry;

typedef struct {
    HashEntry** entries;
    int size;
    int count;
} HashMap;

typedef struct Value {
    ValueType type;
    union {
        long i_val;
        double f_val;
        char* s_val;
        bool b_val;
        struct { long start; long end; } r_val;
        struct { struct Value* val; bool is_ok; } res_val;
        struct { struct Value* elements; int size; } a_val;
        HashMap* o_val;
    } data;
} Value;

const char* current_file = "${filename}";
int current_line = 0;
int current_col = 0;
const char* current_func = "main";

typedef struct {
    const char* func;
    const char* file;
    int line;
    int col;
} StackFrame;

StackFrame call_stack[256];
int stack_ptr = 0;

void push_frame(const char* func, const char* file, int line, int col) {
    if (stack_ptr < 256) {
        call_stack[stack_ptr].func = current_func;
        call_stack[stack_ptr].file = current_file;
        call_stack[stack_ptr].line = current_line;
        call_stack[stack_ptr].col = current_col;
        stack_ptr++;
    }
#if SMC_DEBUG
    printf("%s CALL: %s in %s at %d:%d\\n", SMC_DBG_PREFIX, func, file, line, col);
#endif
    current_func = func;
    current_file = file;
    current_line = line;
    current_col = col;
}

void pop_frame() {
    if (stack_ptr > 0) {
        stack_ptr--;
#if SMC_DEBUG
        printf("%s RET:  %s from %s\\n", SMC_DBG_PREFIX, current_func, current_file);
#endif
        current_func = call_stack[stack_ptr].func;
        current_file = call_stack[stack_ptr].file;
        current_line = call_stack[stack_ptr].line;
        current_col = call_stack[stack_ptr].col;
    }
}

void runtime_error(const char* msg) {
    fprintf(stderr, "Runtime Error: In %s at %d:%d: %s\\n", current_file, current_line, current_col, msg);
    fprintf(stderr, "Call Stack:\\n");
    fprintf(stderr, "  at %s (%s at %d:%d)\\n", current_func, current_file, current_line, current_col);
    for (int i = stack_ptr - 1; i >= 0; i--) {
        fprintf(stderr, "  at %s (%s at %d:%d)\\n", call_stack[i].func, call_stack[i].file, call_stack[i].line, call_stack[i].col);
    }
    exit(1);
}

unsigned int hash_str(const char* str) {
    unsigned int h = 5381;
    int c;
    while ((c = *str++)) h = ((h << 5) + h) + c;
    return h;
}

HashMap* map_create(int size) {
    HashMap* map = malloc(sizeof(HashMap));
    map->size = size;
    map->count = 0;
    map->entries = calloc(size, sizeof(HashEntry*));
    return map;
}

Value copy_value(Value v);
void free_value(Value v);

void map_free(HashMap* map) {
    if (!map) return;
    for (int i = 0; i < map->size; i++) {
        HashEntry* entry = map->entries[i];
        while (entry) {
            HashEntry* next = entry->next;
            free(entry->key);
            free_value(*entry->val);
            free(entry->val);
            free(entry);
            entry = next;
        }
    }
    free(map->entries);
    free(map);
}

void map_set(HashMap* map, const char* key, Value v) {
    if (!key) return;
    unsigned int h = hash_str(key) % map->size;
    HashEntry* entry = map->entries[h];
    while (entry) {
        if (strcmp(entry->key, key) == 0) {
            free_value(*entry->val);
            *entry->val = copy_value(v);
            return;
        }
        entry = entry->next;
    }
    entry = malloc(sizeof(HashEntry));
    entry->key = strdup(key);
    entry->val = malloc(sizeof(Value));
    *entry->val = copy_value(v);
    entry->next = map->entries[h];
    map->entries[h] = entry;
    map->count++;
}

Value make_none();
Value map_get(HashMap* map, const char* key) {
    if (!map || !key) return make_none();
    unsigned int h = hash_str(key) % map->size;
    HashEntry* entry = map->entries[h];
    while (entry) {
        if (strcmp(entry->key, key) == 0) return copy_value(*entry->val);
        entry = entry->next;
    }
    return make_none();
}

Value copy_value(Value v) {
    if (v.type == VAL_STRING) {
        v.data.s_val = strdup(v.data.s_val);
    } else if (v.type == VAL_RESULT) {
        Value* inner = malloc(sizeof(Value));
        *inner = copy_value(*v.data.res_val.val);
        v.data.res_val.val = inner;
    } else if (v.type == VAL_ARRAY) {
        Value* elements = v.data.a_val.size > 0 ? malloc(sizeof(Value) * v.data.a_val.size) : NULL;
        for (int i = 0; i < v.data.a_val.size; i++) elements[i] = copy_value(v.data.a_val.elements[i]);
        v.data.a_val.elements = elements;
    } else if (v.type == VAL_OBJECT) {
        HashMap* old = v.data.o_val;
        v.data.o_val = map_create(old->size);
        for (int i = 0; i < old->size; i++) {
            HashEntry* e = old->entries[i];
            while (e) {
                map_set(v.data.o_val, e->key, *e->val);
                e = e->next;
            }
        }
    }
    return v;
}

void free_value(Value v) {
    if (v.type == VAL_STRING && v.data.s_val) {
        free(v.data.s_val);
    } else if (v.type == VAL_RESULT && v.data.res_val.val) {
        free_value(*v.data.res_val.val);
        free(v.data.res_val.val);
    } else if (v.type == VAL_ARRAY) {
        for (int i = 0; i < v.data.a_val.size; i++) free_value(v.data.a_val.elements[i]);
        if (v.data.a_val.elements) free(v.data.a_val.elements);
    } else if (v.type == VAL_OBJECT) {
        map_free(v.data.o_val);
    }
}

void value_to_string(Value v, char* buf, size_t buf_size);

Value make_none() { Value v; v.type = VAL_NONE; return v; }
Value make_int(long i) { Value v; v.type = VAL_INT; v.data.i_val = i; return v; }
Value make_float(double f) { Value v; v.type = VAL_FLOAT; v.data.f_val = f; return v; }
Value make_bool(bool b) { Value v; v.type = VAL_BOOL; v.data.b_val = b; return v; }
Value make_array(Value* elements, int size) {
    Value v; v.type = VAL_ARRAY;
    v.data.a_val.size = size;
    v.data.a_val.elements = size > 0 ? malloc(sizeof(Value) * size) : NULL;
    for (int i = 0; i < size; i++) v.data.a_val.elements[i] = copy_value(elements[i]);
    return v;
}
Value make_object() {
    Value v; v.type = VAL_OBJECT;
    v.data.o_val = map_create(16);
    return v;
}
Value make_result(Value inner, bool is_ok) {
    Value v; v.type = VAL_RESULT;
    v.data.res_val.is_ok = is_ok;
    v.data.res_val.val = malloc(sizeof(Value));
    *v.data.res_val.val = copy_value(inner);
    return v;
}

Value get_var(const char* name);

void value_to_string(Value v, char* buf, size_t buf_size) {
    if (v.type == VAL_STRING) {
        strncpy(buf, v.data.s_val, buf_size - 1);
        buf[buf_size - 1] = 0;
    } else if (v.type == VAL_INT) {
        snprintf(buf, buf_size, "%ld", v.data.i_val);
    } else if (v.type == VAL_FLOAT) {
        snprintf(buf, buf_size, "%.14g", v.data.f_val);
    } else if (v.type == VAL_BOOL) {
        strncpy(buf, v.data.b_val ? "true" : "false", buf_size - 1);
        buf[buf_size - 1] = 0;
    } else if (v.type == VAL_NONE) {
        strncpy(buf, "none", buf_size - 1);
        buf[buf_size - 1] = 0;
    } else if (v.type == VAL_ARRAY) {
        strncpy(buf, "[", buf_size - 1);
        for (int i = 0; i < v.data.a_val.size; i++) {
            char temp[256];
            value_to_string(v.data.a_val.elements[i], temp, sizeof(temp));
            strncat(buf, temp, buf_size - strlen(buf) - 1);
            if (i < v.data.a_val.size - 1) strncat(buf, ", ", buf_size - strlen(buf) - 1);
        }
        strncat(buf, "]", buf_size - strlen(buf) - 1);
    } else if (v.type == VAL_OBJECT) {
        strncpy(buf, "{", buf_size - 1);
        bool first = true;
        for (int i = 0; i < v.data.o_val->size; i++) {
            HashEntry* e = v.data.o_val->entries[i];
            while (e) {
                if (!first) strncat(buf, ", ", buf_size - strlen(buf) - 1);
                strncat(buf, "\\"", buf_size - strlen(buf) - 1);
                strncat(buf, e->key, buf_size - strlen(buf) - 1);
                strncat(buf, "\\": ", buf_size - strlen(buf) - 1);
                char temp[256];
                value_to_string(*e->val, temp, sizeof(temp));
                strncat(buf, temp, buf_size - strlen(buf) - 1);
                first = false;
                e = e->next;
            }
        }
        strncat(buf, "}", buf_size - strlen(buf) - 1);
    } else if (v.type == VAL_RESULT) {
        char temp[256];
        value_to_string(*v.data.res_val.val, temp, sizeof(temp));
        snprintf(buf, buf_size, "[:%s %s]", v.data.res_val.is_ok ? "ok" : "error", temp);
    } else {
        strncpy(buf, "[unknown]", buf_size - 1);
        buf[buf_size - 1] = 0;
    }
}

long value_to_long(Value v) {
    if (v.type == VAL_INT) return v.data.i_val;
    if (v.type == VAL_FLOAT) return (long)v.data.f_val;
    return 0;
}

bool is_truthy(Value v) {
    if (v.type == VAL_BOOL) return v.data.b_val;
    if (v.type == VAL_NONE) return false;
    if (v.type == VAL_INT) return v.data.i_val != 0;
    if (v.type == VAL_FLOAT) return v.data.f_val != 0;
    if (v.type == VAL_RESULT) return v.data.res_val.is_ok;
    return true;
}

Value make_string(const char* s);

Value add(Value a, Value b) {
    if (a.type == VAL_INT && b.type == VAL_INT) return make_int(a.data.i_val + b.data.i_val);
    if ((a.type == VAL_INT || a.type == VAL_FLOAT) && (b.type == VAL_INT || b.type == VAL_FLOAT)) {
        double f1 = (a.type == VAL_FLOAT) ? a.data.f_val : (double)a.data.i_val;
        double f2 = (b.type == VAL_FLOAT) ? b.data.f_val : (double)b.data.i_val;
        return make_float(f1 + f2);
    }
    if (a.type == VAL_STRING || b.type == VAL_STRING) {
        char s1[1024], s2[1024];
        value_to_string(a, s1, sizeof(s1));
        value_to_string(b, s2, sizeof(s2));
        char* res = malloc(strlen(s1) + strlen(s2) + 1);
        strcpy(res, s1); strcat(res, s2);
        Value v = make_string(res); free(res);
        return v;
    }
    runtime_error("Invalid types for addition.");
    return make_none();
}

Value sub(Value a, Value b) {
    if (a.type == VAL_INT && b.type == VAL_INT) return make_int(a.data.i_val - b.data.i_val);
    if ((a.type == VAL_INT || a.type == VAL_FLOAT) && (b.type == VAL_INT || b.type == VAL_FLOAT)) {
        double f1 = (a.type == VAL_FLOAT) ? a.data.f_val : (double)a.data.i_val;
        double f2 = (b.type == VAL_FLOAT) ? b.data.f_val : (double)b.data.i_val;
        return make_float(f1 - f2);
    }
    runtime_error("Invalid types for subtraction.");
    return make_none();
}

Value mul(Value a, Value b) {
    if (a.type == VAL_INT && b.type == VAL_INT) return make_int(a.data.i_val * b.data.i_val);
    if ((a.type == VAL_INT || a.type == VAL_FLOAT) && (b.type == VAL_INT || b.type == VAL_FLOAT)) {
        double f1 = (a.type == VAL_FLOAT) ? a.data.f_val : (double)a.data.i_val;
        double f2 = (b.type == VAL_FLOAT) ? b.data.f_val : (double)b.data.i_val;
        return make_float(f1 * f2);
    }
    runtime_error("Invalid types for multiplication.");
    return make_none();
}

Value dv(Value a, Value b) {
    if ((a.type == VAL_INT || a.type == VAL_FLOAT) && (b.type == VAL_INT || b.type == VAL_FLOAT)) {
        double f1 = (a.type == VAL_FLOAT) ? a.data.f_val : (double)a.data.i_val;
        double f2 = (b.type == VAL_FLOAT) ? b.data.f_val : (double)b.data.i_val;
        if (f2 == 0) runtime_error("Division by zero.");
        double res = f1 / f2;
        if (a.type == VAL_INT && b.type == VAL_INT && (long)f1 % (long)f2 == 0) return make_int((long)res);
        return make_float(res);
    }
    runtime_error("Invalid types for division.");
    return make_none();
}

Value mod(Value a, Value b) {
    if (a.type == VAL_INT && b.type == VAL_INT) {
        if (b.data.i_val == 0) runtime_error("Modulo by zero.");
        return make_int(a.data.i_val % b.data.i_val);
    }
    runtime_error("Modulo requires integers.");
    return make_none();
}

Value eq(Value a, Value b) {
    if ((a.type == VAL_INT || a.type == VAL_FLOAT) && (b.type == VAL_INT || b.type == VAL_FLOAT)) {
        double f1 = (a.type == VAL_FLOAT) ? a.data.f_val : (double)a.data.i_val;
        double f2 = (b.type == VAL_FLOAT) ? b.data.f_val : (double)b.data.i_val;
        return make_bool(fabs(f1 - f2) < 1e-9);
    }
    if (a.type == VAL_STRING && b.type == VAL_STRING) return make_bool(strcmp(a.data.s_val, b.data.s_val) == 0);
    if (a.type == b.type) {
        if (a.type == VAL_BOOL) return make_bool(a.data.b_val == b.data.b_val);
        if (a.type == VAL_NONE) return make_bool(true);
    }
    return make_bool(false);
}

Value le(Value a, Value b) {
    if ((a.type == VAL_INT || a.type == VAL_FLOAT) && (b.type == VAL_INT || b.type == VAL_FLOAT)) {
        double f1 = (a.type == VAL_FLOAT) ? a.data.f_val : (double)a.data.i_val;
        double f2 = (b.type == VAL_FLOAT) ? b.data.f_val : (double)b.data.i_val;
        return make_bool(f1 <= f2);
    }
    return make_bool(false);
}

Value ge(Value a, Value b) {
    if ((a.type == VAL_INT || a.type == VAL_FLOAT) && (b.type == VAL_INT || b.type == VAL_FLOAT)) {
        double f1 = (a.type == VAL_FLOAT) ? a.data.f_val : (double)a.data.i_val;
        double f2 = (b.type == VAL_FLOAT) ? b.data.f_val : (double)b.data.i_val;
        return make_bool(f1 >= f2);
    }
    return make_bool(false);
}

Value lt(Value a, Value b) {
    if ((a.type == VAL_INT || a.type == VAL_FLOAT) && (b.type == VAL_INT || b.type == VAL_FLOAT)) {
        double f1 = (a.type == VAL_FLOAT) ? a.data.f_val : (double)a.data.i_val;
        double f2 = (b.type == VAL_FLOAT) ? b.data.f_val : (double)b.data.i_val;
        return make_bool(f1 < f2);
    }
    return make_bool(false);
}

Value gt(Value a, Value b) {
    if ((a.type == VAL_INT || a.type == VAL_FLOAT) && (b.type == VAL_INT || b.type == VAL_FLOAT)) {
        double f1 = (a.type == VAL_FLOAT) ? a.data.f_val : (double)a.data.i_val;
        double f2 = (b.type == VAL_FLOAT) ? b.data.f_val : (double)b.data.i_val;
        return make_bool(f1 > f2);
    }
    return make_bool(false);
}

Value builtin_sqrt(Value a) {
    if (a.type != VAL_INT && a.type != VAL_FLOAT) runtime_error("sqrt requires a number.");
    double f = (a.type == VAL_FLOAT) ? a.data.f_val : (double)a.data.i_val;
    if (f < 0) runtime_error("Square root of negative number.");
    return make_float(sqrt(f));
}

Value builtin_abs(Value a) {
    if (a.type == VAL_INT) return make_int(labs(a.data.i_val));
    if (a.type == VAL_FLOAT) return make_float(fabs(a.data.f_val));
    runtime_error("abs requires a number.");
    return make_none();
}

Value builtin_len(Value a) {
    if (a.type == VAL_ARRAY) return make_int(a.data.a_val.size);
    if (a.type == VAL_OBJECT) return make_int(a.data.o_val->count);
    if (a.type != VAL_STRING) runtime_error("len requires a string, array or object.");
    return make_int(strlen(a.data.s_val));
}

Value builtin_typeof(Value a) {
    switch(a.type) {
        case VAL_INT: return make_string("int");
        case VAL_FLOAT: return make_string("float");
        case VAL_STRING: return make_string("string");
        case VAL_BOOL: return make_string("bool");
        case VAL_NONE: return make_string("none");
        case VAL_RANGE: return make_string("range");
        case VAL_ARRAY: return make_string("array");
        case VAL_OBJECT: return make_string("object");
        case VAL_RESULT: return make_string("result");
        default: return make_string("unknown");
    }
}

Value builtin_append(Value* args, int count) {
    if (count == 0) return make_none();
    if (args[0].type == VAL_ARRAY) {
        int old_size = args[0].data.a_val.size;
        int new_size = old_size + count - 1;
        Value* elements = malloc(sizeof(Value) * new_size);
        for (int i = 0; i < old_size; i++) elements[i] = copy_value(args[0].data.a_val.elements[i]);
        for (int i = 1; i < count; i++) elements[old_size + i - 1] = copy_value(args[i]);
        Value v; v.type = VAL_ARRAY; v.data.a_val.size = new_size; v.data.a_val.elements = elements;
        return v;
    }
    size_t total_len = 0;
    char** bufs = malloc(sizeof(char*) * count);
    for (int i = 0; i < count; i++) { bufs[i] = malloc(1024); value_to_string(args[i], bufs[i], 1024); total_len += strlen(bufs[i]); }
    char* res = malloc(total_len + 1); res[0] = 0;
    for (int i = 0; i < count; i++) { strcat(res, bufs[i]); free(bufs[i]); }
    free(bufs);
    Value v = make_string(res); free(res);
    return v;
}

Value builtin_push(Value* args, int count) {
    if (count < 2) runtime_error("push requires array and value.");
    if (args[0].type != VAL_ARRAY) runtime_error("push first arg must be array.");
    int old_size = args[0].data.a_val.size;
    args[0].data.a_val.elements = realloc(args[0].data.a_val.elements, sizeof(Value) * (old_size + 1));
    args[0].data.a_val.elements[old_size] = copy_value(args[1]);
    args[0].data.a_val.size++;
    return make_none();
}

Value builtin_pop(Value* args, int count) {
    if (count < 1 || args[0].type != VAL_ARRAY) runtime_error("pop requires array.");
    if (args[0].data.a_val.size == 0) return make_none();
    Value v = copy_value(args[0].data.a_val.elements[args[0].data.a_val.size - 1]);
    free_value(args[0].data.a_val.elements[args[0].data.a_val.size - 1]);
    args[0].data.a_val.size--;
    return v;
}

Value builtin_insert(Value* args, int count) {
    if (count < 3 || args[0].type != VAL_ARRAY) runtime_error("insert requires array, index, and value.");
    int idx = value_to_long(args[1]);
    int old_size = args[0].data.a_val.size;
    if (idx < 0 || idx > old_size) runtime_error("insert index out of bounds.");
    args[0].data.a_val.elements = realloc(args[0].data.a_val.elements, sizeof(Value) * (old_size + 1));
    for (int i = old_size; i > idx; i--) args[0].data.a_val.elements[i] = args[0].data.a_val.elements[i-1];
    args[0].data.a_val.elements[idx] = copy_value(args[2]);
    args[0].data.a_val.size++;
    return make_none();
}

Value builtin_remove_at(Value* args, int count) {
    if (count < 2 || args[0].type != VAL_ARRAY) runtime_error("remove_at requires array and index.");
    int idx = value_to_long(args[1]);
    int old_size = args[0].data.a_val.size;
    if (idx < 0 || idx >= old_size) runtime_error("remove_at index out of bounds.");
    Value v = copy_value(args[0].data.a_val.elements[idx]);
    free_value(args[0].data.a_val.elements[idx]);
    for (int i = idx; i < old_size - 1; i++) args[0].data.a_val.elements[i] = args[0].data.a_val.elements[i+1];
    args[0].data.a_val.size--;
    return v;
}

Value builtin_slice(Value* args, int count) {
    if (count < 3 || args[0].type != VAL_ARRAY) runtime_error("slice requires array, start, and end.");
    int start = value_to_long(args[1]);
    int end = value_to_long(args[2]);
    int size = args[0].data.a_val.size;
    if (start < 0) start = 0; if (end > size) end = size;
    int new_len = end - start; if (new_len < 0) new_len = 0;
    Value* els = malloc(sizeof(Value) * new_len);
    for (int i = 0; i < new_len; i++) els[i] = copy_value(args[0].data.a_val.elements[start + i]);
    Value v = make_array(els, new_len);
    for (int i = 0; i < new_len; i++) free_value(els[i]);
    free(els);
    return v;
}

Value builtin_upper(Value a) {
    if (a.type != VAL_STRING) runtime_error("upper requires string.");
    char* s = strdup(a.data.s_val);
    for (int i = 0; s[i]; i++) s[i] = toupper(s[i]);
    Value v = make_string(s); free(s); return v;
}

Value builtin_lower(Value a) {
    if (a.type != VAL_STRING) runtime_error("lower requires string.");
    char* s = strdup(a.data.s_val);
    for (int i = 0; s[i]; i++) s[i] = tolower(s[i]);
    Value v = make_string(s); free(s); return v;
}

Value builtin_trim(Value a) {
    if (a.type != VAL_STRING) runtime_error("trim requires string.");
    char* s = strdup(a.data.s_val);
    char* p = s;
    while (isspace(*p)) p++;
    char* end = p + strlen(p) - 1;
    while (end > p && isspace(*end)) end--;
    *(end + 1) = 0;
    Value v = make_string(p); free(s); return v;
}

Value builtin_replace(Value* args, int count) {
    if (count < 3 || args[0].type != VAL_STRING || args[1].type != VAL_STRING || args[2].type != VAL_STRING) runtime_error("replace requires 3 strings.");
    char* src = args[0].data.s_val;
    char* sub = args[1].data.s_val;
    char* rep = args[2].data.s_val;
    char* res = malloc(strlen(src) * 2 + strlen(rep) + 1); // Heuristic
    res[0] = 0;
    char* p = src;
    char* found;
    while ((found = strstr(p, sub))) {
        strncat(res, p, found - p);
        strcat(res, rep);
        p = found + strlen(sub);
    }
    strcat(res, p);
    Value v = make_string(res); free(res); return v;
}

Value builtin_substr(Value* args, int count) {
    if (count < 3 || args[0].type != VAL_STRING) runtime_error("substr requires string, start, and length.");
    int start = value_to_long(args[1]);
    int len = value_to_long(args[2]);
    int slen = strlen(args[0].data.s_val);
    if (start < 0) start = 0; if (start > slen) start = slen;
    if (start + len > slen) len = slen - start;
    char* sub = malloc(len + 1);
    strncpy(sub, args[0].data.s_val + start, len);
    sub[len] = 0;
    Value v = make_string(sub); free(sub); return v;
}

Value builtin_index_of(Value* args, int count) {
    if (count < 2 || args[0].type != VAL_STRING || args[1].type != VAL_STRING) return make_int(-1);
    char* found = strstr(args[0].data.s_val, args[1].data.s_val);
    if (!found) return make_int(-1);
    return make_int(found - args[0].data.s_val);
}

Value builtin_char_at(Value* args, int count) {
    if (count < 2 || args[0].type != VAL_STRING) runtime_error("char_at requires string and index.");
    int idx = value_to_long(args[1]);
    int slen = strlen(args[0].data.s_val);
    if (idx < 0 || idx >= slen) return make_string("");
    char buf[2] = { args[0].data.s_val[idx], 0 };
    return make_string(buf);
}

Value builtin_contains(Value* args, int count) {
    if (count < 2 || args[0].type != VAL_STRING || args[1].type != VAL_STRING) return make_bool(false);
    return make_bool(strstr(args[0].data.s_val, args[1].data.s_val) != NULL);
}

Value builtin_has_key(Value* args, int count) {
    if (count < 2 || args[0].type != VAL_OBJECT || args[1].type != VAL_STRING) return make_bool(false);
    Value v = map_get(args[0].data.o_val, args[1].data.s_val);
    bool has = v.type != VAL_NONE;
    free_value(v);
    return make_bool(has);
}

Value builtin_keys(Value a) {
    if (a.type != VAL_OBJECT) return make_array(NULL, 0);
    HashMap* map = a.data.o_val;
    Value* keys = malloc(sizeof(Value) * map->count);
    int idx = 0;
    for (int i = 0; i < map->size; i++) {
        HashEntry* e = map->entries[i];
        while (e) { keys[idx++] = make_string(e->key); e = e->next; }
    }
    Value v = make_array(keys, map->count);
    for (int i = 0; i < map->count; i++) free_value(keys[i]);
    free(keys);
    return v;
}

Value builtin_echo(Value* args, int count) {
    char buf[1024];
    for (int i = 0; i < count; i++) {
        value_to_string(args[i], buf, sizeof(buf));
        printf("%s%s", buf, i == count - 1 ? "" : " ");
    }
    printf("\\n");
    return make_none();
}

#define GLOBAL_HASH_SIZE 4096
typedef struct {
    char* key;
    Value val;
    bool occupied;
} GlobalEntry;

GlobalEntry global_table[GLOBAL_HASH_SIZE];

void set_var(const char* name, Value v) {
    unsigned int h = hash_str(name) % GLOBAL_HASH_SIZE;
    while (global_table[h].occupied) {
        if (strcmp(global_table[h].key, name) == 0) {
            free_value(global_table[h].val);
            global_table[h].val = copy_value(v);
            return;
        }
        h = (h + 1) % GLOBAL_HASH_SIZE;
    }
    global_table[h].key = strdup(name);
    global_table[h].val = copy_value(v);
    global_table[h].occupied = true;
}

Value get_var(const char* name) {
    unsigned int h = hash_str(name) % GLOBAL_HASH_SIZE;
    unsigned int start = h;
    while (global_table[h].occupied) {
        if (strcmp(global_table[h].key, name) == 0) return copy_value(global_table[h].val);
        h = (h + 1) % GLOBAL_HASH_SIZE;
        if (h == start) break;
    }
    return make_none();
}

void cleanup_vars() {
    for (int i = 0; i < GLOBAL_HASH_SIZE; i++) {
        if (global_table[i].occupied) {
            free(global_table[i].key);
            free_value(global_table[i].val);
        }
    }
}

char* string_expand(const char* s) {
    if (s == NULL) return strdup("");
    size_t len = strlen(s);
    char* res = malloc(len * 2 + 1024);
    res[0] = 0;
    const char* p = s;
    while (*p) {
        if (*p == '%' && *(p+1) == '{') {
            const char* start = p + 2;
            const char* end = strchr(start, '}');
            if (end) {
                size_t var_len = end - start;
                char var_name[256];
                if (var_len < 255) {
                    strncpy(var_name, start, var_len);
                    var_name[var_len] = 0;
                    Value v = get_var(var_name);
                    char val_buf[1024];
                    value_to_string(v, val_buf, sizeof(val_buf));
                    strcat(res, val_buf);
                    free_value(v);
                    p = end + 1;
                    continue;
                }
            }
        }
        size_t cur_len = strlen(res);
        res[cur_len] = *p;
        res[cur_len+1] = 0;
        p++;
    }
    return res;
}

Value make_string(const char* s) { 
    char* expanded = string_expand(s);
#if SMC_DEBUG
    printf("%s ALLOC: new string \\"%s\\" (from \\"%s\\")\\n", SMC_DBG_PREFIX, expanded, s ? s : "");
#endif
    Value v; v.type = VAL_STRING; v.data.s_val = expanded; return v; 
}
`;

        const procs = [];
        const procMap = new Map();
        for (const node of nodes) {
            if (node.type === 'proc') {
                const name = node.name.toLowerCase();
                if (procMap.has(name)) {
                    const prev = procMap.get(name);
                    throw new Error(`Compile Error: Procedure '${node.name}' at line ${node.lineNum} already defined at line ${prev.lineNum}.`);
                }
                procMap.set(name, node);
                procs.push(node);
            }
        }

        const getCProcName = (name) => 'proc_' + name.replace(/^@/, '').replace(/[^a-zA-Z0-9_]/g, '_');

        for (const p of procs) {
            output += `Value ${getCProcName(p.name)}(Value* args, int count);\n`;
        }

        const compileExpr = (expr, node = null) => {
            expr = expr.trim();
            if (!expr) return 'make_none()';
            if (/^[0-9]+$/.test(expr)) return `make_int(${expr})`;
            if (/^[0-9]+\.[0-9]+$/.test(expr)) return `make_float(${expr})`;
            if (expr === 'true') return 'make_bool(true)';
            if (expr === 'false') return 'make_bool(false)';
            if (expr === 'none') return 'make_none()';
            if (expr.startsWith('"') || expr.startsWith("'")) {
                let q = expr[0], str = '', endIdx = -1;
                for (let j = 1; j < expr.length; j++) {
                    if (expr[j] === '\\') { str += expr[j + 1] || ''; j++; }
                    else if (expr[j] === q) { endIdx = j; break; }
                    else str += expr[j];
                }
                if (endIdx === -1) throw new Error(`Compile Error: In ${currentFile} at ${node ? node.lineNum : '?'}: Unterminated string literal: ${expr}`);
                const remaining = expr.slice(endIdx + 1).trim();
                if (remaining) throw new Error(`Compile Error: In ${currentFile} at ${node ? node.lineNum : '?'}: Unexpected tokens after string literal: ${remaining}`);
                return `make_string("${str.replace(/"/g, '\\\\"')}")`;
            }
            if (expr.startsWith('[') && expr.endsWith(']')) {
                const inner = expr.slice(1, -1).trim();
                if (inner.startsWith('@') || inner.startsWith('?')) {
                    const tokens = robustTokenize(inner);
                    const name = tokens[0];
                    const cleanName = name.slice(1);
                    const argText = inner.slice(name.length).trim();
                    const argsRaw = _parseProcedureCallArgs(argText, robustTokenize);
                    const args = argsRaw.map(e => compileExpr(e, node));
                    if (cleanName === 'sqrt') return `builtin_sqrt(${args[0] || 'make_none()'})`;
                    if (cleanName === 'abs') return `builtin_abs(${args[0] || 'make_none()'})`;
                    if (cleanName === 'len') return `builtin_len(${args[0] || 'make_none()'})`;
                    if (cleanName === 'typeof') return `builtin_typeof(${args[0] || 'make_none()'})`;
                    if (cleanName === 'append') return `builtin_append((Value[]){${args.join(', ')}}, ${args.length})`;
                    if (cleanName === 'push') return `builtin_push((Value[]){${args.join(', ')}}, ${args.length})`;
                    if (cleanName === 'pop') return `builtin_pop((Value[]){${args.join(', ')}}, ${args.length})`;
                    if (cleanName === 'insert') return `builtin_insert((Value[]){${args.join(', ')}}, ${args.length})`;
                    if (cleanName === 'remove_at') return `builtin_remove_at((Value[]){${args.join(', ')}}, ${args.length})`;
                    if (cleanName === 'slice') return `builtin_slice((Value[]){${args.join(', ')}}, ${args.length})`;
                    if (cleanName === 'upper') return `builtin_upper(${args[0] || 'make_none()'})`;
                    if (cleanName === 'lower') return `builtin_lower(${args[0] || 'make_none()'})`;
                    if (cleanName === 'trim') return `builtin_trim(${args[0] || 'make_none()'})`;
                    if (cleanName === 'replace') return `builtin_replace((Value[]){${args.join(', ')}}, ${args.length})`;
                    if (cleanName === 'substr') return `builtin_substr((Value[]){${args.join(', ')}}, ${args.length})`;
                    if (cleanName === 'index_of') return `builtin_index_of((Value[]){${args.join(', ')}}, ${args.length})`;
                    if (cleanName === 'char_at') return `builtin_char_at((Value[]){${args.join(', ')}}, ${args.length})`;
                    if (cleanName === 'contains') return `builtin_contains((Value[]){${args.join(', ')}}, ${args.length})`;
                    if (cleanName === 'has_key') return `builtin_has_key((Value[]){${args.join(', ')}}, ${args.length})`;
                    if (cleanName === 'keys') return `builtin_keys(${args[0] || 'make_none()'})`;
                    const proc = procs.find(p => p.name === cleanName || p.name === '@' + cleanName);
                    if (proc) {
                        const cName = getCProcName(proc.name);
                        return `${cName}((Value[]){${args.length ? args.join(', ') : 'make_none()'}}, ${args.length})`;
                    }
                    const loc = node ? ` at ${node.lineNum}:${node.col || 0}` : '';
                    throw new Error(`Compile Error: In ${currentFile}${loc}: Unknown procedure '${name}'.`);
                } else if (inner.startsWith(':ok')) {
                    return `make_result(${compileExpr(inner.slice(3).trim(), node)}, true)`;
                } else if (inner.startsWith(':error')) {
                    return `make_result(${compileExpr(inner.slice(6).trim(), node)}, false)`;
                } else {
                    if (!inner) return 'make_array(NULL, 0)';
                    if (inner.includes(' ') && !inner.includes(',')) {
                        const loc = node ? ` at ${node.lineNum}:${node.col || 0}` : '';
                        throw new Error(`Compile Error: In ${currentFile}${loc}: Built-in or procedure call '${inner}' must be prefixed with '@' or '?' (e.g. '[?typeof $i ...]').`);
                    }
                    const argsRaw = _parseProcedureCallArgs(inner, robustTokenize);
                    const args = argsRaw.map(e => compileExpr(e, node));
                    return `make_array((Value[]){${args.join(', ')}}, ${args.length})`;
                }
            }
            if (expr.startsWith('{') && expr.endsWith('}')) {
                const inner = expr.slice(1, -1).trim();
                if (!inner) return 'make_object()';
                const argsRaw = _parseProcedureCallArgs(inner, robustTokenize);
                let code = `({ Value _obj = make_object(); `;
                for (const pair of argsRaw) {
                    const colonIdx = pair.indexOf(':');
                    if (colonIdx === -1) continue;
                    const k = pair.substring(0, colonIdx).trim();
                    const v = pair.substring(colonIdx + 1).trim();
                    code += `{ char _k[256]; value_to_string(${compileExpr(k, node)}, _k, 256); map_set(_obj.data.o_val, _k, ${compileExpr(v, node)}); } `;
                }
                code += `_obj; })`;
                return code;
            }
            if (expr.startsWith('(') && expr.endsWith(')')) return compileExpr(expr.slice(1, -1), node);
            const ops = ['==', '!=', '<=', '>=', '<', '>', '+', '-', '*', '/', '%'];
            for (const op of ops) {
                const parts = splitByOp(expr, op);
                if (parts) {
                    const opFuncMap = { '==': 'eq', '!=': 'neq', '<=': 'le', '>=': 'ge', '<': 'lt', '>': 'gt', '+': 'add', '-': 'sub', '*': 'mul', '/': 'dv', '%': 'mod' };
                    if (op === '!=') return `make_bool(!is_truthy(eq(${compileExpr(parts[0], node)}, ${compileExpr(parts[1], node)})))`;
                    return `${opFuncMap[op]}(${compileExpr(parts[0], node)}, ${compileExpr(parts[1], node)})`;
                }
            }
            if (expr.startsWith('$')) {
                const vMatch = expr.match(/^(\$[A-Za-z_][A-Za-z0-9_]*)(.*)$/);
                if (vMatch && vMatch[2].trim()) {
                    const base = vMatch[1];
                    const tail = vMatch[2].trim();
                    if (tail.startsWith('[') && tail.endsWith(']')) {
                        const idx = tail.slice(1, -1);
                        return `({ Value _b = get_var("${base.slice(1)}"); Value _res = make_none(); if (_b.type == VAL_ARRAY) { long _idx = value_to_long(${compileExpr(idx, node)}); if (_idx >= 0 && _idx < _b.data.a_val.size) _res = copy_value(_b.data.a_val.elements[_idx]); } else if (_b.type == VAL_OBJECT) { char _k[256]; value_to_string(${compileExpr(idx, node)}, _k, 256); _res = map_get(_b.data.o_val, _k); } free_value(_b); _res; })`;
                    }
                    if (tail.startsWith('.')) {
                        const prop = tail.slice(1);
                        return `({ Value _b = get_var("${base.slice(1)}"); Value _res = map_get(_b.data.o_val, "${prop}"); free_value(_b); _res; })`;
                    }
                }
                return `get_var("${expr.slice(1)}")`;
            }
            return `make_string("${expr.replace(/"/g, '\\\\"')}")`;
        };

        const compileCondition = (cond, node) => `is_truthy(${compileExpr(cond, node)})`;

        const compileNodes = (nodes, indent = '    ', isMain = false) => {
            let code = '';
            for (const node of nodes) {
                if (node.type === 'file_marker') {
                    if (node.action === 'start') {
                        currentFile = node.path;
                        code += `${indent}current_file = "${node.path}";\n`;
                    }
                    code += `${indent}// --- ${node.action === 'start' ? 'START' : 'END'} OF FILE: ${node.path} ---\n`;
                    continue;
                }
                code += `${indent}current_line = ${node.lineNum}; current_col = ${node.col || 0};\n`;
                if (node.type === 'assign' || node.type === 'var') {
                    code += `${indent}{ Value v = ${compileExpr(node.value, node)}; set_var("${node.name}", v); free_value(v); }\n`;
                } else if (node.type === 'complex_assign') {
                    if (node.accessor.startsWith('[') && node.accessor.endsWith(']')) {
                        const idxExpr = node.accessor.slice(1, -1);
                        code += `${indent}{ Value _base = get_var("${node.name}"); Value _val = ${compileExpr(node.value, node)}; `;
                        code += `if (_base.type == VAL_ARRAY) { int _idx = value_to_long(${compileExpr(idxExpr, node)}); if (_idx >= 0 && _idx < _base.data.a_val.size) { free_value(_base.data.a_val.elements[_idx]); _base.data.a_val.elements[_idx] = copy_value(_val); } } `;
                        code += `else if (_base.type == VAL_OBJECT) { char _k[256]; value_to_string(${compileExpr(idxExpr, node)}, _k, 256); map_set(_base.data.o_val, _k, _val); } `;
                        code += `set_var("${node.name}", _base); free_value(_base); free_value(_val); }\n`;
                    } else if (node.accessor.startsWith('.')) {
                        const prop = node.accessor.slice(1);
                        code += `${indent}{ Value _base = get_var("${node.name}"); Value _val = ${compileExpr(node.value, node)}; `;
                        code += `if (_base.type == VAL_OBJECT) map_set(_base.data.o_val, "${prop}", _val); `;
                        code += `set_var("${node.name}", _base); free_value(_base); free_value(_val); }\n`;
                    }
                } else if (node.type === 'global') {
                    code += `${indent}set_var("${node.name}", ${compileExpr(node.value, node)});\n`;
                } else if (node.type === 'cmd') {
                    const line = node.line.trim();
                    if (line.startsWith('echo ')) {
                        const argText = line.slice(5).trim();
                        const args = robustTokenize(argText).map(e => compileExpr(e, node));
                        code += `${indent}{\n`;
                        code += `${indent}    Value args[] = {${args.join(', ')}};\n`;
                        code += `${indent}    builtin_echo(args, ${args.length});\n`;
                        args.forEach((arg, i) => {
                            if (arg.includes('(') || arg.includes('add') || arg.includes('get_var') || arg.includes('builtin') || arg.includes('proc_')) {
                                 code += `${indent}    free_value(args[${i}]);\n`;
                            }
                        });
                        code += `${indent}}\n`;
                    } else if (line.startsWith('wait ')) {
                        code += `${indent}{ Value v = ${compileExpr(line.slice(5), node)}; usleep(v.data.i_val * 1000); free_value(v); }\n`;
                    } else if (line.startsWith('[') && line.endsWith(']')) {
                        code += `${indent}free_value(${compileExpr(line, node)});\n`;
                    } else if (line.startsWith('if ')) {
                        const ifMatch = line.match(/^if\s+(.+)\s+then\s+(.+?)(?:\s+else\s+(.+))?$/i);
                        if (ifMatch) {
                            const cond = ifMatch[1].trim();
                            const thenCmd = ifMatch[2].trim();
                            const elseCmd = ifMatch[3] ? ifMatch[3].trim() : null;
                            code += `${indent}if (${compileCondition(cond, node)}) {\n`;
                            code += compileNodes([{ type: 'cmd', line: thenCmd, lineNum: node.lineNum, col: node.col }], indent + '    ', isMain);
                            if (elseCmd) {
                                code += `${indent}} else {\n`;
                                code += compileNodes([{ type: 'cmd', line: elseCmd, lineNum: node.lineNum, col: node.col }], indent + '    ', isMain);
                            }
                            code += `${indent}}\n`;
                        }
                    }
                } else if (node.type === 'var_echo') {
                    code += `${indent}{ Value v = get_var("${node.name}"); char buf[1024]; value_to_string(v, buf, sizeof(buf)); printf("%s\\n", buf); free_value(v); }\n`;
                } else if (node.type === 'if') {
                    code += `${indent}if (${compileCondition(node.condition, node)}) {\n`;
                    code += compileNodes(node.thenNodes, indent + '    ', isMain);
                    if (node.elseNodes && node.elseNodes.length) {
                        code += `${indent}} else {\n`;
                        code += compileNodes(node.elseNodes, indent + '    ', isMain);
                    }
                    code += `${indent}}\n`;
                } else if (node.type === 'while') {
                    code += `${indent}while (${compileCondition(node.condition, node)}) {\n`;
                    code += compileNodes(node.body, indent + '    ', isMain);
                    code += `${indent}}\n`;
                } else if (node.type === 'for') {
                    if (node.rangeExpr.includes('..')) {
                        const [startExpr, endExpr] = node.rangeExpr.split('..');
                        code += `${indent}{\n`;
                        code += `${indent}    Value v_start = ${compileExpr(startExpr, node)};\n`;
                        code += `${indent}    Value v_end = ${compileExpr(endExpr, node)};\n`;
                        code += `${indent}    long start = value_to_long(v_start);\n`;
                        code += `${indent}    long end = value_to_long(v_end);\n`;
                        code += `${indent}    free_value(v_start); free_value(v_end);\n`;
                        code += `${indent}    for (long i = start; i <= end; i++) {\n`;
                        code += `${indent}        Value v_i = make_int(i);\n`;
                        code += `${indent}        set_var("${node.varName}", v_i);\n`;
                        code += `${indent}        free_value(v_i);\n`;
                        code += compileNodes(node.body, indent + '        ', isMain);
                        code += `${indent}    }\n`;
                        code += `${indent}}\n`;
                    }
                } else if (node.type === 'try_catch_block') {
                    code += `${indent}// Try Block\n`;
                    code += compileNodes(node.tryBody, indent, isMain);
                } else if (node.type === 'return') {
                    if (isMain) {
                        code += `${indent}{ Value v = ${compileExpr(node.value, node)}; int ret = (v.type == VAL_INT ? v.data.i_val : 0); free_value(v); cleanup_vars(); return ret; }\n`;
                    } else {
                        code += `${indent}{ Value v = ${compileExpr(node.value, node)}; return v; }\n`;
                    }
                }
            }
            return code;
        };

        for (const p of procs) {
            const cName = getCProcName(p.name);
            output += `\nValue ${cName}(Value* args, int count) {\n`;
            output += `    push_frame("${p.name}", current_file, ${p.lineNum}, ${p.col || 0});\n`;
            if (p.argNames) {
                for (let i = 0; i < p.argNames.length; i++) {
                    const argName = p.argNames[i];
                    output += `    if (count > ${i}) set_var("${argName.startsWith('$') ? argName.slice(1) : argName}", args[${i}]);\n`;
                }
            }
            output += compileNodes(p.body, '    ', false);
            output += `    pop_frame();\n`;
            output += `    return make_none();\n}\n`;
        }

        output += `\nint main() {\n`;
        output += compileNodes(nodes.filter(n => n.type !== 'proc'), '    ', true);
        output += `    cleanup_vars();\n`;
        output += `    return 0;\n}\n`;

        return output;
    };

    return { generateC };
}));
