// The server supplies only the signed-in account's public identity.
const zenfitStorage = (() => {
    if (document.currentScript.hasAttribute('data-guest')) {
        const prefix = 'zenfit:guest:';
        const keys = () => Object.keys(localStorage).filter(key => key.startsWith(prefix));
        const storage = {
            guest:true,
            getItem: key => localStorage.getItem(prefix + key),
            setItem: (key,value) => localStorage.setItem(prefix + key,value),
            removeItem: key => localStorage.removeItem(prefix + key),
            clearLocal: () => keys().forEach(key => localStorage.removeItem(key)),
            snapshot: () => Object.fromEntries(keys().map(key => [key.slice(prefix.length),localStorage.getItem(key)])),
            async flush() {}
        };
        if (!storage.getItem('zenfit_user')) {
            storage.setItem('zenfit_user',JSON.stringify({id:'guest',name:'Guest',fullName:'Guest',email:''}));
        }
        window.addEventListener('pageshow',event => { if (event.persisted) location.reload(); });
        return storage;
    }
    const bytes = Uint8Array.from(atob(document.currentScript.dataset.user), c => c.charCodeAt(0));
    const identity = JSON.parse(new TextDecoder().decode(bytes));
    const prefix = 'zenfit:' + identity.id + ':';
    // A previously started server can still serve the current JS without a records endpoint.
    const supportsRecords = document.currentScript.hasAttribute('data-records');
    const recordBytes = Uint8Array.from(atob(document.currentScript.dataset.records || ''), c => c.charCodeAt(0));
    const records = !supportsRecords ? {} : document.currentScript.dataset.format === 'protobuf'
        ? window.zenfitWire.decode(recordBytes).changes
        : JSON.parse(new TextDecoder().decode(recordBytes));
    const queueKey = prefix + 'pending';
    const pending = JSON.parse(localStorage.getItem(queueKey) || '{}');
    let timer, sending;
    const synced = key => key !== 'zenfitProfilePhoto' && key !== 'zenfit_gps_sessions';
    const change = (key, value) => {
        if (value === null) localStorage.removeItem(prefix + key);
        else localStorage.setItem(prefix + key, value);
        if (!synced(key)) return;
        pending[key] = value;
        localStorage.setItem(queueKey, JSON.stringify(pending));
        clearTimeout(timer);
        timer = setTimeout(() => flush().catch(console.warn), 100);
    };
    async function flush() {
        if (!supportsRecords) return;
        if (sending) {
            await sending;
            return flush();
        }
        if (!Object.keys(pending).length) return;
        const changes = {...pending};
        sending = accountRequest('records', {id:identity.id, changes}).then(() => {
            for (const key in changes) if (pending[key] === changes[key]) delete pending[key];
            localStorage.setItem(queueKey, JSON.stringify(pending));
            document.getElementById('syncWarning')?.remove();
        }).catch(error => {
            if (!document.getElementById('syncWarning')) {
                const warning = document.createElement('p');
                warning.id = 'syncWarning';
                warning.role = 'alert';
                warning.textContent = 'Saved in this browser. Reload to retry database sync.';
                document.body.prepend(warning);
            }
            throw error;
        }).finally(() => { sending = null; });
        return sending;
    }
    const storage = {
        getItem: key => localStorage.getItem(prefix + key),
        setItem(key, value) {
            if (this.getItem(key) !== String(value)) change(key, String(value));
        },
        removeItem: key => change(key, null),
        clearLocal() {
            clearTimeout(timer);
            for (const key of Object.keys(pending)) delete pending[key];
            for (const key of Object.keys(localStorage)) if (key.startsWith(prefix)) localStorage.removeItem(key);
        },
        flush
    };
    for (const [key, value] of Object.entries(records)) {
        if (!(key in pending)) localStorage.setItem(prefix + key, value);
    }
    // Import previously scoped browser data on the first database sync.
    if (!Object.keys(records).length) {
        for (const fullKey of Object.keys(localStorage)) {
            if (fullKey.startsWith(prefix) && fullKey !== queueKey) {
                change(fullKey.slice(prefix.length), localStorage.getItem(fullKey));
            }
        }
    }
    window.addEventListener('pagehide', () => flush().catch(console.warn));
    window.addEventListener('online', () => flush().catch(console.warn));
    if (Object.keys(pending).length) timer = setTimeout(() => flush().catch(console.warn), 100);
    const saved = JSON.parse(storage.getItem('zenfit_user') || '{}');
    storage.setItem('zenfit_user', JSON.stringify({...saved, ...identity, name: identity.fullName}));
    window.addEventListener('pageshow', event => {
        if (event.persisted) location.reload();
    });
    return storage;
})();

async function logoutZenfit() {
    try {
        await zenfitStorage.flush().catch(console.warn);
        await accountRequest('logout');
        location.replace('/login.html');
    } catch (error) {
        alert('Could not sign out. Check your connection and try again.');
    }
}
