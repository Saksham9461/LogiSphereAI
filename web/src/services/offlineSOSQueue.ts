// ==============================================================================
// LogiSphere AI — Durable Offline SOS Queue (Web)
// Symmetrical with App/src/services/offlineSOSQueue.ts
// Scoped strictly to authenticated driverId in localStorage
// ==============================================================================

export const WEB_SOS_QUEUE_STORAGE_KEY = '@logisphere_pending_sos_queue_v1';

export type QueueItemStatus = 'PENDING_SYNC' | 'SYNCING';

export interface QueuedSOSPayload {
  clientRequestId: string;
  userId?: string;
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  capturedAt: string | null;
  locationStatus: 'PRECISE' | 'LAST_KNOWN' | 'UNAVAILABLE';
  tripId?: string | null;
  vehicleId?: string | null;
  message?: string;
  createdAt: string;
}

export interface QueuedSOSRequest {
  clientRequestId: string;
  driverId: string;
  payload: QueuedSOSPayload;
  createdAt: string;
  retryCount: number;
  lastAttemptAt?: string | null;
  lastError?: string | null;
  status: QueueItemStatus;
}

type QueueListener = (queue: QueuedSOSRequest[]) => void;

function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
    if (typeof globalThis !== 'undefined' && (globalThis as any).localStorage) {
      return (globalThis as any).localStorage as Storage;
    }
  } catch {
    // ignore
  }
  return null;
}

class OfflineSOSQueueService {
  private memoryCache: QueuedSOSRequest[] | null = null;
  private listeners: Set<QueueListener> = new Set();

  public getQueue(): QueuedSOSRequest[] {
    if (this.memoryCache !== null) {
      return [...this.memoryCache];
    }

    const storage = getStorage();
    if (!storage) {
      this.memoryCache = [];
      return [];
    }

    try {
      const raw = storage.getItem(WEB_SOS_QUEUE_STORAGE_KEY);
      if (!raw) {
        this.memoryCache = [];
        return [];
      }

      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        this.memoryCache = [];
        return [];
      }

      const validItems: QueuedSOSRequest[] = [];
      for (const item of parsed) {
        if (
          item &&
          typeof item === 'object' &&
          typeof item.clientRequestId === 'string' &&
          item.clientRequestId.trim().length > 0 &&
          typeof item.driverId === 'string' &&
          item.payload &&
          typeof item.payload === 'object'
        ) {
          validItems.push({
            clientRequestId: item.clientRequestId,
            driverId: item.driverId,
            payload: {
              clientRequestId: item.clientRequestId,
              userId: item.payload.userId,
              latitude: item.payload.latitude ?? null,
              longitude: item.payload.longitude ?? null,
              accuracy: item.payload.accuracy ?? null,
              capturedAt: item.payload.capturedAt ?? null,
              locationStatus: item.payload.locationStatus || 'UNAVAILABLE',
              tripId: item.payload.tripId ?? null,
              vehicleId: item.payload.vehicleId ?? null,
              message: item.payload.message || 'EMERGENCY SOS: Driver triggered emergency alert',
              createdAt: item.payload.createdAt || item.createdAt || new Date().toISOString(),
            },
            createdAt: item.createdAt || new Date().toISOString(),
            retryCount: typeof item.retryCount === 'number' ? item.retryCount : 0,
            lastAttemptAt: item.lastAttemptAt ?? null,
            lastError: item.lastError ?? null,
            status: item.status === 'SYNCING' ? 'PENDING_SYNC' : item.status || 'PENDING_SYNC',
          });
        }
      }

      this.memoryCache = validItems;
      return [...validItems];
    } catch {
      this.memoryCache = [];
      return [];
    }
  }

  public getDriverQueue(driverId: string): QueuedSOSRequest[] {
    if (!driverId) return [];
    const normDriver = String(driverId).toLowerCase();
    return this.getQueue().filter((item) => String(item.driverId).toLowerCase() === normDriver);
  }

  public enqueue(request: QueuedSOSRequest): void {
    if (!request || !request.clientRequestId || !request.driverId) {
      throw new Error('Invalid QueuedSOSRequest: clientRequestId and driverId are required');
    }

    const current = this.getQueue();
    const exists = current.some((item) => item.clientRequestId === request.clientRequestId);
    if (exists) return;

    this.persistQueue([...current, request]);
  }

  public dequeue(clientRequestId: string): void {
    if (!clientRequestId) return;
    const nextQueue = this.getQueue().filter((item) => item.clientRequestId !== clientRequestId);
    this.persistQueue(nextQueue);
  }

  public updateQueueItem(
    clientRequestId: string,
    patch: Partial<Pick<QueuedSOSRequest, 'retryCount' | 'lastAttemptAt' | 'lastError' | 'status'>>
  ): void {
    const nextQueue = this.getQueue().map((item) =>
      item.clientRequestId === clientRequestId ? { ...item, ...patch } : item
    );
    this.persistQueue(nextQueue);
  }

  public subscribeQueue(listener: QueueListener): () => void {
    this.listeners.add(listener);
    listener(this.getQueue());
    return () => this.listeners.delete(listener);
  }

  public resetMemoryCache(): void {
    this.memoryCache = null;
  }

  private persistQueue(queue: QueuedSOSRequest[]): void {
    this.memoryCache = [...queue];
    const storage = getStorage();
    if (storage) {
      try {
        storage.setItem(WEB_SOS_QUEUE_STORAGE_KEY, JSON.stringify(queue));
      } catch {
        // ignore quota errors
      }
    }
    this.listeners.forEach((listener) => {
      try {
        listener([...queue]);
      } catch {
        // ignore listener errors
      }
    });
  }
}

export const offlineSOSQueue = new OfflineSOSQueueService();
