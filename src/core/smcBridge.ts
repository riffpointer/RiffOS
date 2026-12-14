import { sysLog } from './sysLog';

// Load SMC UMD modules in dependency order
import '../../smc/src/constants.js';
import '../../smc/src/utils.js';
import '../../smc/src/math.js';
import '../../smc/src/string.js';
import '../../smc/src/collections.js';
import '../../smc/src/compiler.js';
import '../../smc/src/parser.js';
import '../../smc/src/interpreter.js';
import '../../smc/src/main.js';

export type SmcBuiltinFn = (args: unknown[], context: unknown) => unknown | Promise<unknown>;

class SmcBuiltinsRegistry {
  private procedures = new Map<string, SmcBuiltinFn>();
  private metadata = new Map<string, Record<string, unknown>>();

  register(name: string, fn: SmcBuiltinFn, meta: Record<string, unknown> = {}): void {
    const lower = name.toLowerCase();
    this.procedures.set(lower, fn);
    this.metadata.set(lower, meta);
    sysLog.debug(`SmcBuiltins: Registered "${name}"`);
  }

  setMeta(name: string, meta: Record<string, unknown>): void {
    this.metadata.set(name.toLowerCase(), meta);
  }

  getAll(): Record<string, SmcBuiltinFn> {
    const obj: Record<string, SmcBuiltinFn> = {};
    this.procedures.forEach((fn, key) => {
      obj[key] = fn;
    });
    return obj;
  }

  getMeta(name: string): Record<string, unknown> {
    return this.metadata.get(name.toLowerCase()) ?? {};
  }
}

export const smcBuiltins = new SmcBuiltinsRegistry();

interface SmcGlobalWindow {
  SmcInterpreter?: {
    runScript: (content: string, hooks?: Record<string, unknown>, state?: unknown) => Promise<unknown>;
    compileToC: (content: string, hooks?: Record<string, unknown>) => unknown;
  };
  SmcMathBuiltins?: { MATH_BUILTINS?: Record<string, SmcBuiltinFn> };
  SmcStringBuiltins?: { STRING_BUILTINS?: Record<string, SmcBuiltinFn> };
  SmcCollectionsBuiltins?: { COLLECTIONS_BUILTINS?: Record<string, SmcBuiltinFn> };
}

const w = window as unknown as SmcGlobalWindow;

export const SmcInterpreter = w.SmcInterpreter!;
export const MATH_BUILTINS = w.SmcMathBuiltins?.MATH_BUILTINS ?? {};
export const STRING_BUILTINS = w.SmcStringBuiltins?.STRING_BUILTINS ?? {};
export const COLLECTIONS_BUILTINS = w.SmcCollectionsBuiltins?.COLLECTIONS_BUILTINS ?? {};
