(() => {
  const $ = id => document.getElementById(id);
  const user = JSON.parse(zenfitStorage.getItem('zenfit_user'));
  $('accountName').textContent = user.fullName+' · '+user.email;
  if (zenfitStorage.guest) {
    $('accountName').textContent = 'Guest mode · Saved only in this browser';
    $('issueCode').closest('section').hidden = true;
    $('deleteForm').closest('section').hidden = true;
    $('guestControls').hidden = false;
    $('exitGuest').onclick = logoutZenfit;
    $('clearGuest').onclick = () => {
      if (!confirm('Delete all guest records on this browser? This cannot be undone.')) return;
      zenfitStorage.clearLocal();
      logoutZenfit();
    };
  }
  const prefs = JSON.parse(zenfitStorage.getItem('zenfitPrefs') || '{}');
  const fields = $('preferences').elements;
  fields.units.value = prefs.units || 'km';
  fields.distance.value = prefs.distance || 5;
  fields.sessions.value = prefs.sessions || 5;
  function bind(id, action) {
    const node = $(id);
    node.addEventListener(node.tagName === 'FORM' ? 'submit' : 'click',async event=>{
      event.preventDefault();
      const button = node.querySelector('button') || node;
      if (button.disabled) return;
      button.disabled = true;
      $('settingsStatus').textContent = '';
      try {
        const message = await action(node);
        if (message) $('settingsStatus').textContent = message;
      } catch (error) { $('settingsStatus').textContent = error.message; }
      finally { button.disabled = false; }
    });
  }
  bind('preferences',async()=>{
    zenfitStorage.setItem('zenfitPrefs',JSON.stringify({units:fields.units.value,distance:fields.distance.valueAsNumber,sessions:fields.sessions.valueAsNumber}));
    await zenfitStorage.flush();
    return 'Preferences saved.';
  });
  bind('issueCode',async form=>{
    const result = await accountRequest('recovery',{id:user.id,currentPassword:form.elements.secret.value});
    form.reset();
    $('newCode').textContent = result.code;
    $('newCode').hidden = false;
    return 'Save the replacement code now. It is shown only once.';
  });
  bind('revokeSessions',async()=>{
    await accountRequest('revoke',{id:user.id});
    return 'Other sessions signed out.';
  });
  bind('deleteForm',async form=>{
    if (!confirm('Permanently delete this account and its synced records?')) return;
    await zenfitStorage.flush();
    await accountRequest('delete-account',{id:user.id,currentPassword:form.elements.secret.value,confirm:form.elements.confirmation.value});
    zenfitStorage.clearLocal();
    location.replace('/login.html');
  });

  const encode = text => new TextEncoder().encode(text);
  async function backupKey(salt) {
    const password = $('backupPassword').value;
    if (password.length < 12) throw Error('Enter a backup passphrase of at least 12 characters.');
    const key = await crypto.subtle.importKey('raw',encode(password),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},key,
      {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  const localKeys = ['zenfit_gps_sessions','zenfitProfilePhoto'];
  bind('backup',async()=>{
    await zenfitStorage.flush();
    let records;
    if (zenfitStorage.guest) records = zenfitStorage.snapshot();
    else {
      const response = await fetch('/api/records');
      if (!response.ok) throw Error('Sign in again before exporting.');
      records = await response.json();
    }
    if (JSON.parse(records.zenfit_user || '{}').id !== user.id) throw Error('Refresh before exporting.');
    for (const key of localKeys) {
      const value = zenfitStorage.getItem(key);
      if (value !== null) records[key] = value;
    }
    delete records.zenfitRestTimer;
    for (const key of ['zenfitProfile','zenfit_user']) {
      const data = JSON.parse(records[key] || '{}');
      for (const field of ['password','id','email','name','fullName']) delete data[field];
      records[key] = JSON.stringify(data);
    }
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await crypto.subtle.encrypt({name:'AES-GCM',iv},await backupKey(salt),
      encode(JSON.stringify({version:1,records})));
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([salt,iv,encrypted]));
    link.download = 'zenfit-'+new Date().toISOString().slice(0,10)+'.zenfit';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),10000);
    $('backupPassword').value = '';
    return 'Encrypted backup created.';
  });
  bind('restore',async()=>{
    const file = $('restoreFile').files[0];
    if (!file || file.size > 12000000) throw Error('Choose a .zenfit backup up to 12 MB.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const key = await backupKey(bytes.slice(0,16));
    let payload;
    try {
      const plain = await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(16,28)},key,bytes.slice(28));
      payload = JSON.parse(new TextDecoder().decode(plain));
    } catch { throw Error('Incorrect passphrase or damaged backup. Nothing changed.'); }
    const records = payload.records;
    if (payload.version !== 1 || !records || Object.entries(records).some(([k,v]) =>
      !/^(zenfit[A-Za-z_]+|meals:\d{4}-\d{1,2}-\d{1,2})$/.test(k) || typeof v !== 'string' || /[<>]/.test(v))) {
      throw Error('Unsupported backup. Nothing changed.');
    }
    const identity = {name:user.fullName,email:user.email};
    records.zenfit_user = JSON.stringify({...JSON.parse(records.zenfit_user),...identity,id:user.id,fullName:user.fullName});
    records.zenfitProfile = JSON.stringify({...JSON.parse(records.zenfitProfile),...identity});
    if (!confirm('Restore '+Object.keys(records).length+' record groups? Matching groups will be replaced. Other records stay unchanged.')) return;
    await zenfitStorage.flush();
    const changes = Object.fromEntries(Object.entries(records).filter(([name])=>!localKeys.includes(name)));
    if (zenfitStorage.guest) {
      for (const [key,value] of Object.entries(changes)) zenfitStorage.setItem(key,value);
    } else await accountRequest('records',{id:user.id,changes});
    for (const name of localKeys) if (name in records) zenfitStorage.setItem(name,records[name]);
    location.replace('/dashboard.html');
  });
})();
