const wire = require('./fitness');
const assert = require('node:assert/strict');

function report(label,key,data) {
    const changes = {[key]:JSON.stringify(data)};
    const json = Buffer.byteLength(JSON.stringify({id:1,changes}));
    const bytes = wire.encode(1,changes);
    assert.deepEqual(JSON.parse(wire.decode(bytes).changes[key]),data);
    console.log(label + ': JSON ' + json + ' B, Protobuf ' + bytes.length + ' B, ' +
        (100*(1-bytes.length/json)).toFixed(1) + '% smaller');
}

const session = {name:'GPS Outdoor Session',recordedAt:1797766986126,durationSeconds:1800,
    distanceKm:4.87,calories:325,simulated:false};
report('1,000 GPS points','zenfit_latest_activity',{...session,points:Array.from({length:1000},(_,i)=>({
    lat:+(40+i*0.00002).toFixed(6),lng:+(-74+Math.sin(i/100)*0.001).toFixed(6)
}))});
report('100 workouts','zenfitWorkouts',Array.from({length:100},(_,i)=>({
    name:'Weight Training',durationSeconds:2400,recordedAt:session.recordedAt-i*86400000,
    distanceKm:0,calories:240,lifts:[{name:'Squat',sets:[{reps:10,kg:40},{reps:8,kg:45}]}]
})));
report('30 measurements','zenfitMeasurements',Object.fromEntries(Array.from({length:30},(_,i)=>[
    '2026-11-'+String(i+1).padStart(2,'0'),{height:175,weight:70,bmi:'22.9'}
])));
