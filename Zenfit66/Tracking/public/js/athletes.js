document.addEventListener("DOMContentLoaded",()=>{

function get(key){

return Number(zenfitStorage.getItem(key)) || 0;

}

function loadProfile(){
  try {
    const user = JSON.parse(zenfitStorage.getItem("zenfit_user") || "null");
    const prof = JSON.parse(zenfitStorage.getItem("zenfitProfile") || "null");
    let raw = (user && (user.fullName || user.name || user.email)) || (prof && (prof.name || prof.email)) || "User";
    if (raw.includes("@")) {
      const parts = raw.split("@");
      if (parts[0]) raw = parts[0].charAt(0).toUpperCase() + parts[0].slice(1);
    }
    return {...prof,...user,name:raw};
  } catch(e) {
    return { name: "User" };
  }
}

const profile=loadProfile();

// Sidebar user info
const avatarInitials = (profile.name || "User")
  .split(' ')
  .filter(Boolean)
  .map(n => n[0])
  .join('')
  .substring(0, 2)
  .toUpperCase() || 'U';

const sidebarAvatarEl = document.getElementById('sidebarAvatar');
if (sidebarAvatarEl) sidebarAvatarEl.textContent = avatarInitials;

const headerAvatarTextEl = document.getElementById('headerAvatarText');
if (headerAvatarTextEl) headerAvatarTextEl.textContent = avatarInitials;

const sidebarNameEl = document.getElementById('sidebarUserName');
if (sidebarNameEl) sidebarNameEl.textContent = profile.name;

const sidebarBadgeEl = document.getElementById('sidebarUserBadge');
if (sidebarBadgeEl) sidebarBadgeEl.textContent = zenfitStorage.guest ? '' : '👑 Pro Member 👋';

// Sidebar toggle
const hamburgerBtn = document.getElementById('hamburgerBtn');
const sidebarBackdrop = document.getElementById('sidebarBackdrop');
const sidebarCloseBtn = document.getElementById('sidebarCloseBtn');

if (hamburgerBtn) {
  hamburgerBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    document.body.classList.add('sidebar-open');
  });
}

if (sidebarCloseBtn) {
  sidebarCloseBtn.addEventListener('click', () => {
    document.body.classList.remove('sidebar-open');
  });
}

if (sidebarBackdrop) {
  sidebarBackdrop.addEventListener('click', () => {
    document.body.classList.remove('sidebar-open');
  });
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.body.classList.remove('sidebar-open');
  }
});

// Logout
const logoutBtn = document.getElementById('logoutBtn');
if (logoutBtn) {
  logoutBtn.addEventListener('click', () => {
    if (confirm('Are you sure you want to logout?')) {
      logoutZenfit();
    }
  });
}

const distance=get("zenfitDistance");
const calories=get("zenfitCalories");
const workouts=get("zenfitWorkoutSessions");

/* NAME */
const name=document.getElementById("athleteName");
if(name){
  name.textContent = profile.name;
}

/* STATS */

document.getElementById("athDistance")
.textContent=
distance.toFixed(1)+" km";

document.getElementById("athCalories")
.textContent=
calories;

document.getElementById("athWorkout")
.textContent=
workouts;

/* SCORE */

let score=0;

score += Math.min(workouts*10,40);

score += Math.min(distance*5,30);

if(profile.height && profile.weight){

score+=20;

}

score=Math.min(score,100);

const scoreText=
document.getElementById("performanceScore");

if(scoreText)
scoreText.textContent=score;

const ring=
document.querySelector(".performance-ring");

if (ring) ring.style.setProperty('--score', score * 3.6 + 'deg');

/* LEVEL */

const level=
document.getElementById("fitnessLevel");

if(level){

if(score<30)
level.textContent="Beginner";

else if(score<70)
level.textContent="Intermediate";

else
level.textContent="Elite";

}

const by=id=>document.getElementById(id);
const entries=JSON.parse(zenfitStorage.getItem('zenfitWorkouts')||'[]').filter(w=>!w.simulated);
const day=n=>{
  const d=new Date();
  d.setDate(d.getDate()-n);
  return d.toLocaleDateString('sv-SE');
};
const date=w=>new Date(w.recordedAt).toLocaleDateString('sv-SE');
const days=new Set(entries.map(date));
const week=entries.filter(w=>date(w)>=day(6)&&date(w)<=day(0));
let streak=0;
const start=days.has(day(0))?0:1;
while(days.has(day(start+streak))) streak++;
by('streak').textContent=streak+' days';
by('longestDistance').textContent=Math.max(0,...entries.map(w=>Number(w.distanceKm)||0)).toFixed(2)+' km';
const loads=entries.flatMap(w=>(w.lifts||[]).flatMap(l=>l.sets.map(set=>set.kg)));
by('liftRecord').textContent=loads.length?Math.max(...loads)+' kg':'—';
const goal=by('challengeGoal');
goal.value=zenfitStorage.getItem('zenfitChallenge')||'3';
function challenge(){
  const count=new Set(week.map(date)).size;
  const strip=by('activeDays');
  strip.replaceChildren();
  for (let i=6;i>=0;i--) {
    const key=day(i);
    const active=days.has(key);
    const date=new Date(key+'T12:00:00');
    const item=document.createElement('li');
    const number=document.createElement('strong');
    item.textContent=date.toLocaleDateString('en-US',{weekday:'short'});
    number.textContent=date.getDate();
    item.append(number);
    item.classList.toggle('trained',active);
    if (i===0) item.setAttribute('aria-current','date');
    item.setAttribute('aria-label', key+(active?' workout logged':' no workout'));
    strip.append(item);
  }
  by('challengeProgress').max=Number(goal.value);
  by('challengeProgress').value=count;
  by('challengeInfo').textContent=count+' of '+goal.value+' active days in the last week'+(count>=Number(goal.value)?' · Goal reached':'');
}
goal.onchange=()=>{zenfitStorage.setItem('zenfitChallenge',goal.value);challenge();};
challenge();
const form=by('partnerForm');
const filter=by('sportFilter');
for(const opt of form.elements.sport.options)filter.add(new Option(opt.value,opt.value));
let partners=JSON.parse(zenfitStorage.getItem('zenfitPartners')||'[]');
function persist(){
  zenfitStorage.setItem('zenfitPartners',JSON.stringify(partners));
  renderBoard();
}
function renderBoard(){
  const sport=filter.value;
  const own={name:profile.name+' (you)',minutes:Math.round(week.filter(w=>!sport||sport===w.name).reduce((n,w)=>n+(w.durationSeconds/60||parseFloat(w.durationText)||0),0))};
  const rows=[own,...partners.filter(p=>!sport||p.sport===sport)].sort((a,b)=>b.minutes-a.minutes);
  by('localRank').textContent='#'+(1+rows.indexOf(own))+' of '+rows.length;
  const board=by('partnerBoard');
  board.replaceChildren();
  rows.forEach((p,i)=>{
    if(!p.name.toLowerCase().includes(by('searchAthlete').value.toLowerCase()))return;
    const li=document.createElement('li');
    const rank=document.createElement('span');
    rank.textContent=String(i+1).padStart(2,'0');
    const label=document.createElement('strong');
    label.textContent=p.name;
    const details=document.createElement('span');
    details.textContent=p===own?(sport||'All activities'):p.sport+' · '+p.date;
    const time=document.createElement('strong');
    time.textContent=p.minutes+' min';
    li.append(rank,label,details,time);
    if(p!==own){
      const button=document.createElement('button');
      button.className='local-action secondary';
      button.textContent='Remove';
      button.onclick=()=>{partners=partners.filter(item=>item!==p);persist();};
      li.append(button);
    }
    board.append(li);
  });
  if(!board.children.length)board.textContent='No matching partners.';
}
form.onsubmit=event=>{
  event.preventDefault();
  const name=form.elements.partner.value.trim();
  if(!name)return;
  partners=partners.filter(p=>p.name.toLowerCase()!==name.toLowerCase());
  partners.push({name,sport:form.elements.sport.value,minutes:form.elements.minutes.valueAsNumber,date:day(0)});
  form.reset();
  persist();
};
by('searchAthlete').oninput=renderBoard;
filter.onchange=renderBoard;
renderBoard();

});
