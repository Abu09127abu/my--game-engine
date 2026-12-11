import type { Project } from "./types";

const DATABASE_NAME = "ironcat-local-projects";
const DATABASE_VERSION = 1;
const PROJECT_STORE = "projects";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(PROJECT_STORE)) {
        database.createObjectStore(PROJECT_STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local project storage."));
    request.onblocked = () => reject(new Error("Project storage is blocked by another open engine tab."));
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(PROJECT_STORE, mode);
    const request = action(transaction.objectStore(PROJECT_STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Local project storage request failed."));
    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error("Local project storage transaction was aborted."));
    };
    transaction.oncomplete = () => database.close();
    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error("Local project storage transaction failed."));
    };
  });
}

export const projectStorage = {
  list: () => withStore<Project[]>("readonly", (store) => store.getAll()),
  get: (id: string) => withStore<Project | undefined>("readonly", (store) => store.get(id)),
  save: async (project: Project) => {
    await withStore<IDBValidKey>("readwrite", (store) => store.put(project));
  },
  remove: async (id: string) => {
    await withStore<undefined>("readwrite", (store) => store.delete(id));
  },
};
