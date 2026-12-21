async function accountRequest(action, data = {}) {
    const wire = window.zenfitWire;
    const binary = action === 'records' && wire?.hasFitness(data.changes);
    const body = binary ? wire.encode(data.id, data.changes) : JSON.stringify(data);
    const size = binary ? body.byteLength : new TextEncoder().encode(body).length;
    const response = await fetch('/api/' + action, {
        method: 'POST',
        keepalive: action === 'records' && size < 30000,
        headers: {'Content-Type': binary ? wire.mime : 'application/json'},
        body
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Please sign in again');
    return result;
}
