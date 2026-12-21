window.zenfitPlan = (() => {
  const $ = id => document.getElementById(id);
  const key = 'zenfitPlan';
  const today = () => new Date().toLocaleDateString('sv-SE');
  let selected = today();
  const dateOf = day => new Date(day+'T12:00:00');
  const dateLabel = day => dateOf(day).toLocaleDateString(undefined,{month:'short',day:'numeric'});
  function offset(day,n) {
    const date = dateOf(day);
    date.setDate(date.getDate()+n);
    return date.toLocaleDateString('sv-SE');
  }
  const items = () => JSON.parse(zenfitStorage.getItem(key) || '[]')
    .sort((a,b) => (a.day+a.time).localeCompare(b.day+b.time));
  const dueTime = item => item.snoozed || new Date(item.day+'T'+item.time).getTime()-item.lead*60000;
  const isDue = item => !item.done && !item.dismissed && item.lead >= 0 && dueTime(item) <= Date.now();
  function save(entries) {
    zenfitStorage.setItem(key,JSON.stringify(entries));
    render();
    checkDue();
  }
  function update(id,changes) {
    save(items().map(entry => entry.id === id ? {...entry,...changes} : entry));
  }
  function make(tag,text) {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  }
  function action(title,handler) {
    const button = make('button',title);
    button.type = 'button';
    button.onclick = handler;
    return button;
  }
  const editor = $('planEditor');
  const form = $('eventForm');
  function durationField() {
    const workout = form.elements.activity.selectedOptions[0].parentElement.label === 'Workout';
    $('minutesField').hidden = !workout;
    form.elements.minutes.disabled = !workout;
  }
  function edit(item) {
    form.reset();
    form.dataset.id = item?.id || '';
    $('eventHeading').textContent = item ? 'Edit plan' : 'Add to plan';
    form.elements.day.value = selected;
    form.elements.time.value = '08:00';
    if (item) {
      for (const field of ['activity','day','time','note','lead','minutes']) {
        form.elements[field].value = field === 'minutes' ? item.minutes || 30 : item[field];
      }
    } else if (selected === today()) {
      const next = new Date(Date.now()+30*60000);
      form.elements.day.value = next.toLocaleDateString('sv-SE');
      form.elements.time.value = next.toTimeString().slice(0,5);
    }
    durationField();
    editor.showModal();
  }
  function agendaRow(item, notification = false) {
    const row = make('div','');
    row.className = 'zf-event';
    const text = make('div','');
    const title = (notification ? dateLabel(item.day)+' · ' : '') + item.time + ' · ' + item.activity;
    text.append(make('strong',title+(item.minutes ? ' · '+item.minutes+' min' : '')));
    if (item.note) text.append(make('p',item.note));
    if (item.done) text.append(make('small','Completed'));
    else if (item.snoozed && !isDue(item) && !item.dismissed) {
      text.append(make('small','Snoozed until '+new Date(item.snoozed).toLocaleTimeString()));
    }
    const actions = make('div','');
    actions.className = 'zf-actions';
    if (item.minutes && !item.done) {
      const start = make('a','Start');
      start.href = 'workout.html?plan='+encodeURIComponent(item.id);
      actions.append(start);
    }
    actions.append(action(item.done ? 'Reopen' : 'Done',() => update(item.id,{done:!item.done})));
    if (notification) {
      actions.append(action('Snooze 10 min',()=>update(item.id,{snoozed:Date.now()+600000})),
        action('Dismiss',()=>update(item.id,{dismissed:true})));
    } else {
      actions.append(action('Edit',()=>edit(item)),action('Remove',()=>{
        if (confirm('Remove this entry from your plan?')) save(items().filter(entry=>entry.id!==item.id));
      }));
    }
    row.append(text,actions);
    return row;
  }
  function render() {
    if (!$('weekDays')) return;
    const entries = items();
    const monday = offset(selected,-((dateOf(selected).getDay()+6)%7));
    $('weekLabel').textContent = dateLabel(monday)+' – '+dateLabel(offset(monday,6))+', '+dateOf(selected).getFullYear();
    $('weekDays').replaceChildren();
    for(let i=0;i<7;i++) {
      const day = offset(monday,i);
      const events = entries.filter(item=>item.day===day);
      const button = action('',()=>{selected=day;render();});
      button.setAttribute('aria-pressed',String(selected===day));
      if (day === today()) button.setAttribute('aria-current','date');
      button.append(make('span',dateOf(day).toLocaleDateString('en-US',{weekday:'short'})),
        make('strong',dateOf(day).getDate()),make('small',events.length ?
          events.filter(item=>item.done).length+'/'+events.length : '–'));
      $('weekDays').append(button);
    }
    const dayEvents = entries.filter(item=>item.day===selected);
    $('dayAgenda').replaceChildren(...dayEvents.map(item=>agendaRow(item)));
    if (!dayEvents.length) $('dayAgenda').append(make('p','Nothing scheduled for '+dateLabel(selected)+'.'));
  }

  let visibleId;
  function checkDue() {
    const due = items().filter(isDue).sort((a,b)=>dueTime(a)-dueTime(b));
    const dot = document.querySelector('#notifBtn .notif-dot');
    if (dot) {
      dot.hidden = !due.length;
      $('notifBtn').setAttribute('aria-label','Notifications ('+due.length+' due)');
    }
    if ($('notificationCenter')?.open) {
      $('noticeList').replaceChildren(...due.map(item=>agendaRow(item,true)));
      if (!due.length) $('noticeList').append(make('p','You have no pending reminders.'));
    }
    const next = due[0];
    if (!next || $('notificationCenter')?.open) {
      $('zfNotice')?.remove();
      visibleId = null;
      return;
    }
    const id = JSON.stringify(next);
    if (visibleId === id) return;
    visibleId = id;
    $('zfNotice')?.remove();
    const box = make('aside','');
    box.id = 'zfNotice';
    box.setAttribute('role','status');
    box.append(make('strong','Reminder'),agendaRow(next,true));
    document.body.append(box);
  }

  if (form) {
    $('newEvent').onclick = () => edit();
    $('prevWeek').onclick = () => { selected=offset(selected,-7);render(); };
    $('nextWeek').onclick = () => { selected=offset(selected,7);render(); };
    $('thisWeek').onclick = () => { selected=today();render(); };
    form.elements.activity.onchange = durationField;
    form.onsubmit = event => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      data.minutes = Number(data.minutes || 0);
      data.lead = Number(data.lead);
      data.note = data.note.trim();
      const id = form.dataset.id;
      const entries = items();
      const previous = entries.find(item=>item.id===id);
      selected = data.day;
      editor.close();
      save([...entries.filter(item=>item.id!==id),
        {...data,id:id || crypto.randomUUID(),done:previous?.done || false}]);
    };
    document.querySelectorAll('.zf-dialog [data-close]').forEach(button => {
      button.onclick = () => button.closest('dialog').close();
    });
    render();
  }
  if ($('notifBtn') && $('notificationCenter')) {
    $('notifBtn').onclick = () => {
      $('notificationCenter').showModal();
      checkDue();
    };
    $('notificationCenter').onclose = checkDue;
  }
  const planId = new URLSearchParams(location.search).get('plan');
  const entry = items().find(item=>item.id===planId);
  if ($('exercise') && entry?.minutes && !entry.done) {
    $('exercise').value = entry.activity;
    $('exercise').dispatchEvent(new Event('change'));
    $('duration').value = entry.minutes;
  }
  checkDue();
  setInterval(checkDue,15000);
  document.addEventListener('visibilitychange',checkDue);
  window.addEventListener('storage',event=>{
    if (event.key?.endsWith(':'+key)) { render(); checkDue(); }
  });
  return {
    completeWorkout(name) {
      if (entry?.minutes && entry.activity === name) update(entry.id,{done:true});
    }
  };
})();
