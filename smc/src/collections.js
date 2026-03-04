/**
 * SMC Collections Builtins (Arrays and Objects)
 */
(function (root, factory) {
    if (typeof define === 'function' && define.amd) {
        define([], factory);
    } else if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.SmcCollectionsBuiltins = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    const getVal = (v) => (v && typeof v === 'object' && v.value !== undefined && v.__tag) ? v.value : v;
    const getSmcType = (val) => {
        if (val === null) return "none";
        if (typeof val === 'object' && val.__tag) {
            if (val.__tag === 'array') return "array";
            if (val.__tag === 'object') return "object";
            return val.__tag;
        }
        if (typeof val === 'number') return "int";
        return typeof val;
    };

    const COLLECTIONS_BUILTINS = {
        push: (args) => {
            const arr = args[0];
            const val = args[1];
            if (arr && typeof arr === 'object' && arr.__tag === 'array') {
                arr.value.push(val);
                return null;
            }
            throw new Error(`Type Error: push expects an array, got ${getSmcType(arr)}`);
        },
        pop: (args) => {
            const arr = args[0];
            if (arr && typeof arr === 'object' && arr.__tag === 'array') {
                return arr.value.pop() ?? null;
            }
            throw new Error(`Type Error: pop expects an array, got ${getSmcType(arr)}`);
        },
        insert: (args) => {
            const arr = args[0];
            const idx = getVal(args[1]);
            const val = args[2];
            if (arr && typeof arr === 'object' && arr.__tag === 'array') {
                arr.value.splice(parseInt(idx), 0, val);
                return null;
            }
            throw new Error(`Type Error: insert expects an array, got ${getSmcType(arr)}`);
        },
        remove_at: (args) => {
            const arr = args[0];
            const idx = getVal(args[1]);
            if (arr && typeof arr === 'object' && arr.__tag === 'array') {
                return arr.value.splice(parseInt(idx), 1)[0] ?? null;
            }
            throw new Error(`Type Error: remove_at expects an array, got ${getSmcType(arr)}`);
        },
        slice: (args) => {
            const arr = args[0];
            const start = getVal(args[1]);
            const end = getVal(args[2]);
            if (arr && typeof arr === 'object' && arr.__tag === 'array') {
                return { __tag: 'array', value: arr.value.slice(parseInt(start), end !== undefined ? parseInt(end) : undefined) };
            }
            throw new Error(`Type Error: slice expects an array, got ${getSmcType(arr)}`);
        },
        contains: (args) => {
            const arr = args[0];
            const val = getVal(args[1]);
            if (arr && typeof arr === 'object' && arr.__tag === 'array') {
                return arr.value.some(el => {
                    const elVal = getVal(el);
                    // Deep compare for primitives
                    return elVal === val;
                });
            }
            throw new Error(`Type Error: contains expects an array, got ${getSmcType(arr)}`);
        },
        keys: (args) => {
            const obj = args[0];
            if (obj && typeof obj === 'object' && obj.__tag === 'object') {
                return { __tag: 'array', value: Object.keys(obj.value).map(k => ({ __tag: 'string', value: k })) };
            }
            throw new Error(`Type Error: keys expects an object, got ${getSmcType(obj)}`);
        },
        values: (args) => {
            const obj = args[0];
            if (obj && typeof obj === 'object' && obj.__tag === 'object') {
                return { __tag: 'array', value: Object.values(obj.value) };
            }
            throw new Error(`Type Error: values expects an object, got ${getSmcType(obj)}`);
        },
        has_key: (args) => {
            const obj = args[0];
            const key = getVal(args[1]);
            if (obj && typeof obj === 'object' && obj.__tag === 'object') {
                return Object.prototype.hasOwnProperty.call(obj.value, String(key));
            }
            throw new Error(`Type Error: has_key expects an object, got ${getSmcType(obj)}`);
        },
        remove_key: (args) => {
            const obj = args[0];
            const key = getVal(args[1]);
            if (obj && typeof obj === 'object' && obj.__tag === 'object') {
                delete obj.value[String(key)];
                return null;
            }
            throw new Error(`Type Error: remove_key expects an object, got ${getSmcType(obj)}`);
        },
        merge: (args) => {
            const obj1 = args[0];
            const obj2 = args[1];
            if (obj1 && typeof obj1 === 'object' && obj1.__tag === 'object' && obj2 && typeof obj2 === 'object' && obj2.__tag === 'object') {
                return { __tag: 'object', value: Object.assign({}, obj1.value, obj2.value) };
            }
            throw new Error(`Type Error: merge expects two objects`);
        }
    };

    if (typeof SmcBuiltins !== 'undefined') {
        SmcBuiltins.setMeta('push', { args: [{ name: 'arr', required: true, type: 'array' }, { name: 'val', required: true }] });
        SmcBuiltins.setMeta('pop', { args: [{ name: 'arr', required: true, type: 'array' }] });
        SmcBuiltins.setMeta('insert', { args: [{ name: 'arr', required: true, type: 'array' }, { name: 'idx', required: true, type: 'int' }, { name: 'val', required: true }] });
        SmcBuiltins.setMeta('remove_at', { args: [{ name: 'arr', required: true, type: 'array' }, { name: 'idx', required: true, type: 'int' }] });
        SmcBuiltins.setMeta('slice', { args: [{ name: 'arr', required: true, type: 'array' }, { name: 'start', required: true, type: 'int' }, { name: 'end', type: 'int' }] });
        SmcBuiltins.setMeta('contains', { args: [{ name: 'arr', required: true, type: 'array' }, { name: 'val', required: true }] });
        SmcBuiltins.setMeta('keys', { args: [{ name: 'obj', required: true, type: 'object' }] });
        SmcBuiltins.setMeta('values', { args: [{ name: 'obj', required: true, type: 'object' }] });
        SmcBuiltins.setMeta('has_key', { args: [{ name: 'obj', required: true, type: 'object' }, { name: 'key', required: true, type: 'string' }] });
        SmcBuiltins.setMeta('remove_key', { args: [{ name: 'obj', required: true, type: 'object' }, { name: 'key', required: true, type: 'string' }] });
        SmcBuiltins.setMeta('merge', { args: [{ name: 'obj1', required: true, type: 'object' }, { name: 'obj2', required: true, type: 'object' }] });
    }

    return { COLLECTIONS_BUILTINS };
}));
