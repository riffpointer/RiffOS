export type LogSeverity = 'info' | 'warn' | 'error' | 'debug';

export interface LogEntry {
  id: number;
  timestamp: string;
  severity: LogSeverity;
  message: string;
}

type LogListener = (logs: readonly LogEntry[]) => void;

const MAX_LOGS = 500;

class SysLogService {
  private logs: LogEntry[] = [];
  private listeners = new Set<LogListener>();
  private nextId = 1;

  log(severity: LogSeverity, message: string): void {
    const entry: LogEntry = {
      id: this.nextId++,
      timestamp: new Date().toLocaleTimeString([], { hour12: false }),
      severity,
      message,
    };
    this.logs.push(entry);
    if (this.logs.length > MAX_LOGS) {
      this.logs.shift();
    }
    for (const cb of this.listeners) cb(this.logs);
  }

  info(msg: string): void { this.log('info', msg); }
  warn(msg: string): void { this.log('warn', msg); }
  error(msg: string): void { this.log('error', msg); }
  debug(msg: string): void { this.log('debug', msg); }

  getAll(): readonly LogEntry[] {
    return this.logs;
  }

  clear(): void {
    this.logs = [];
    for (const cb of this.listeners) cb(this.logs);
  }

  subscribe(cb: LogListener): () => void {
    this.listeners.add(cb);
    cb(this.logs);
    return () => this.listeners.delete(cb);
  }
}

export const sysLog = new SysLogService();
