const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const fitness = require('./fitness');
const openAccounts = require('./accounts');
const root = path.join(__dirname, '..', 'public');
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css',
    '.png':'image/png', '.jpg':'image/jpeg' };

function createHandler(filename, hosted = false, connect = openAccounts, accountsEnabled = !hosted || !!(process.env.TURSO_DATABASE_URL && process.env.TURSO_AUTH_TOKEN)) {
    let connection;
    const failures = new Map();
    const handler = async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        const json = (status, data) => {
            res.writeHead(status, {'Content-Type':'application/json'});
            res.end(JSON.stringify(data));
        };
        const fail = (status, error) => json(status, {error});
        const redirect = page => {
            res.writeHead(302, {Location:'/' + page + '.html'});
            res.end();
        };
        try {
            const host = req.headers.host;
            if (!hosted && !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return fail(403, 'Local access only');
            const request = new URL(req.url,'http://localhost');
            const url = hosted && request.pathname === '/api/zenfit'
                ? '/' + (request.searchParams.get('zenfitPath') || req.query?.zenfitPath || '') : request.pathname;
            const guest = /(?:^|;\s*)zenfit=guest(?:;|$)/.test(req.headers.cookie || '');
            const token = req.headers.cookie?.match(/(?:^|;\s*)zenfit=([a-f0-9]{64})(?:;|$)/)?.[1] || '';
            const api = url.startsWith('/api/');
            const modeChange = url === '/api/guest' || url === '/api/logout';
            if (api && !modeChange && !accountsEnabled) return fail(503,'Accounts are unavailable. Continue as guest.');
            const needsAccount = accountsEnabled && ((api && !modeChange) ||
                (token && (modeChange || url === '/' || url.endsWith('.html'))));
            if (needsAccount && !connection) {
                connection = connect(filename,hosted).catch(error => { connection = null; throw error; });
            }
            const accounts = needsAccount && await connection;
            const user = token && accounts && await accounts.current(token);
            const cookie = (value, seconds=86400) => res.setHeader('Set-Cookie',
                'zenfit=' + value + '; Path=/; HttpOnly; SameSite=Strict;' + (hosted ? ' Secure;' : '') + ' Max-Age=' + (value ? seconds : 0));

            if (req.method === 'POST') {
                if (req.headers.origin && req.headers.origin !== (hosted ? 'https://' : 'http://') + host) return fail(403, 'Same origin required');
                const type = req.headers['content-type']?.split(';')[0].trim();
                const binary = url === '/api/records' && type === fitness.mime;
                if (!binary && type !== 'application/json') return fail(415, 'Unsupported content type');
                if (url === '/api/records' && !user) return fail(401, 'Sign in first');
                if (modeChange) {
                    if (accounts && token) await accounts.logout(token);
                    cookie(url === '/api/guest' ? 'guest' : '');
                    return json(200, {success:true});
                }
                if (!['/api/signup','/api/login','/api/update-user','/api/records','/api/reset','/api/recovery','/api/revoke','/api/delete-account'].includes(url)) return fail(404, 'Unknown route');
                const chunks = [];
                let length = 0;
                const limit = url === '/api/records' ? 2000000 : 8192;
                // Some function runtimes have already consumed the request stream.
                const parsed = req.readableEnded && req.body !== undefined;
                const stream = parsed ? [Buffer.isBuffer(req.body) ? req.body :
                    Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body))] : req;
                for await (const chunk of stream) {
                    length += chunk.length;
                    if (length > limit) return fail(413, 'Request too large');
                    chunks.push(chunk);
                }
                let data;
                try {
                    const body = Buffer.concat(chunks);
                    data = binary ? fitness.decode(body) : JSON.parse(body.toString('utf8'));
                } catch { return fail(400, binary ? 'Invalid Protobuf records' : 'Invalid JSON'); }
                if (url === '/api/records') {
                    if (!user || data?.id !== user.id) return fail(401, 'Please sign in again');
                    const changes = data.changes;
                    if (!changes || typeof changes !== 'object' || Array.isArray(changes) ||
                        !Object.entries(changes).every(([key,value]) =>
                            /^(zenfit[A-Za-z_]+|meals:\d{4}-\d{1,2}-\d{1,2})$/.test(key) &&
                            (value === null || typeof value === 'string'))) return fail(400, 'Invalid records');
                    await accounts.saveRecords(user.id, changes);
                    return json(200, {success:true});
                }
                if (url === '/api/revoke') {
                    if (!user || user.id !== data?.id) return fail(401,'Sign in again');
                    await accounts.revoke(user.id,token);
                    return json(200,{success:true});
                }
                const sensitive = ['/api/recovery','/api/delete-account','/api/update-user'].includes(url);
                if (sensitive && (!user || user.id !== data?.id)) return fail(401,'Sign in again');
                const email = typeof data?.email === 'string' ? data.email.trim().toLowerCase() : '';
                const name = typeof data?.fullName === 'string' ? data.fullName.trim() : '';
                const password = data?.password ?? '';
                const subject = sensitive ? user.email : email;
                const now = Date.now();
                for (const [key, entry] of failures) if (entry.until <= now) failures.delete(key);
                const attempt = failures.get(subject) || {count:0,until:now+5*60000};
                if (attempt.count >= 5) {
                    res.setHeader('Retry-After',String(Math.ceil((attempt.until-now)/1000)));
                    return fail(429,'Too many attempts. Try again in a few minutes.');
                }
                const denied = message => {
                    attempt.count++;
                    failures.set(subject,attempt);
                    return fail(401,message);
                };
                if (sensitive && (url !== '/api/update-user' || password || user.email !== email)) {
                    if (!await accounts.verify(user.id,data.currentPassword)) return denied('Enter your current password.');
                    failures.delete(subject);
                    if (url === '/api/recovery') return json(200,{code:await accounts.setCode(user.id)});
                    if (url === '/api/delete-account') {
                        if (data.confirm !== 'DELETE') return fail(400,'Type DELETE to confirm.');
                        await accounts.deleteAccount(user.id);
                        cookie('');
                        return json(200,{success:true});
                    }
                }
                if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
                    typeof password !== 'string' || password.length > 1024) return fail(400, 'Invalid email or password');
                if (url === '/api/login') {
                    const seconds = data.remember === true ? 2592000 : 86400;
                    const next = await accounts.login(email, password, token, seconds);
                    if (!next) return denied('Incorrect email or password');
                    failures.delete(subject);
                    cookie(next,seconds);
                    return json(200, {user:await accounts.current(next)});
                }
                if (url === '/api/reset') {
                    if (password.length < 8) return fail(400,'Use at least 8 characters');
                    const code = await accounts.reset(email,data.code,password);
                    if (!code) return denied('Invalid email or recovery code.');
                    failures.delete(subject);
                    return json(200,{code});
                }
                const update = url === '/api/update-user';
                if (update && (!user || user.id !== data.id)) return fail(401, 'Please sign in again');
                if (!name || name.length > 100) return fail(400, 'Enter a valid name');
                if ((!update || password) && password.length < 8) return fail(400, 'Use at least 8 characters');
                const saved = await accounts.save(update ? user.id : null, email, name, password);
                if (!saved) return fail(409, 'Email already registered');
                if (!update) return json(201,{success:true,code:saved});
                if (password || user.email !== email) await accounts.revoke(user.id,token);
                return json(200,{success:true});
            }
            if (req.method !== 'GET' && req.method !== 'HEAD') return fail(405, 'Unsupported method');
            if (url === fitness.url) {
                res.writeHead(200, {'Content-Type':'text/javascript', 'Cache-Control':'public, max-age=31536000, immutable'});
                return res.end(fitness.script);
            }
            if (url === '/api/records') {
                if (!user) return fail(401, 'Sign in first');
                const records = await accounts.records(user.id);
                res.setHeader('Vary','Accept');
                if (req.headers.accept === fitness.mime) {
                    const bytes = fitness.encode(user.id,records);
                    res.writeHead(200, {'Content-Type':fitness.mime});
                    return res.end(bytes);
                }
                return json(200,records);
            }
            if (url === '/api/current-user') return json(user ? 200 : 401, {user:user || null});
            if (url === '/' || url === '/index.html') return redirect(!hosted && (user || guest) ? 'dashboard' : 'login');
            if (!/^\/(?:[\w-]+\/)*[\w-]+\.(html|css|js|png|jpg)$/.test(url)) return fail(404, 'Not found');
            const ext = path.extname(url);
            const protectedPage = ext === '.html' && url !== '/login.html';
            if (protectedPage && !user && !guest) return redirect('login');
            let content = await fs.promises.readFile(path.join(root, url));
            if (url === '/login.html' && !accountsEnabled) {
                content = content.toString().replace('<html lang="en">','<html lang="en" data-guest-only>');
            }
            if (protectedPage && !user && guest) {
                // A guest cookie grants only the empty page shell, never an account or records.
                content = content.toString().replace(/<head>/i,
                    '<head><script src="/js/account.js"></script><script src="/js/session.js" data-guest></script>');
            } else if (protectedPage) {
                const encoded = Buffer.from(JSON.stringify(user)).toString('base64');
                const snapshot = await accounts.records(user.id);
                const jsonBytes = Buffer.from(JSON.stringify(snapshot));
                const wireBytes = fitness.hasFitness(snapshot) && fitness.encode(user.id,snapshot);
                const compact = wireBytes && wireBytes.length < jsonBytes.length;
                const records = (compact ? wireBytes : jsonBytes).toString('base64');
                const format = compact ? 'protobuf' : 'json';
                content = content.toString().replace(/<head>/i,
                    '<head>\n    <script src="/js/account.js"></script><script src="' + fitness.url + '"></script><script src="/js/session.js" data-format="' + format + '" data-records="' + records + '" data-user="' + encoded + '"></script>');
            }
            res.writeHead(200, {'Content-Type':types[ext] + (['.html','.css','.js'].includes(ext) ? '; charset=utf-8' : '')});
            res.end(content);
        } catch (error) {
            if (error.code === 'ENOENT') return fail(404, 'Not found');
            console.error(error.code || error.name);
            fail(500, 'Server error');
        }
    };
    handler.close = () => connection?.then(accounts => accounts.close());
    return handler;
}
function createServer(filename) {
    const handler = createHandler(filename);
    const server = http.createServer(handler);
    server.on('close',handler.close);
    return server;
}
if (require.main === module) {
    const port = Number(process.env.PORT || 3003);
    createServer().listen(port, '127.0.0.1', () => {
        const address = 'http://localhost:' + port;
        console.log('ZENFIT running at ' + address);
        if (process.platform === 'win32' && process.env.ZENFIT_OPEN === '1') {
            require('node:child_process').execFile('explorer.exe', [address + '/'], () => {});
        }
    });
}
module.exports = createServer;
module.exports.createHandler = createHandler;
