const path = require('node:path');
const fs = require('node:fs');
const protobuf = require('protobufjs');
const createCodec = require('../shared/fitness-codec');

const root = protobuf.loadSync(path.join(__dirname,'../shared/fitness.proto')).resolveAll();
const codec = createCodec(root);
const runtime = fs.readFileSync(require.resolve('protobufjs/dist/light/protobuf.min.js'),'utf8');
const script = runtime + '\n;window.zenfitWire = (' + createCodec.toString() +
    ')(protobuf.Root.fromJSON(' + JSON.stringify(root.toJSON()) + ').resolveAll());';
const version = require('node:crypto').createHash('sha256').update(script).digest('hex').slice(0,16);
module.exports = {...codec, script, url:'/js/fitness-' + version + '.js'};
