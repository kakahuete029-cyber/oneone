export interface SaveEnvelope<T> {
  formatVersion: number;
  savedAt: number;
  data: T;
}

export type Migration = (data: unknown) => unknown;

export class SaveRepository<T> {
  private dbPromise?: Promise<IDBDatabase>;

  constructor(
    private databaseName: string,
    private currentVersion: number,
    private migrations: Record<number, Migration>,
    private validate: (data: unknown) => data is T
  ) {}

  private open(): Promise<IDBDatabase> {
    if (this.dbPromise) {
      return this.dbPromise;
    }

    this.dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(this.databaseName, 1);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('saves')) {
          db.createObjectStore('saves');
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          this.dbPromise = undefined;
        };
        resolve(db);
      };

      request.onerror = () => {
        this.dbPromise = undefined;
        reject(request.error);
      };

      request.onblocked = () => {
        this.dbPromise = undefined;
        reject(new Error('La base de datos está bloqueada.'));
      };
    });

    return this.dbPromise;
  }

  async save(slot: string, data: T): Promise<void> {
    if (!this.validate(data)) {
      throw new Error('El estado de la partida no es válido.');
    }

    const snapshot = structuredClone(data);
    const db = await this.open();

    const envelope: SaveEnvelope<T> = {
      formatVersion: this.currentVersion,
      savedAt: Date.now(),
      data: snapshot,
    };

    return new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('saves', 'readwrite');
      const store = transaction.objectStore('saves');
      const previous = store.get(`slot:${slot}`);

      previous.onsuccess = () => {
        try {
          if (previous.result !== undefined) {
            const old = previous.result;
            if (Number.isInteger(old.formatVersion) && old.formatVersion > this.currentVersion) {
              transaction.abort();
              return;
            }
            if (old.formatVersion === this.currentVersion && this.validate(old.data)) {
              store.put(old, `backup:${slot}`);
            } else if (
              Number.isInteger(old.formatVersion) &&
              old.formatVersion < this.currentVersion
            ) {
              store.put(old, `legacy:${slot}:${old.formatVersion}`);
            }
          }
          store.put(envelope, `slot:${slot}`);
        } catch (error) {
          transaction.abort();
          reject(error);
        }
      };

      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('Error de escritura.'));
      transaction.onabort = () =>
        reject(transaction.error ?? new Error('Guardado cancelado para proteger la partida.'));
    });
  }

  private async read(key: string): Promise<SaveEnvelope<unknown> | null> {
    const db = await this.open();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction('saves', 'readonly');
      const request = transaction.objectStore('saves').get(key);
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => reject(request.error);
    });
  }

  private migrate(envelope: SaveEnvelope<unknown>): T {
    let version = envelope.formatVersion;
    let data = structuredClone(envelope.data);

    if (!Number.isInteger(version) || version < 1) {
      throw new Error('Versión de partida incorrecta.');
    }
    if (version > this.currentVersion) {
      throw new Error('La partida pertenece a una versión posterior.');
    }

    while (version < this.currentVersion) {
      const migration = this.migrations[version];
      if (!migration) {
        throw new Error(`Falta la migración desde la versión ${version}.`);
      }
      data = migration(data);
      version++;
    }

    if (!this.validate(data)) {
      throw new Error('Los datos guardados no superan la validación.');
    }

    return data;
  }

  async load(slot: string): Promise<T | null> {
    const envelope = await this.read(`slot:${slot}`);
    if (!envelope) return null;
    return this.migrate(envelope);
  }

  async recover(slot: string): Promise<T | null> {
    const backup = await this.read(`backup:${slot}`);
    if (!backup) return null;
    return this.migrate(backup);
  }

  async loadLegacy(slot: string, version: number): Promise<T | null> {
    const envelope = await this.read(`legacy:${slot}:${version}`);
    if (!envelope) return null;
    return this.migrate(envelope);
  }

  async exportSave(slot: string): Promise<Blob> {
    const envelope = await this.read(`slot:${slot}`);
    if (!envelope) {
      throw new Error('La partida no existe.');
    }
    return new Blob([JSON.stringify(envelope)], { type: 'application/json' });
  }

  async importSave(slot: string, file: File): Promise<void> {
    const text = await file.text();
    const imported = JSON.parse(text) as SaveEnvelope<unknown>;
    const migrated = this.migrate(imported);
    await this.save(slot, migrated);
  }

  async listSlots(): Promise<Array<{ slot: string; savedAt: number; formatVersion: number; data: T }>> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('saves', 'readonly');
      const store = transaction.objectStore('saves');
      const keysReq = store.getAllKeys();
      keysReq.onerror = () => reject(keysReq.error);
      keysReq.onsuccess = () => {
        const slotKeys = (keysReq.result as string[]).filter((k) => typeof k === 'string' && k.startsWith('slot:'));
        if (slotKeys.length === 0) {
          resolve([]);
          return;
        }
        const results: Array<{ slot: string; savedAt: number; formatVersion: number; data: T }> = [];
        let pending = slotKeys.length;
        for (const fullKey of slotKeys) {
          const getReq = store.get(fullKey);
          getReq.onsuccess = () => {
            const env = getReq.result as SaveEnvelope<unknown> | undefined;
            if (env) {
              try {
                const migrated = this.migrate(env);
                results.push({
                  slot: fullKey.slice('slot:'.length),
                  savedAt: env.savedAt,
                  formatVersion: env.formatVersion,
                  data: migrated,
                });
              } catch {
                // Ignore corrupted slot when listing, recoverable via backup
              }
            }
            pending--;
            if (pending === 0) {
              resolve(results.sort((a, b) => b.savedAt - a.savedAt));
            }
          };
          getReq.onerror = () => {
            pending--;
            if (pending === 0) {
              resolve(results.sort((a, b) => b.savedAt - a.savedAt));
            }
          };
        }
      };
    });
  }

  async deleteSlot(slot: string): Promise<void> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('saves', 'readwrite');
      const store = transaction.objectStore('saves');
      store.delete(`slot:${slot}`);
      store.delete(`backup:${slot}`);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  }

  async hasBackup(slot: string): Promise<boolean> {
    const backup = await this.read(`backup:${slot}`);
    return Boolean(backup);
  }
}
