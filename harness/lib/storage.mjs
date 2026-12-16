// Persistent stand-ins for the browser storage APIs the PaperOS plugin uses:
// localStorage, a small IndexedDB subset, and navigator.locks.
import fs from 'node:fs';
import path from 'node:path';
import v8 from 'node:v8';

function atomicWrite(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}

// localStorage backed by one JSON file. Reloads when another process (a second
// agent session) has written the file since our last read.
export function createLocalStorage(file) {
  let cache = new Map(), mtime = -1;
  const sync = () => {
    let st;
    try { st = fs.statSync(file); } catch { if (mtime !== -1) { cache = new Map(); mtime = -1; } return; }
    if (st.mtimeMs === mtime) return;
    try { cache = new Map(Object.entries(JSON.parse(fs.readFileSync(file, 'utf8')))); } catch { cache = new Map(); }
    mtime = st.mtimeMs;
  };
  const flush = () => {
    atomicWrite(file, JSON.stringify(Object.fromEntries(cache)));
    mtime = fs.statSync(file).mtimeMs;
  };
  const api = {
    getItem(k) { sync(); const v = cache.get(String(k)); return v === undefined ? null : v; },
    setItem(k, v) { sync(); cache.set(String(k), String(v)); flush(); },
    removeItem(k) { sync(); if (cache.delete(String(k))) flush(); },
    clear() { cache = new Map(); flush(); },
    key(i) { sync(); return [...cache.keys()][i] ?? null; },
    get length() { sync(); return cache.size; },
  };
  // Object.keys(localStorage) must list the stored keys, as in a browser.
  return new Proxy(api, {
    ownKeys() { sync(); return [...cache.keys()]; },
    getOwnPropertyDescriptor(_, k) {
      sync();
      return cache.has(k) ? { value: cache.get(k), enumerable: true, configurable: true, writable: true } : undefined;
    },
    has(t, k) { sync(); return k in t || cache.has(k); },
    get(t, k) { if (k in t) return Reflect.get(t, k); sync(); return cache.get(k); },
    set(t, k, v) { t.setItem(k, v); return true; },
    deleteProperty(t, k) { t.removeItem(k); return true; },
  });
}

// In-process named mutex, matching navigator.locks.request(name, [options], fn).
export function createLocks() {
  const tails = new Map();
  return {
    request(name, a, b) {
      const fn = typeof a === 'function' ? a : b;
      const prev = tails.get(name) || Promise.resolve();
      const run = prev.then(() => fn({ name }));
      const tail = run.catch(() => {});
      tails.set(name, tail);
      tail.then(() => { if (tails.get(name) === tail) tails.delete(name); });
      return run;
    },
  };
}

// The IndexedDB subset PaperOS uses: open/onupgradeneeded/createObjectStore,
// single-store transactions with get/put/delete, oncomplete/onabort, abort().
// Each object store is persisted as one v8-serialized Map file.
export function createIndexedDB(dir) {
  const later = (fn) => setImmediate(fn);
  const storeFile = (db, store) => path.join(dir, encodeURIComponent(db), encodeURIComponent(store) + '.bin');
  const metaFile = (db) => path.join(dir, encodeURIComponent(db), 'meta.json');
  const load = (db, store) => { try { return v8.deserialize(fs.readFileSync(storeFile(db, store))); } catch { return new Map(); } };

  class Request {
    constructor() { this.result = undefined; this.error = null; this.onsuccess = null; this.onerror = null; this.onupgradeneeded = null; }
  }

  class Transaction {
    constructor(db, names) {
      this.db = db; this.error = null; this.oncomplete = null; this.onabort = null; this.onerror = null;
      this._names = names; this._pending = 0; this._done = false; this._aborted = false;
      this._data = new Map(names.map((n) => [n, load(db.name, n)]));
      this._dirty = new Set();
      later(() => this._maybeFinish());
    }
    objectStore(name) {
      if (!this._data.has(name)) throw Object.assign(new Error('NotFoundError: ' + name), { name: 'NotFoundError' });
      const tx = this, map = () => tx._data.get(name);
      const op = (fn, write) => {
        const req = new Request();
        tx._pending++;
        later(() => {
          if (tx._aborted) { tx._pending--; return; }
          try { req.result = fn(); if (write) tx._dirty.add(name); req.onsuccess?.({ target: req }); }
          catch (e) { req.error = e; req.onerror?.({ target: req }); }
          tx._pending--;
          later(() => tx._maybeFinish());
        });
        return req;
      };
      return {
        get: (k) => op(() => structuredClone(map().get(k)), false),
        put: (v, k) => op(() => { map().set(k, structuredClone(v)); return k; }, true),
        add: (v, k) => op(() => { if (map().has(k)) throw new Error('ConstraintError'); map().set(k, structuredClone(v)); return k; }, true),
        delete: (k) => op(() => { map().delete(k); }, true),
        clear: () => op(() => { map().clear(); }, true),
        getAllKeys: () => op(() => [...map().keys()], false),
        getAll: () => op(() => [...map().values()].map((v) => structuredClone(v)), false),
      };
    }
    abort() {
      if (this._done) return;
      this._done = this._aborted = true;
      this.error = this.error || Object.assign(new Error('AbortError'), { name: 'AbortError' });
      later(() => this.onabort?.({ target: this }));
    }
    _maybeFinish() {
      if (this._done || this._pending) return;
      this._done = true;
      try {
        for (const n of this._dirty) atomicWrite(storeFile(this.db.name, n), v8.serialize(this._data.get(n)));
      } catch (e) {
        this.error = e; this._aborted = true;
        return this.onabort?.({ target: this });
      }
      this.oncomplete?.({ target: this });
    }
  }

  class Database {
    constructor(name, meta) { this.name = name; this._meta = meta; }
    get objectStoreNames() { const s = this._meta.stores; return Object.assign([...s], { contains: (n) => s.includes(n) }); }
    createObjectStore(n) {
      if (!this._meta.stores.includes(n)) this._meta.stores.push(n);
      atomicWrite(metaFile(this.name), JSON.stringify(this._meta));
      return {};
    }
    transaction(names, _mode) { return new Transaction(this, [].concat(names)); }
    close() {}
  }

  return {
    open(name, version = 1) {
      const req = new Request();
      later(() => {
        let meta;
        try { meta = JSON.parse(fs.readFileSync(metaFile(name), 'utf8')); } catch { meta = { version: 0, stores: [] }; }
        const db = new Database(name, meta);
        req.result = db;
        if (version > meta.version) {
          meta.version = version;
          try { req.onupgradeneeded?.({ target: req, oldVersion: 0, newVersion: version }); }
          catch (e) { req.error = e; return req.onerror?.({ target: req }); }
          atomicWrite(metaFile(name), JSON.stringify(meta));
        }
        req.onsuccess?.({ target: req });
      });
      return req;
    },
  };
}

// Implement only the revision queries used by history-core.js. Each snapshot
// has its own file so a new revision never rewrites a previous one.
export function createArchive(home) {
  const dir = path.join(home, 'revisions');
  const files = path.join(home, 'attachments');
  fs.mkdirSync(dir, { recursive: true });
  fs.mkdirSync(files, { recursive: true });
  const indexes = () => fs.readdirSync(dir).filter(f => /^\d+\.json$/.test(f))
    .map(f => Number.parseInt(f, 10)).sort((a, b) => b - a);
  const get = seq => JSON.parse(fs.readFileSync(path.join(dir, seq + '.json'), 'utf8'));
  return async ({ op, sql = '', params = [], path: name, content }) => {
    if (op === 'open' || op === 'db.open') return { ok: true };
    if (op === 'read' || op === 'write') {
      if (!/^attachments\/[a-f0-9-]{36}\.bin$/i.test(name)) throw Error('附件编号无效');
      const file = path.join(files, path.basename(name));
      if (op === 'read') return { ok: true, content: fs.readFileSync(file, 'base64') };
      atomicWrite(file, Buffer.from(content, 'base64'));
      return { ok: true };
    }
    const ids = indexes();
    if (op === 'db.check') return { ok: true, healthy: ids.every(id => get(id).seq === id) };
    if (op !== 'db.exec') throw Error('不支持的存储操作');
    let rows = [];
    if (sql.startsWith('INSERT INTO revisions')) {
      const seq = (ids[0] || 0) + 1;
      const [stamp, label, payload] = params;
      const tmp = path.join(dir, seq + '.' + process.pid + '.tmp');
      atomicWrite(tmp, JSON.stringify({ seq, stamp, label, payload }));
      try { fs.linkSync(tmp, path.join(dir, seq + '.json')); }
      finally { fs.unlinkSync(tmp); }
    } else if (sql.startsWith('SELECT * FROM revisions ORDER BY')) rows = ids.slice(0, 1).map(get);
    else if (sql.startsWith('SELECT * FROM revisions WHERE seq=?')) rows = ids.filter(id => id === params[0]).map(get);
    else if (sql.startsWith('SELECT seq,stamp,label FROM revisions WHERE seq <')) {
      rows = ids.filter(id => id < params[0]).slice(0, 30).map(get).map(({ seq, stamp, label }) => ({ seq, stamp, label }));
    } else if (!sql.startsWith('CREATE TABLE IF NOT EXISTS revisions')) throw Error('不支持的版本查询');
    return { ok: true, rows };
  };
}
