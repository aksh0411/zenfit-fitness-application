(() => {
  const $ = id => document.getElementById(id);
  let rows;
  const display = (day) => new Date(day+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'});
  function render() {
    const miles = JSON.parse(zenfitStorage.getItem('zenfitPrefs') || '{}').units === 'mi';
    const workouts = JSON.parse(zenfitStorage.getItem('zenfitWorkouts') || '[]').filter(w=>!w.simulated);
    const count = Number($('reportPeriod').value);
    rows = Array.from({length:count},(_,i)=>{
      const date = new Date();
      date.setDate(date.getDate()-count+1+i);
      const day = date.toLocaleDateString('sv-SE');
      return {day,sessions:0,minutes:0,km:0,kcal:0};
    });
    const byDay = new Map(rows.map(row=>[row.day,row]));
    for (const workout of workouts) {
      const day = new Date(workout.recordedAt).toLocaleDateString('sv-SE');
      const row = byDay.get(day);
      if (!row) continue;
      row.sessions++;
      row.minutes += (workout.durationSeconds/60 || parseFloat(workout.durationText) || 0);
      row.km += Number(workout.distanceKm)||0;
      row.kcal += Number(workout.calories)||0;
    }
    const dist = km => (miles ? km/1.609344 : km).toFixed(2)+(miles?' mi':' km');
    const total = name => rows.reduce((sum,r)=>sum+r[name],0);
    const stats = $('reportStats');
    stats.replaceChildren();
    for (const [label,value] of [['Sessions',total('sessions')],['Duration',Math.round(total('minutes'))+' min'],['Distance',dist(total('km'))]]) {
      const cell = document.createElement('div');
      const name = document.createElement('span'),number = document.createElement('strong');
      name.textContent=label;
      number.textContent=value;
      cell.append(name,number);
      stats.append(cell);
    }
    const days = $('reportDays');
    days.replaceChildren();
    for(const row of rows) {
      const button=document.createElement('button');
      button.textContent = Number(row.day.slice(-2));
      button.title = display(row.day);
      button.setAttribute('aria-label',button.title+' · '+row.sessions+' workouts');
      button.classList.toggle('active-day',row.sessions>0);
      button.onclick = ()=>{
        for(const b of days.children) b.setAttribute('aria-pressed',String(b===button));
        $('reportDetail').textContent = display(row.day)+' · '+row.sessions+' sessions · '+Math.round(row.minutes)+' min · '+dist(row.km)+' · '+Math.round(row.kcal)+' kcal';
      };
      days.append(button);
    }
    days.lastElementChild.click();
  }
  $('reportPeriod').onchange=render;
  $('reportDownload').onclick=()=>{
    const csv = ['Date,Sessions,Minutes,Distance (km),Estimated kcal',...rows.map(r=>[r.day,r.sessions,r.minutes.toFixed(1),r.km.toFixed(2),r.kcal].join(','))].join('\r\n');
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));
    a.download='zenfit-'+rows.at(-1).day+'.csv';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  };
  render();
  document.addEventListener('activityreset',render);
  window.addEventListener('storage',event=>{ if (/:zenfit(Workouts|Prefs)$/.test(event.key)) render(); });
})();
