document.addEventListener(
"DOMContentLoaded",
function(){


function getProfileWeightKg(){

const profileKeys = [
"zenfitProfile",
"zenfit_user"
];


for(const key of profileKeys){

try{

const profile = JSON.parse(
zenfitStorage.getItem(key) || "{}"
);


const weight = Number(profile.weight);


if(Number.isFinite(weight) && weight >= 30 && weight <= 300){
return weight;
}

}
catch(error){}

}


return null;

}


function getWorkoutMet(exercise, durationMinutes, distanceKm){

const speedKmh = distanceKm > 0
? (distanceKm / durationMinutes) * 60
: null;


if(exercise === "Running"){

if(speedKmh === null) return 9.3;
if(speedKmh < 6.8) return 6.5;
if(speedKmh < 7.8) return 7.8;
if(speedKmh < 8.5) return 8.5;
if(speedKmh < 9.4) return 9.0;
if(speedKmh < 10.2) return 9.3;
if(speedKmh < 10.9) return 10.5;
if(speedKmh < 11.7) return 11.0;
if(speedKmh < 12.9) return 11.8;
return 12.0;

}


if(exercise === "Cycling"){

if(speedKmh === null) return 6.8;
if(speedKmh < 16) return 4.0;
if(speedKmh < 19.2) return 6.8;
if(speedKmh < 22.4) return 8.0;
if(speedKmh < 25.6) return 10.0;
if(speedKmh < 30.6) return 12.0;
return 16.8;

}


const metByExercise = {
"Weight Training": 5.0,
"Yoga": 2.3,
"HIIT": 11.0
};


return metByExercise[exercise] || 5.0;

}


function estimateCalories(met, weightKg, durationMinutes){

return Math.round(
met * 3.5 * weightKg / 200 * durationMinutes
);

}



const saveBtn =
document.getElementById(
"saveWorkout"
);



saveBtn.addEventListener(
"click",
function(){



const exercise =
document.getElementById(
"exercise"
).value;



const duration = Math.abs(Number(document.getElementById("duration").value) || 0);
const distance = document.getElementById('distanceField').hidden ? 0 :
    Math.abs(Number(document.getElementById("distance").value) || 0);
const lifts = strengthLog.readSets();
if (lifts === null) return;

if (!duration || duration <= 0) {
  alert("Please enter a valid positive workout duration");
  return;
}



/*
CALORIES

Use the 2024 Adult Compendium MET values and the user's stored
weight. Pace selects the running/cycling MET when a distance is given.
*/


const weightKg = getProfileWeightKg();


if(!weightKg){
alert("Add your current weight in Health before saving a workout so calories can be estimated accurately.");
return;
}


const met = getWorkoutMet(
exercise,
duration,
distance
);


const calories = estimateCalories(
met,
weightKg,
duration
);



const original = Number(saveBtn.dataset.edit);
const history = JSON.parse(zenfitStorage.getItem('zenfitWorkouts') || '[]');
const previous = history.find(item=>item.recordedAt===original);
if (original && !previous) return alert('This workout changed. Reload the page.');
const session = {
    lifts, name: exercise, distanceKm: distance, durationSeconds: duration * 60, durationText: duration + " min",
    calories, timestamp: previous?.timestamp || new Date().toLocaleString(), recordedAt: original || Date.now()
};
saveBtn.disabled = true;
if (!original) window.zenfitPlan.completeWorkout(exercise);
strengthLog.resetTimer();
updateWorkoutHistory(previous,session);
document.getElementById("success").textContent = original ? 'Workout updated' : 'Workout saved';
document.getElementById("success").style.display="block";
setTimeout(()=>location.href="dashboard.html",1000);
});
});

function updateWorkoutHistory(previous,session) {
    const history = JSON.parse(zenfitStorage.getItem('zenfitWorkouts') || '[]');
    const index = previous ? history.findIndex(item=>item.recordedAt===previous.recordedAt) : history.length;
    if (index < 0) return;
    const latest = !previous || index === history.length-1;
    history.splice(index,previous ? 1 : 0,...(session ? [session] : []));
    zenfitStorage.setItem('zenfitWorkouts',JSON.stringify(history));
    const delta=(key,amount)=>zenfitStorage.setItem(key,Math.max(0,(Number(zenfitStorage.getItem(key))||0)+amount));
    delta('zenfitCalories',(session?.calories||0)-(previous?.calories||0));
    delta('zenfitDistance',(session?.distanceKm||0)-(previous?.distanceKm||0));
    delta('zenfitWorkoutSessions',Number(!!session)-Number(!!previous));
    const map=JSON.parse(zenfitStorage.getItem('zenfitActivityData')||'[]');
    const level = value=>value>700?4:value>400?3:value>200?2:1;
    const offset = map.length - history.length + index - (session ? 0 : 1);
    if(!previous) map.push(level(session.calories));
    else if(offset>=0) map.splice(offset,1,...(session?[level(session.calories)]:[]));
    zenfitStorage.setItem('zenfitActivityData',JSON.stringify(map.slice(-35)));
    if (!latest) return;
    const last=history.at(-1);
    if(!last) {
        for (const key of ['zenfit_latest_activity','zenfitActivityName','zenfitDuration','zenfitActivityTime']) zenfitStorage.removeItem(key);
        return;
    }
    const route = last.id && JSON.parse(zenfitStorage.getItem('zenfit_gps_sessions')||'[]').find(r=>r.id===last.id);
    zenfitStorage.setItem('zenfit_latest_activity',JSON.stringify(route||last));
    zenfitStorage.setItem('zenfitActivityName',last.name);
    zenfitStorage.setItem('zenfitDuration',last.durationText);
    zenfitStorage.setItem('zenfitActivityTime',last.timestamp);
}
