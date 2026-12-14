import { eventBus } from './eventBus';
import { serviceManager } from './serviceManager';

export interface NotificationAction {
  label: string;
  onClick?: () => void;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  app?: string;
  timestamp: number;
  actions?: NotificationAction[];
}

class NotificationService {
  private items: NotificationItem[] = [];
  private toasts: NotificationItem[] = [];
  private nextId = 1;

  constructor() {
    serviceManager.register({
      id: 'NotificationService',
      name: 'Notification Service',
      description: 'Manages system notifications and floating toasts.',
      autoStart: true,
    });
  }

  isEnabled(): boolean {
    return serviceManager.get('NotificationService')?.status === 'running';
  }

  notify(opts: { title: string; message: string; app?: string; actions?: NotificationAction[] }): NotificationItem | null {
    if (!this.isEnabled()) return null;
    const item: NotificationItem = {
      id: `notif-${this.nextId++}`,
      title: opts.title,
      message: opts.message,
      app: opts.app ?? 'RiffOS',
      timestamp: Date.now(),
      actions: opts.actions,
    };
    this.items.unshift(item);
    this.toasts.unshift(item);
    eventBus.publish('notifications:updated', { items: this.items, toasts: this.toasts });

    setTimeout(() => {
      this.dismissToast(item.id);
    }, 5500);

    return item;
  }

  dismissToast(id: string): void {
    const idx = this.toasts.findIndex((t) => t.id === id);
    if (idx !== -1) {
      this.toasts.splice(idx, 1);
      eventBus.publish('notifications:updated', { items: this.items, toasts: this.toasts });
    }
  }

  dismiss(id: string): void {
    this.items = this.items.filter((i) => i.id !== id);
    this.toasts = this.toasts.filter((t) => t.id !== id);
    eventBus.publish('notifications:updated', { items: this.items, toasts: this.toasts });
  }

  clearAll(ids = this.items.map(item => item.id)): void {
    const removed = new Set(ids);
    this.items = this.items.filter(item => !removed.has(item.id));
    this.toasts = this.toasts.filter(item => !removed.has(item.id));
    eventBus.publish('notifications:updated', { items: this.items, toasts: this.toasts });
  }

  list(): readonly NotificationItem[] {
    return this.items;
  }

  listToasts(): readonly NotificationItem[] {
    return this.toasts;
  }
}

export const notificationService = new NotificationService();
