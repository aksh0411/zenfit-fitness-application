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
localStorage.getItem(key) || "{}"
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
const distance = Math.abs(Number(document.getElementById("distance").value) || 0);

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
alert("Add your current weight in Body Stats before saving a workout so calories can be estimated accurately.");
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



/*
OLD DATA
*/


let oldCalories =
Number(
localStorage.getItem(
"zenfitCalories"
)
)||0;



let oldDistance =
Number(
localStorage.getItem(
"zenfitDistance"
)
)||0;



let oldSessions =
Number(
localStorage.getItem(
"zenfitWorkoutSessions"
)
)||0;



/*
SAVE DASHBOARD DATA
*/


localStorage.setItem(
"zenfitCalories",
oldCalories + calories
);



localStorage.setItem(
"zenfitDistance",
oldDistance + distance
);



localStorage.setItem(
"zenfitWorkoutSessions",
oldSessions + 1
);



/*
LATEST ACTIVITY
*/


localStorage.setItem(
"zenfitActivityName",
exercise
);



localStorage.setItem(
"zenfitDuration",
duration + " min"
);



localStorage.setItem(
"zenfitActivityTime",
new Date()
.toLocaleString()
);



/*
HEATMAP
*/


let heatmap =
JSON.parse(
localStorage.getItem(
"zenfitActivityData"
)
)||[];



let level=1;


if(calories>200)
level=2;


if(calories>400)
level=3;


if(calories>700)
level=4;



heatmap.push(level);



if(heatmap.length>35){

heatmap.shift();

}



localStorage.setItem(
"zenfitActivityData",
JSON.stringify(heatmap)
);



/*
SUCCESS
*/


document
.getElementById("success")
.style.display="block";



setTimeout(
function(){

window.location.href=
"dashboard.html";


},
1000
);



});


});
