type Callback<T = unknown> = (data: T) => void;

class EventBus {
  private listeners = new Map<string, Set<Callback<any>>>();

  subscribe<T = unknown>(event: string, cb: Callback<T>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(cb);
    return () => this.unsubscribe(event, cb);
  }

  unsubscribe<T = unknown>(event: string, cb: Callback<T>): void {
    const set = this.listeners.get(event);
    if (!set) return;
    set.delete(cb);
    if (set.size === 0) this.listeners.delete(event);
  }

  publish<T = unknown>(event: string, data?: T): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const cb of [...set]) {
      try {
        cb(data);
      } catch (err) {
        console.error(`EventBus error on "${event}":`, err);
      }
    }
  }
}

export const eventBus = new EventBus();
