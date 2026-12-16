// Project-scoped binary Knowledge Base storage (IndexedDB: paperos.projectkb.v1)
// Stores user-imported thesis materials locally per project and bridges selected files into batch writing.
window.paperProjectKB = (() => {
  const DB_NAME = 'paperos.projectkb.v1';
  const STORE = 'blobs';
  const MAX_BYTES = 30 * 1024 * 1024;
  const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|bib|tex|py|r|js|ts|sql|html|xml|ya?ml|log)$/i;
  const attachedByProject = new Map(); // projectTitle -> Set<fileId>
  let dbPromise = null;

  function openDB() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        if (!globalThis.indexedDB) return reject(Error('本机文件库暂不可用'));
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || Error('打开项目文件库失败'));
      });
    }
    return dbPromise;
  }

  async function tx(mode, fn) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const store = t.objectStore(STORE);
      let req;
      try { req = fn(store); } catch (e) { reject(e); return; }
      t.oncomplete = () => resolve(req ? req.result : undefined);
      t.onabort = () => reject(t.error || Error('写入项目文件库失败'));
      t.onerror = () => reject(t.error || Error('读取项目文件库失败'));
    });
  }

  async function sha256(buf) {
    const dig = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(dig), b => b.toString(16).padStart(2, '0')).join('');
  }

  async function extractExcerpt(file, buf) {
    if (/\.(docx?|pptx?|xlsx?|pdf|zip|png|jpe?g|webp|gif)$/i.test(file.name)) return '';
    const isText = TEXT_EXT.test(file.name) || (file.type && /^text\/|application\/(json|xml)/i.test(file.type));
    if (!isText) return '';
    try {
      const slice = buf.slice(0, 65536);
      const text = new TextDecoder('utf-8', { fatal: false }).decode(slice);
      return text.replace(/\u0000/g, '').trim().slice(0, 4000);
    } catch {
      return '';
    }
  }

  async function putFile(file) {
    if (!file || !file.size) throw Error((file?.name || '文件') + ' 为空');
    if (file.size > MAX_BYTES) throw Error(file.name + ' 超过 30 MiB 限制');
    const bytes = await file.arrayBuffer();
    const hash = await sha256(bytes);
    const excerpt = await extractExcerpt(file, bytes);
    const id = crypto.randomUUID();
    await rpc('archivePut',{fileId:id,content:await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.onerror=()=>reject(Error('文件读取失败'));r.readAsDataURL(file)})});await tx('readwrite', s => s.put({ bytes, name: file.name, type: file.type || 'application/octet-stream', sha256: hash }, id));
    return { id, name: file.name, size: file.size, mime: file.type || 'application/octet-stream', sha256: hash, excerpt, archived: true, hasBlob: true, addedAt: new Date().toISOString() };
  }

  async function getBlob(id) {
    const hit=await tx('readonly',s=>s.get(id)).catch(()=>null);if(hit)return hit;const f=JSON.parse(localStorage.getItem('research')||'{}').kbFiles?.find(x=>x.id===id);const data=await rpc('archiveGet',{fileId:id});const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer;if(f?.sha256&&await sha256(bytes)!==f.sha256)throw Error('归档文件校验失败');return {bytes,name:f?.name,type:f?.mime,sha256:f?.sha256};
  }

  async function removeBlob(id) {
    return tx('readwrite', s => s.delete(id));
  }

  async function downloadFile(meta) {
    const rec = await getBlob(meta.id);
    if (!rec?.bytes) throw Error('未在本机找到该文件内容，可能已被清理');
    const blob = new Blob([rec.bytes], { type: rec.type || meta.mime || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = meta.name || rec.name || 'file';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function selectionSet(projectTitle) {
    if (!projectTitle) return new Set();
    if (!attachedByProject.has(projectTitle)) attachedByProject.set(projectTitle, new Set());
    return attachedByProject.get(projectTitle);
  }

  function toggleAttach(projectTitle, fileId, on) {
    const set = selectionSet(projectTitle);
    if (on) set.add(fileId); else set.delete(fileId);
    return set.size;
  }

  function isAttached(projectTitle, fileId) {
    return selectionSet(projectTitle).has(fileId);
  }

  function selectedIds(projectTitle) {
    return [...selectionSet(projectTitle)];
  }

  function renameProject(oldTitle, newTitle) {
    if (!oldTitle || !newTitle || oldTitle === newTitle) return;
    const set = attachedByProject.get(oldTitle);
    if (set) {
      attachedByProject.set(newTitle, set);
      attachedByProject.delete(oldTitle);
    }
  }

  function clearProjectSelection(projectTitle) {
    attachedByProject.delete(projectTitle);
  }

  async function filesForProject(projectTitle, metas = []) {
    const ids = selectedIds(projectTitle);
    if (!ids.length) return [];
    const out = [];
    for (const id of ids) {
      const meta = metas.find(m => m.id === id);
      if (!meta) continue;
      const rec = await getBlob(id);
      if (!rec?.bytes) throw Error('项目知识库文件「' + meta.name + '」内容缺失，请重新导入');
      if (meta.sha256 && await sha256(rec.bytes) !== meta.sha256) {
        throw Error('项目知识库文件「' + meta.name + '」校验失败，请重新导入');
      }
      out.push(new File([rec.bytes], meta.name, { type: meta.mime || rec.type || 'application/octet-stream' }));
    }
    return out;
  }

  return {
    putFile,
    getBlob,
    removeBlob,
    downloadFile,
    toggleAttach,
    isAttached,
    selectedIds,
    renameProject,
    clearProjectSelection,
    filesForProject
  };
})();
