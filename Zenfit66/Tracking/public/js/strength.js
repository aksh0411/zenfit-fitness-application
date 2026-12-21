const strengthLog = (() => {
  const $ = id => document.getElementById(id);
  const library = {
    'Chest': ['Bench press', 'Dumbbell fly', 'Incline press', 'Push-up'],
    'Back': ['Pull-up', 'Lat pulldown', 'Dumbbell row', 'Seated cable row'],
    'Legs': ['Squat', 'Leg press', 'Lunge', 'Calf raise', 'Leg extension', 'Leg curl'],
    'Glutes': ['Deadlift', 'Romanian deadlift', 'Hip thrust', 'Glute bridge'],
    'Shoulders': ['Overhead press', 'Lateral raise', 'Reverse fly'],
    'Arms': ['Biceps curl', 'Hammer curl', 'Triceps extension', 'Triceps pushdown'],
    'Core': ['Crunch', 'Leg raise', 'Russian twist', 'Dead bug']
  };
  const select = $('liftChoice');
  const list = $('liftList');
  function filter() {
    const q = $('liftSearch').value.trim().toLowerCase();
    select.replaceChildren();
    for (const [group, names] of Object.entries(library)) {
      for (const name of names) {
        const label = group+' · '+name;
        if (label.toLowerCase().includes(q)) select.add(new Option(label,name));
      }
    }
    $('addLift').disabled = !select.length;
    if (!select.length) select.add(new Option('No matching exercises',''));
  }
  $('liftSearch').oninput = filter;
  filter();
  function addSet(block) {
    const sets = block.querySelector('.zf-set-list');
    const prev = sets.lastElementChild;
    const row = document.createElement('div');
    row.className = 'zf-set';
    row.innerHTML = '<label>Reps<input type="number" required min="1" max="9999"></label>' +
      '<label>Weight (kg)<input type="number" required min="0" max="2000" step="0.01"></label>' +
      '<button type="button" aria-label="Remove set">×</button>';
    const [reps, kg] = row.querySelectorAll('input');
    reps.value = prev?.querySelector('input').value ?? 10;
    kg.value = prev?.querySelectorAll('input')[1].value ?? 0;
    row.querySelector('button').onclick = () => {
      row.remove();
      if (!sets.childElementCount) block.remove();
    };
    sets.append(row);
  }
  $('addLift').onclick = () => {
    const existing = Array.from(list.children).find(block => block.dataset.name === select.value);
    if (existing) return addSet(existing);
    const block = document.createElement('div');
    block.className = 'zf-lift';
    block.dataset.name = select.value;
    block.innerHTML = '<strong></strong><div class="zf-set-list"></div><button type="button">+ Add set</button>';
    block.querySelector('strong').textContent = select.value;
    block.querySelector('button').onclick = () => addSet(block);
    list.append(block);
    addSet(block);
  };
  function activityChanged() {
    $('strengthLog').hidden = $('exercise').value !== 'Weight Training';
    $('distanceField').hidden = !['Running','Cycling'].includes($('exercise').value);
  }
  $('exercise').addEventListener('change',activityChanged);
  activityChanged();
  function readSets() {
    if ($('strengthLog').hidden) return [];
    for (const field of list.querySelectorAll('input')) if (!field.reportValidity()) return null;
    return Array.from(list.children, block => ({
      name:block.dataset.name,
      sets:Array.from(block.querySelectorAll('.zf-set'), row => {
        const [reps,kg] = row.querySelectorAll('input');
        return {reps:reps.valueAsNumber, kg:kg.valueAsNumber};
      })
    }));
  }

  const seconds = $('restSeconds');
  const key = 'zenfitRestTimer';
  let state = JSON.parse(zenfitStorage.getItem(key) || 'null');
  if (state) seconds.value = state.duration;
  function store() {
    if (state) zenfitStorage.setItem(key,JSON.stringify(state));
    else zenfitStorage.removeItem(key);
  }
  function refresh() {
    const left = state?.until ? Math.max(0,state.until-Date.now()) :
      state?.remaining ?? (seconds.valueAsNumber || 0)*1000;
    const n = Math.ceil(left/1000);
    $('restReadout').textContent = [Math.floor(n/60),n%60].map(x=>String(x).padStart(2,'0')).join(':');
    if (state?.until && !left) {
      state = null;
      store();
      $('restMessage').textContent = 'Rest complete. Ready for the next set.';
      clearInterval(tick);
    }
    seconds.disabled = !!state;
    $('restToggle').textContent = state?.until ? 'Pause' : state ? 'Resume' : 'Start';
  }
  let tick;
  function resetTimer() {
    clearInterval(tick);
    state = null;
    store();
    $('restMessage').textContent = '';
    refresh();
  }
  function startTick() {
    clearInterval(tick);
    if (state?.until) tick = setInterval(refresh,200);
    refresh();
  }
  $('restToggle').onclick = () => {
    if (!seconds.reportValidity()) return;
    $('restMessage').textContent = '';
    if (state?.until) {
      state.remaining = Math.max(0,state.until-Date.now());
      state.until = null;
    } else {
      const duration = seconds.valueAsNumber;
      state = {duration,until:Date.now()+(state?.remaining ?? duration*1000)};
    }
    store();
    startTick();
  };
  $('restReset').onclick = resetTimer;
  seconds.oninput = refresh;
  startTick();
  function load(lifts) {
    list.replaceChildren();
    $('liftSearch').value='';
    filter();
    for (const lift of lifts) {
      select.value=lift.name;
      if (!select.value) continue;
      for (const set of lift.sets) {
        $('addLift').click();
        const [reps,kg]=list.lastElementChild.querySelectorAll('.zf-set:last-child input');
        reps.value=set.reps;
        kg.value=set.kg;
      }
    }
  }
  const routines=JSON.parse(zenfitStorage.getItem('zenfitRoutines') || '[]');
  for (const routine of routines) $('routineList').add(new Option(routine.name,routine.name));
  $('routineList').onchange=()=>{
    const routine=routines.find(item=>item.name===$('routineList').value);
    if (routine) load(routine.lifts);
  };
  $('saveRoutine').onclick=()=>{
    const lifts=readSets();
    if (!lifts?.length) return alert('Add an exercise and fill in its sets first.');
    const name=prompt('Routine name')?.trim();
    if (!name) return;
    const existing=routines.find(item=>item.name===name);
    if (existing) {
      if (!confirm('Replace the existing routine?')) return;
      existing.lifts=lifts;
    } else {
      routines.push({name,lifts});
      $('routineList').add(new Option(name,name));
    }
    $('routineList').value=name;
    zenfitStorage.setItem('zenfitRoutines',JSON.stringify(routines));
  };
  return {readSets,resetTimer,load};
})();
