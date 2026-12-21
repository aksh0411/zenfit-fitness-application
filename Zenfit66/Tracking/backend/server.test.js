const test = require('node:test');
const assert = require('node:assert/strict');
const createServer = require('./server');

test('local accounts, page access, profile changes and logout', async t => {
    const server = createServer(':memory:');
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    t.after(() => server.close());
    const base = 'http://127.0.0.1:' + server.address().port;
    const request = (path, body, cookie = '') => fetch(base + path, {
        method: body ? 'POST' : 'GET', redirect: 'manual',
        headers: {cookie, 'Content-Type':'application/json'},
        body: JSON.stringify(body)
    });
    const a = {fullName:'Test A',email:'test@example.org',password:'local-sample'};
    const b = {...a, fullName:'Test B', email:'second@example.org'};
    assert.equal((await request('/dashboard.html')).headers.get('location'), '/login.html');
    assert.equal((await request('/api/users')).status, 404);
    assert.equal((await request('/data/users.json')).status, 404);
    assert.equal((await request('/api/signup', a)).status, 201);
    assert.equal((await request('/api/signup', b)).status, 201);
    assert.equal((await request('/api/signup', a)).status, 409);
    assert.equal((await request('/api/login', {...a,password:'incorrect'})).status, 401);
    const signIn = async account => {
        const res = await request('/api/login', account);
        assert.equal(res.status, 200);
        const header = res.headers.get('set-cookie');
        assert.match(header, /HttpOnly/);
        const {user} = await res.json();
        assert.deepEqual(Object.keys(user).sort(), ['email','fullName','id']);
        return header.split(';')[0];
    };
    const first = await signIn(a);
    const second = await signIn(b);
    for (const page of ['dashboard','nutrition','gps','workout','body_stats','health','personal_details','yoga','athletes']) {
        const html = await (await request('/'+page+'.html', undefined, first)).text();
        const encoded = html.match(/data-user="([^"]+)"/)[1];
        assert.equal(JSON.parse(Buffer.from(encoded,'base64')).email, a.email);
    }
    const records = {id:1, changes:{zenfitWorkouts:'[]', 'meals:2026-1-1':'[]'}};
    assert.equal((await request('/api/records', records)).status, 401);
    assert.equal((await request('/api/records', records, second)).status, 401);
    assert.equal((await request('/api/records', records, first)).status, 200);
    assert.deepEqual(await (await request('/api/records', undefined, first)).json(), records.changes);
    assert.deepEqual(await (await request('/api/records', undefined, second)).json(), {});
    const edit = {...a,id:1,currentPassword:a.password,password:'updated-example'};
    assert.equal((await request('/api/update-user', edit, second)).status, 401);
    assert.equal((await request('/api/update-user', edit, first)).status, 200);
    assert.equal((await request('/api/logout', {}, first)).status, 200);
    assert.equal((await request('/api/current-user', undefined, first)).status, 401);
    assert.equal((await request('/api/current-user', undefined, second)).status, 200);
    assert.equal((await request('/api/login', a)).status, 401);
    await signIn(edit);
});

const wire = require('./fitness');
const Batch = require('protobufjs').loadSync(require('node:path').join(__dirname,'../shared/fitness.proto'))
    .lookupType('zenfit.v1.RecordBatch');

test('typed fitness round trip preserves zero values, missing measurements and lists', () => {
    const activity = {name:'GPS Outdoor Session', recordedAt:1797766986126, simulated:false,
        calories:0, points:[{lat:0,lng:0},{lat:-12.340001,lng:167.212345678}]};
    const lifts = [{name:'Push-up',sets:[{kg:0,reps:8},{kg:2.5,reps:4}]}];
    const changes = {
        zenfitWorkouts:JSON.stringify([{name:'Strength',lifts},{name:'Yoga',lifts:[]}]),
        zenfit_latest_activity:JSON.stringify(activity),
        zenfitMeasurements:JSON.stringify({'2026-12-20':{weight:null,height:179,bmi:'22.9'}}),
        zenfitDistance:'0', zenfitPlan:null
    };
    const bytes = wire.encode(1,changes);
    const typed = Batch.decode(bytes);
    assert.equal(typed.latest.route.points.length,2);
    assert.equal(typed.workouts.entries.length,2);
    assert.equal(typed.measurements.entries.length,1);
    const decoded = wire.decode(bytes);
    for (const key of Object.keys(changes)) {
        assert.deepEqual(JSON.parse(decoded.changes[key]),JSON.parse(changes[key]));
    }
    const legacy = {zenfitWorkouts:'[{"custom":"old field"}]',zenfitMeasurements:'{"unknown":{}}'};
    assert.deepEqual({...wire.decode(wire.encode(1,legacy)).changes},legacy);
    assert.throws(() => wire.decode(Batch.encode({id:1,version:2}).finish()));
});

test('Protobuf sync shares the JSON store and enforces session ownership', async t => {
    const server = createServer(':memory:');
    await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
    t.after(() => server.close());
    const base = 'http://127.0.0.1:'+server.address().port+'/api/';
    const credentials = {email:'wire@example.org',fullName:'Test',password:'wire-test-account'};
    const options = {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(credentials)};
    await fetch(base+'signup',options);
    const login = await fetch(base+'login',options);
    const cookie = login.headers.get('set-cookie').split(';')[0];
    const post = (body,session=cookie,route='records') => fetch(base+route,{
        method:'POST',headers:{'Content-Type':wire.mime,cookie:session},body
    });
    const changes = {zenfitWorkouts:'[]',zenfitDistance:'7',zenfit_latest_activity:'{"name":"Cycling","distanceKm":7}'};
    const bytes = wire.encode(1,changes);
    assert.equal((await post(bytes,'')).status,401);
    assert.equal((await post(bytes,cookie,'login')).status,415);
    assert.equal((await post(wire.encode(2,changes))).status,401);
    assert.equal((await post(Buffer.from([0xff]))).status,400);
    assert.equal((await post(bytes)).status,200);
    const asJSON = await fetch(base+'records',{headers:{cookie}});
    assert.deepEqual(await asJSON.json(),changes);
    const asProto = await fetch(base+'records',{headers:{cookie,Accept:wire.mime}});
    assert.equal(asProto.headers.get('content-type'),wire.mime);
    assert.deepEqual({...wire.decode(new Uint8Array(await asProto.arrayBuffer())).changes},changes);
    assert.equal((await post(wire.encode(1,{zenfitWorkouts:null}))).status,200);
    assert.equal((await (await fetch(base+'records',{headers:{cookie}})).json()).zenfitWorkouts,undefined);
});

test('recovery, revocation, throttling and confirmed account removal', async t => {
    const server = createServer(':memory:');
    await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
    t.after(()=>server.close());
    const base = 'http://127.0.0.1:'+server.address().port+'/api/';
    const post = (endpoint, data, cookie = '') => fetch(base+endpoint,{
        method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify(data)
    });
    const active = async cookie => (await fetch(base+'current-user',{headers:{cookie}})).ok;
    const a = {fullName:'Local test', email:'security@example.org', password:'example-password'};
    const {code} = await (await post('signup',a)).json();
    assert.match(code,/^[a-f0-9]{40}$/);
    const session = async () => {
        const res = await post('login',{...a,remember:true});
        const header = res.headers.get('set-cookie');
        assert.match(header,/Max-Age=2592000/);
        return header.split(';')[0];
    };
    const first = await session();
    const second = await session();
    assert.equal((await post('update-user',{...a,id:1,password:'changed-pass'},first)).status,401);
    assert.equal((await post('update-user',{...a,id:1,password:'',email:'other@example.org'},first)).status,401);
    assert.equal((await post('revoke',{id:1},first)).status,200);
    assert.equal(await active(second),false);
    const third = await session();
    assert.equal((await post('update-user',{...a,id:1,password:'changed-pass',currentPassword:a.password},first)).status,200);
    assert.equal(await active(third),false);
    assert.equal(await active(first),true);
    const replace = await post('recovery',{id:1,currentPassword:'changed-pass'},first);
    const newCode = (await replace.json()).code;
    assert.equal((await post('reset',{...a,code})).status,401);
    assert.equal((await post('reset',{...a,code:newCode})).status,200);
    assert.equal((await post('reset',{...a,code:newCode})).status,401);
    assert.equal(await active(first),false);
    const fourth = await session();
    const removal = {id:1,currentPassword:a.password};
    assert.equal((await post('delete-account',removal,fourth)).status,400);
    assert.equal((await post('delete-account',{...removal,confirm:'DELETE'},fourth)).status,200);
    assert.equal(await active(fourth),false);
    assert.equal((await post('login',a)).status,401);
    assert.equal((await post('signup',a)).status,201);
    assert.equal((await (await post('login',a)).json()).user.id,2);
    for(let i=0;i<5;i++) assert.equal((await post('login',{...a,password:'wrong'})).status,401);
    assert.equal((await post('login',a)).status,429);
});

test('hosted routing, session cookie and persistence across function instances using a temporary SQL file', async t => {
    const http = require('node:http');
    const fs = require('node:fs');
    const path = require('node:path');
    const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'zenfit-test-'));
    const filename = path.join(dir,'test.sqlite');
    const servers = [];
    t.after(async () => {
        for (const {handler,server} of servers) {
            await new Promise(resolve => server.close(resolve));
            await handler.close();
        }
        await fs.promises.rm(dir,{recursive:true,maxRetries:6,retryDelay:100});
    });
    async function instance() {
        const handler = createServer.createHandler(filename,true,file => require('./accounts')(file),true);
        const server = http.createServer(handler);
        servers.push({server,handler});
        await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
        const host = '127.0.0.1:'+server.address().port;
        return (route,body,cookie='',origin='https://'+host) => fetch('http://'+host+'/api/zenfit?zenfitPath='+route,{
            headers:{cookie,origin,'Content-Type':'application/json'},method:body?'POST':'GET',
            body:JSON.stringify(body),redirect:'manual'
        });
    }
    const first = await instance();
    const credentials = {email:'demo@example.org',fullName:'Demo',password:'demo-password'};
    assert.equal((await first('api/signup',credentials,'','https://other.example')).status,403);
    assert.equal((await first('api/signup',credentials)).status,201);
    const login = await first('api/login',credentials);
    const header = login.headers.get('set-cookie');
    assert.match(header,/; Secure;/);
    const cookie = header.split(';')[0];
    const changes = {zenfitSleepData:'{"2026-01-01":480}'};
    assert.equal((await first('api/records',{id:1,changes},cookie)).status,200);
    const second = await instance();
    assert.equal((await second('',undefined,cookie)).headers.get('location'),'/login.html');
    assert.deepEqual(await (await second('api/records',undefined,cookie)).json(),changes);
    assert.equal((await second('body_stats.html')).status,302);
    const profile = await second('body_stats.html',undefined,cookie);
    assert.match(profile.headers.get('content-type'),/charset=utf-8/);
    assert.match(await profile.text(),/data-records=/);
});

test('guest-only hosting serves empty pages and refuses account operations without a database',async t => {
    const handler = createServer.createHandler(undefined,true,()=>assert.fail('Unexpected DB access'),false);
    const server = require('node:http').createServer(handler);
    await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
    t.after(()=>server.close());
    const base = 'http://127.0.0.1:'+server.address().port+'/api/zenfit?zenfitPath=';
    const request = (route,cookie='',method='GET') => fetch(base+route,{
        method,redirect:'manual',headers:{cookie,'Content-Type':'application/json'}
    });
    assert.match(await (await request('login.html')).text(),/data-guest-only/);
    assert.equal((await request('dashboard.html')).status,302);
    const start = await request('api/guest','','POST');
    assert.match(start.headers.get('set-cookie'),/zenfit=guest;.*Secure/);
    const cookie = 'zenfit=guest';
    assert.equal((await request('',cookie)).headers.get('location'),'/login.html');
    const html = await (await request('dashboard.html',cookie)).text();
    assert.match(html,/data-guest/);
    assert.doesNotMatch(html,/data-records|data-user=/);
    assert.equal((await request('api/records',cookie)).status,503);
    assert.equal((await request('api/signup',cookie,'POST')).status,503);
    assert.match((await request('api/logout',cookie,'POST')).headers.get('set-cookie'),/Max-Age=0/);
});
