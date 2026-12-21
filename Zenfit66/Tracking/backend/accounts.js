const { randomBytes, scryptSync, timingSafeEqual, createHash } = require('node:crypto');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

function hashPassword(password, salt = randomBytes(16).toString('hex')) {
    return salt + ':' + scryptSync(password, salt, 64).toString('hex');
}
const digest = value => createHash('sha256').update(value).digest('hex');
const statement = (sql,...args) => ({sql,args});
const newCode = () => randomBytes(20).toString('hex');

async function openAccounts(filename, hosted = false) {
    let db;
    if (hosted) {
        const {TURSO_DATABASE_URL:url, TURSO_AUTH_TOKEN:authToken} = process.env;
        if (!/^(libsql|https):\/\//.test(url) || !authToken) throw new Error('Missing database configuration');
        db = require('@libsql/client/web').createClient({url:url.replace(/^libsql:/,'https:'),authToken});
    } else {
        if (!filename) {
            const directory = path.join(__dirname,'data');
            require('node:fs').mkdirSync(directory,{recursive:true});
            filename = path.join(directory,'zenfit.sqlite');
        }
        const url = filename === ':memory:' ? 'file::memory:' : pathToFileURL(filename).href;
        db = require('@libsql/client').createClient({url});
    }
    const run = (sql,...args) => db.execute(statement(sql,...args));
    const first = async (...args) => (await run(...args)).rows[0];
    const batch = statements => db.batch(statements,'write');
    await batch([
        'CREATE TABLE IF NOT EXISTS accounts (id INTEGER PRIMARY KEY,email TEXT UNIQUE NOT NULL,fullName TEXT NOT NULL,verifier TEXT NOT NULL)',
        'CREATE TABLE IF NOT EXISTS recovery (account INTEGER PRIMARY KEY REFERENCES accounts(id),code TEXT NOT NULL)',
        'CREATE TABLE IF NOT EXISTS counter (id INTEGER PRIMARY KEY,nextId INTEGER NOT NULL)',
        'INSERT OR IGNORE INTO counter SELECT 1,COALESCE(MAX(id),0)+1 FROM accounts',
        'CREATE TABLE IF NOT EXISTS records (account INTEGER REFERENCES accounts(id),key TEXT,value TEXT NOT NULL,PRIMARY KEY(account,key))',
        'CREATE TABLE IF NOT EXISTS sessions (digest TEXT PRIMARY KEY,account INTEGER REFERENCES accounts(id),expires INTEGER NOT NULL)'
    ]);
    return {
        current(token) {
            if (!token) return;
            return first('SELECT id,email,fullName FROM accounts JOIN sessions ON account=id WHERE digest=? AND expires>?',digest(token),Date.now());
        },
        logout(token) {
            return run('DELETE FROM sessions WHERE digest=?',digest(token));
        },
        async verify(id,password) {
            if (typeof password !== 'string' || !password) return false;
            const row = await first('SELECT verifier FROM accounts WHERE id=?',id);
            return !!row && timingSafeEqual(Buffer.from(row.verifier),Buffer.from(hashPassword(password,row.verifier.split(':')[0])));
        },
        async setCode(id) {
            const code = newCode();
            await run('INSERT OR REPLACE INTO recovery VALUES (?,?)',id,digest(code));
            return code;
        },
        async reset(email,code,password) {
            if (typeof code !== 'string') return;
            const previous = digest(code.trim().toLowerCase());
            const row = await first('SELECT id FROM accounts JOIN recovery ON account=id WHERE email=? AND code=?',email,previous);
            if (!row) return;
            const next = newCode();
            const [result] = await batch([
                statement('UPDATE accounts SET verifier=? WHERE id=? AND email=? AND EXISTS (SELECT 1 FROM recovery WHERE account=? AND code=?)',
                    hashPassword(password),row.id,email,row.id,previous),
                statement('UPDATE recovery SET code=? WHERE account=? AND changes()=1',digest(next),row.id),
                statement('DELETE FROM sessions WHERE account=? AND changes()=1',row.id)
            ]);
            if (result.rowsAffected) return next;
        },
        revoke(id,token) {
            return run('DELETE FROM sessions WHERE account=? AND digest<>?',id,digest(token));
        },
        deleteAccount(id) {
            return batch(['recovery','sessions','records'].map(table =>
                statement('DELETE FROM '+table+' WHERE account=?',id)).concat(statement('DELETE FROM accounts WHERE id=?',id)));
        },
        async login(email,password,previous,seconds) {
            const row = await first('SELECT * FROM accounts WHERE email=?',email);
            const actual = hashPassword(password,row?.verifier.split(':')[0]);
            if (!row || !timingSafeEqual(Buffer.from(actual),Buffer.from(row.verifier))) return;
            const token = randomBytes(32).toString('hex');
            const [,result] = await batch([
                statement('DELETE FROM sessions WHERE digest=? OR expires<=?',digest(previous),Date.now()),
                statement('INSERT INTO sessions SELECT ?,id,? FROM accounts WHERE id=? AND verifier=?',
                    digest(token),Date.now()+seconds*1000,row.id,row.verifier)
            ]);
            if (result.rowsAffected) return token;
        },
        async save(id,email,name,password) {
            if (id) {
                const result = await run('UPDATE OR IGNORE accounts SET email=?,fullName=?,verifier=COALESCE(?,verifier) WHERE id=?',
                    email,name,password ? hashPassword(password) : null,id);
                return result.rowsAffected === 1;
            }
            const code = newCode();
            const [result] = await batch([
                statement('INSERT OR IGNORE INTO accounts SELECT nextId,?,?,? FROM counter WHERE id=1',email,name,hashPassword(password)),
                statement('INSERT INTO recovery SELECT nextId,? FROM counter WHERE id=1 AND changes()=1',digest(code)),
                'UPDATE counter SET nextId=nextId+1 WHERE id=1 AND changes()=1'
            ]);
            return result.rowsAffected ? code : false;
        },
        async records(id) {
            const {rows} = await run('SELECT key,value FROM records WHERE account=?',id);
            return Object.fromEntries(rows.map(row => [row.key,row.value]));
        },
        async saveRecords(id,changes) {
            const writes = Object.entries(changes).map(([key,value]) => value === null
                ? statement('DELETE FROM records WHERE account=? AND key=?',id,key)
                : statement('INSERT OR REPLACE INTO records VALUES (?,?,?)',id,key,value));
            if (writes.length) await batch(writes);
        },
        close() { db.close(); }
    };
}
module.exports = openAccounts;
