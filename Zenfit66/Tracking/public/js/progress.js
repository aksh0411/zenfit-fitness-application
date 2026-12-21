(() => {
  const $ = id => document.getElementById(id);
  const read = (key, fallback = {}) => JSON.parse(zenfitStorage.getItem(key) || 'null') ?? fallback;
  const save = (key, value) => zenfitStorage.setItem(key, JSON.stringify(value));
  const dateKey = date => date.toLocaleDateString('sv-SE');
  function dayBefore(day, offset) {
    const date = new Date(day + 'T12:00:00');
    date.setDate(date.getDate() - offset);
    return dateKey(date);
  }
  const label = day => new Date(day + 'T12:00:00').toLocaleDateString(undefined, {month:'short',day:'numeric'});
  const sleepText = minutes => Math.floor(minutes/60) + 'h ' + minutes%60 + 'm';
  const workouts = () => read('zenfitWorkouts', []).filter(entry => !entry.simulated);
  const duration = entry => entry.durationSeconds ?? (parseFloat(entry.durationText) || 0) * 60;
  function element(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }
  function stats(container, entries) {
    container.replaceChildren();
    for (const [name, value] of entries) {
      const box = document.createElement('div');
      box.append(element('span', name),element('strong', value));
      container.append(box);
    }
  }

  function setupHistory() {
    const miles = read('zenfitPrefs').units === 'mi';
    const formatDistance = km => +(miles ? km/1.609344 : Number(km)).toFixed(2)+(miles?' mi':' km');
    const filter = $('trainingFilter');
    let limit = 8;
    const entries = workouts().sort((a,b) => b.recordedAt - a.recordedAt);
    for (const name of new Set(entries.map(item => item.name))) filter.add(new Option(name,name));
    function render() {
      const visible = entries.filter(item => !filter.value || item.name === filter.value);
      const best = key => visible.reduce((max,item) => Math.max(max,key(item)),0);
      stats($('trainingRecords'), [
        ['Sessions',visible.length],
        ['Longest',visible.length ? +(best(duration)/60).toFixed(1) + ' min' : '—'],
        ['Farthest',best(item => Number(item.distanceKm)) ? formatDistance(best(item => Number(item.distanceKm))) : '—']
      ]);
      const list = $('trainingList');
      list.replaceChildren();
      if (!visible.length) list.append(element('li','Your saved workouts will appear here.'));
      for (const item of visible.slice(0,limit)) {
        const row = document.createElement('li');
        const info = document.createElement('div');
        info.append(element('strong',item.name),element('small',new Date(item.recordedAt).toLocaleString()));
        const details = [item.durationText, item.distanceKm > 0 ? formatDistance(item.distanceKm) : '', item.calories+' kcal'];
        row.append(info,element('span',details.filter(Boolean).join(' · ')));
        if (item.lifts?.length) {
          const log = document.createElement('details');
          log.className = 'zf-sets';
          const count = item.lifts.reduce((n, lift) => n + lift.sets.length, 0);
          log.append(element('summary',count + (count === 1 ? ' set' : ' sets') + ' · View exercises'));
          for (const lift of item.lifts) {
            log.append(element('strong',lift.name));
            log.append(element('p',lift.sets.map(set => set.reps + ' reps × ' +
              (set.kg ? set.kg + ' kg' : 'bodyweight')).join(' · ')));
          }
          row.append(log);
        }
        if (Array.from($('exercise').options).some(o=>o.value===item.name)) {
          const repeat = element('button','Repeat workout');
          repeat.type = 'button';
          repeat.onclick = () => {
            $('exercise').value = item.name;
            $('exercise').dispatchEvent(new Event('change'));
            $('duration').value = +(duration(item)/60).toFixed(1);
            $('distance').value = item.distanceKm || 0;
            strengthLog.load(item.lifts || []);
            $('exercise').focus();
          };
          const edit = element('button','Edit');
          const remove = element('button','Delete');
          const actions = element('div','');
          actions.className='local-row';
          const fill = repeat.onclick;
          repeat.onclick = ()=>{
            delete $('saveWorkout').dataset.edit;
            $('saveWorkout').textContent='Save Workout';
            fill();
          };
          edit.onclick = ()=>{
            fill();
            $('saveWorkout').dataset.edit=item.recordedAt;
            $('saveWorkout').textContent='Update workout';
          };
          remove.onclick = async()=>{
            if(!confirm('Delete this workout and subtract it from your totals?'))return;
            updateWorkoutHistory(item,null);
            await zenfitStorage.flush().catch(console.warn);
            location.reload();
          };
          actions.append(repeat,edit,remove);
          row.append(actions);
        }
        list.append(row);
      }
      $('moreSessions').hidden = visible.length <= limit;
    }
    filter.onchange = () => { limit = 8; render(); };
    $('moreSessions').onclick = () => { limit += 8; render(); };
    render();
  }

  function overview() {
    const today = dateKey(new Date());
    const entries = workouts();
    const days = new Set(entries.map(entry => dateKey(new Date(entry.recordedAt))));
    let current = 0, best = 0, run = 0, previous;
    for (const day of [...days].sort()) {
      run = dayBefore(day,1) === previous ? run + 1 : 1;
      best = Math.max(run,best);
      previous = day;
    }
    let cursor = days.has(today) ? today : dayBefore(today,1);
    while (days.has(cursor)) {
      current++;
      cursor = dayBefore(cursor,1);
    }
    const countDays = n => n + (n === 1 ? ' day' : ' days');
    stats($('streakStats'),[['Current',countDays(current)],['Best',countDays(best)],['Active days',days.size]]);
    const badges = $('trainingBadges');
    badges.replaceChildren();
    const milestones = [
      ['First workout', entries.length >= 1], ['3-day streak',best >= 3],
      ['7-day streak',best >= 7], ['10 workouts',entries.length >= 10],
      ['50 workouts',entries.length >= 50]
    ];
    for (const [name,earned] of milestones) {
      const badge = element('span', earned ? '✓ '+name : name);
      badge.classList.toggle('earned',earned);
      badge.setAttribute('aria-label', name + (earned ? ' earned' : ' locked'));
      badges.append(badge);
    }
    const sleep = read('zenfitSleepData')[today];
    const water = read('zenfitWaterIntake')[today] || 0;
    $('healthSummary').textContent = 'Sleep ' + (sleep == null ? '—' : sleepText(sleep)) + '  ·  Water ' + water + ' ml  ·  Health log →';
  }

  function drawTrend(title, dates, values, format) {
    const plot = document.createElement('article');
    const points = [];
    values.forEach((value,i) => {
      if (Number.isFinite(value)) points.push({i,value});
    });
    plot.append(element('h3',title));
    if (!points.length) {
      plot.append(element('p','No entries in this period.'));
      return plot;
    }
    const last = points.at(-1);
    plot.append(element('p',format(last.value)+' · '+label(dates[last.i])));
    const numbers = points.map(point => point.value);
    const high = Math.max(...numbers), low = Math.min(...numbers);
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 300 90');
    svg.setAttribute('role','img');
    const summary = [];
    for (const point of points) {
      point.x = 9 + point.i * 282 / (dates.length-1);
      point.y = high === low ? 45 : 78 - (point.value-low)*66/(high-low);
      summary.push(label(dates[point.i])+' '+format(point.value));
    }
    svg.setAttribute('aria-label',title+': '+summary.join(', '));
    const line = document.createElementNS(svg.namespaceURI,'polyline');
    line.setAttribute('points',points.map(p => p.x+','+p.y).join(' '));
    svg.append(line);
    points.forEach((point,i) => {
      const dot = document.createElementNS(svg.namespaceURI,'circle');
      dot.setAttribute('cx',point.x);
      dot.setAttribute('cy',point.y);
      dot.setAttribute('r',points.length > 30 ? 2 : 4);
      const tooltip = document.createElementNS(svg.namespaceURI,'title');
      tooltip.textContent = summary[i];
      dot.append(tooltip);
      svg.append(dot);
    });
    const axis = element('div','');
    axis.className = 'z-row';
    axis.append(element('small',label(dates[0])),element('small',label(dates.at(-1))));
    const details = document.createElement('details');
    details.append(element('summary','View '+points.length+(points.length === 1 ? ' entry' : ' entries')));
    for (const text of summary.reverse()) details.append(element('div',text));
    plot.append(svg,axis,details);
    return plot;
  }

  function renderSleepGraph() {
    const history = read('zenfitSleepData');
    const end = dayBefore(dateKey(new Date()), Number($('sleepTimeframeBtn').value));
    const days = Array.from({length:7}, (_,i) => dayBefore(end,6-i));
    const entries = days.filter(day => Number.isFinite(history[day]));
    const latest = entries.at(-1);
    $('sleepTotal').textContent = latest ? sleepText(history[latest]) : '—';
    $('sleepDay').textContent = latest ? label(latest) : 'No entries';
    $('sleepRange').textContent = label(days[0])+' – '+label(end)+' · '+(latest
      ? entries.length+' of 7 nights logged' : 'Add sleep in the daily log below.');

    const container = $('sleepChartContainer');
    const width = Math.max(300,container.clientWidth);
    const compact = width < 460;
    const bottom = container.clientHeight - 25;
    const topHours = Math.max(10,...entries.map(day => Math.ceil(history[day]/120)*2));
    const y = hours => bottom - hours/topHours*(bottom-34);
    let grid = '', markers = '', line = '', area = '';
    for (let h=0; h<=topHours; h+=topHours>12 ? 4 : 2) {
      grid += `<line x1="32" x2="${width-16}" y1="${y(h)}" y2="${y(h)}" stroke="#e9eff4"/>
        <text x="24" y="${y(h)+4}" text-anchor="end">${h}h</text>`;
    }
    // Start a new curve after a missing night so gaps never imply zero sleep.
    let previous;
    days.forEach((day,i) => {
      const x = 38+i*(width-71)/6;
      const weekday = new Date(day+'T12:00:00').toLocaleDateString(undefined,{weekday:'short'});
      grid += `<text x="${x}" y="${bottom+20}">${weekday}</text>`;
      if (!entries.includes(day)) {
        previous = null;
        return;
      }
      const cy = y(history[day]/60);
      const value = sleepText(history[day]);
      const active = day === latest;
      if (previous) {
        const mid = (x+previous.x)/2;
        const curve = `C${mid} ${previous.cy} ${mid} ${cy} ${x} ${cy}`;
        line += curve;
        area += `M${previous.x} ${previous.cy}${curve}V${bottom}H${previous.x}Z`;
      } else line += `M${x} ${cy}`;
      previous = {x,cy};
      markers += `<circle cx="${x}" cy="${cy}" r="${active?6:5}" fill="${active?'#00838f':'#00bcd4'}" stroke="white" stroke-width="2">
        <title>${label(day)} · ${value}</title></circle>`;
      if (active) markers += `<rect x="${x-30}" y="${cy-33}" width="60" height="22" rx="11" fill="#00838f"/>
        <text x="${x}" y="${cy-18}" fill="white" font-weight="700">${value}</text>`;
      else if (!compact) markers += `<text x="${x}" y="${cy-11}">${value}</text>`;
      else markers += `<text x="${x}" y="${cy-10}" font-size="9">${Math.floor(history[day]/60)}:${String(history[day]%60).padStart(2,'0')}</text>`;
    });
    container.innerHTML = `<svg class="sleep-chart-svg" role="img" viewBox="0 0 ${width} ${container.clientHeight}"
      text-anchor="middle" font-size="11" fill="#52677b">
      <defs><linearGradient id="sleepGradient" x2="0" y2="1">
        <stop stop-color="#00bcd4" stop-opacity=".25"/><stop offset="1" stop-color="#00bcd4" stop-opacity="0"/>
      </linearGradient></defs>
      ${grid}<path d="${area}" fill="url(#sleepGradient)"/>
      <path d="${line}" stroke="#00bcd4" stroke-width="3" fill="none"/>${markers}</svg>`;
    container.firstChild.setAttribute('aria-label', 'Sleep by night. '+days.map(day =>
      label(day)+' '+(entries.includes(day) ? sleepText(history[day]) : 'unlogged')).join(', '));
  }

  function trends() {
    const count = Number($('trendPeriod').value);
    const dates = Array.from({length:count},(_,i) => dayBefore(dateKey(new Date()),count-1-i));
    renderSleepGraph();
    const sleep = read('zenfitSleepData'), water = read('zenfitWaterIntake'), measures = read('zenfitMeasurements');
    const weights = Object.keys(measures).sort().filter(day => measures[day]?.weight > 0);
    const prior = weights.at(-2), newest = weights.at(-1);
    const delta = prior && measures[newest].weight - measures[prior].weight;
    $('weightDelta').textContent = prior
      ? (delta > 0 ? '+' : '') + delta.toFixed(1) + ' kg from ' + label(prior) + ' to ' + label(newest)
      : 'Log two dates to compare weight.';
    $('healthTrends').replaceChildren(
      drawTrend('Sleep',dates,dates.map(day => sleep[day]),sleepText),
      drawTrend('Water',dates,dates.map(day => water[day]),n => n+' ml'),
      drawTrend('Weight',dates,dates.map(day => measures[day]?.weight || null),n => n+' kg'),
      drawTrend('BMI',dates,dates.map(day => Number(measures[day]?.bmi) || null),n => n.toFixed(1))
    );
  }

  function setupDailyLog() {
    const date = $('logDate');
    date.max = date.value = dateKey(new Date());
    const sleep = $('sleepForm').elements, water = $('waterForm').elements, measure = $('measureForm').elements;
    function load() {
      const day = date.value;
      const record = read('zenfitMeasurements')[day] || {};
      const profile = day === dateKey(new Date()) ? read('zenfit_user') : {};
      const minutes = read('zenfitSleepData')[day];
      sleep.hours.value = minutes == null ? '' : Math.floor(minutes/60);
      sleep.minutes.value = minutes == null ? 0 : minutes%60;
      water.water.value = read('zenfitWaterIntake')[day] || 0;
      water.goal.value = read('zenfitWaterGoal',3000);
      $('waterBar').max = water.goal.valueAsNumber;
      $('waterBar').value = water.water.valueAsNumber;
      $('waterSummary').textContent = water.water.value+' / '+water.goal.value+' ml';
      $('waterGoalText').textContent = water.goal.value+' ml / day';
      measure.weight.value = record.weight || profile.weight || '';
      measure.height.value = record.height || profile.height || '';
      $('measureSummary').textContent = record.bmi ? 'BMI '+record.bmi : 'Enter your height and weight.';
      $('logFeedback').textContent = '';
    }
    function commit(key, value, message) {
      const history = read(key);
      history[date.value] = value;
      save(key,history);
      trends();
      $('logFeedback').textContent = message+' saved for '+label(date.value)+'.';
    }
    date.onchange = () => { if (date.reportValidity()) load(); };
    $('sleepForm').onsubmit = event => {
      event.preventDefault();
      if (!date.reportValidity()) return;
      const minutes = sleep.hours.valueAsNumber*60 + sleep.minutes.valueAsNumber;
      if (minutes > 1440) {
        $('logFeedback').textContent = 'Enter at most 24 hours.';
        return;
      }
      commit('zenfitSleepData',minutes,'Sleep');
    };
    $('addGlass').onclick = () => {
      water.water.value = (water.water.valueAsNumber || 0)+250;
      $('waterForm').requestSubmit();
    };
    $('waterForm').onsubmit = event => {
      event.preventDefault();
      if (!date.reportValidity()) return;
      save('zenfitWaterGoal',water.goal.valueAsNumber);
      commit('zenfitWaterIntake',water.water.valueAsNumber,'Water');
      $('waterBar').max = water.goal.valueAsNumber;
      $('waterBar').value = water.water.valueAsNumber;
      $('waterSummary').textContent = water.water.value+' / '+water.goal.value+' ml';
      $('waterGoalText').textContent = water.goal.value+' ml / day';
    };
    $('measureForm').onsubmit = event => {
      event.preventDefault();
      if (!date.reportValidity()) return;
      const height = measure.height.valueAsNumber, weight = measure.weight.valueAsNumber;
      const bmi = (weight/(height/100)**2).toFixed(1);
      const record = {height,weight,bmi};
      commit('zenfitMeasurements',record,'Measurements');
      $('measureSummary').textContent = 'BMI '+bmi;
      if (date.value === dateKey(new Date())) {
        for (const key of ['zenfit_user','zenfitProfile']) save(key,{...read(key),...record});
        setupUserInfo(read('zenfit_user'));
      }
    };
    $('trendPeriod').onchange = trends;
    $('sleepTimeframeBtn').onchange = renderSleepGraph;
    new ResizeObserver(renderSleepGraph).observe($('sleepChartContainer'));
    document.addEventListener('measurementchange', () => { load(); trends(); });
    load();
    trends();
  }

  document.addEventListener('DOMContentLoaded', () => {
    if ($('trainingHistory')) setupHistory();
    if ($('dailyLog')) setupDailyLog();
    if ($('trainingOverview')) {
      overview();
      window.addEventListener('storage',event=>{
        if (/:zenfit(Workouts|SleepData|WaterIntake)$/.test(event.key)) overview();
      });
      document.addEventListener('activityreset',overview);
    }
  });
})();
