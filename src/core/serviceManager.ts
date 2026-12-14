import { eventBus } from './eventBus';
import { sysLog } from './sysLog';

export type ServiceStatus = 'running' | 'stopped';

export interface ServiceDef {
  id: string;
  name: string;
  description: string;
  autoStart?: boolean;
  onStart?: () => void;
  onStop?: () => void;
}

export interface ServiceRecord extends ServiceDef {
  status: ServiceStatus;
  startedAt: number | null;
}

class ServiceManager {
  private services = new Map<string, ServiceRecord>();

  register(def: ServiceDef): void {
    const existing = this.services.get(def.id);
    const record: ServiceRecord = {
      ...def,
      status: existing?.status ?? 'stopped',
      startedAt: existing?.startedAt ?? null,
    };
    this.services.set(def.id, record);
    if (def.autoStart && record.status === 'stopped') {
      this.start(def.id);
    }
  }

  start(id: string): boolean {
    const svc = this.services.get(id);
    if (!svc) return false;
    if (svc.status === 'running') return true;
    svc.status = 'running';
    svc.startedAt = Date.now();
    svc.onStart?.();
    sysLog.info(`ServiceManager: Started "${svc.name}"`);
    eventBus.publish('service:changed', { id, status: svc.status });
    return true;
  }

  stop(id: string): boolean {
    const svc = this.services.get(id);
    if (!svc) return false;
    if (svc.status === 'stopped') return true;
    svc.status = 'stopped';
    svc.startedAt = null;
    svc.onStop?.();
    sysLog.warn(`ServiceManager: Stopped "${svc.name}"`);
    eventBus.publish('service:changed', { id, status: svc.status });
    return true;
  }

  restart(id: string): boolean {
    this.stop(id);
    return this.start(id);
  }

  get(id: string): ServiceRecord | undefined {
    return this.services.get(id);
  }

  list(): ServiceRecord[] {
    return Array.from(this.services.values());
  }
}

export const serviceManager = new ServiceManager();
