/**
 * ZENFIT — Yoga Dashboard Script
 * Handles authentication check, user profile info, sidebar drawer toggle,
 * practice timer modal, and bookmark interactions.
 */

document.addEventListener('DOMContentLoaded', () => {
  // 1. Authentication Check via localStorage
  let currentUser = null;
  try {
    currentUser = JSON.parse(zenfitStorage.getItem('zenfit_user') || 'null');
  } catch (e) {
    currentUser = null;
  }

  if (!currentUser) {
    window.location.href = 'login.html';
    return;
  }

  initYogaDashboard(currentUser);
});

function initYogaDashboard(user) {
  setupUserInfo(user);
  setupSidebarToggle();
  setupLogout();
  setupBottomTabs();
  setupPracticeModal();
  setupBookmarks();
}

function setupUserInfo(user) {
  const fullName = user.fullName || user.name || 'User';
  const avatarInitials = fullName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();

  const headerAvatarEl = document.getElementById('headerAvatarText');
  if (headerAvatarEl) {
    headerAvatarEl.textContent = avatarInitials;
  }

  const sidebarAvatarEl = document.getElementById('sidebarAvatar');
  if (sidebarAvatarEl) {
    sidebarAvatarEl.textContent = avatarInitials;
  }

  const sidebarNameEl = document.getElementById('sidebarUserName');
  if (sidebarNameEl) {
    sidebarNameEl.textContent = fullName;
  }

  const sidebarBadgeEl = document.getElementById('sidebarUserBadge');
  if (sidebarBadgeEl) {
    sidebarBadgeEl.textContent = zenfitStorage.guest ? '' : '👑 Pro Member 👋';
  }
}

/* ================= SIDEBAR TOGGLE ================= */
function openSidebar() {
  document.body.classList.add('sidebar-open');
}

function closeSidebar() {
  document.body.classList.remove('sidebar-open');
}

function setupSidebarToggle() {
  const hamburgerBtn = document.getElementById('hamburgerBtn');
  const closeBtn = document.getElementById('sidebarCloseBtn');
  const backdrop = document.getElementById('sidebarBackdrop');

  if (hamburgerBtn) {
    hamburgerBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (document.body.classList.contains('sidebar-open')) {
        closeSidebar();
      } else {
        openSidebar();
      }
    });
  }

  if (closeBtn) {
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeSidebar();
    });
  }

  if (backdrop) {
    backdrop.addEventListener('click', () => {
      closeSidebar();
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeSidebar();
    }
  });
}

/* ================= LOGOUT ================= */
function setupLogout() {
  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      if (confirm('Log out of ZENFIT?')) {
        logoutZenfit();
      }
    });
  }
}

/* ================= BOTTOM TABS ================= */
function setupBottomTabs() {
  const tabs = document.querySelectorAll('.bottom-tabs .tab');
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
    });
  });
}

/* ================= PRACTICE MODAL ================= */
let practiceInterval = null;
let secondsRemaining = 60;

function setupPracticeModal() {
  const modal = document.getElementById('practiceModal');
  const modalTitle = document.getElementById('modalPoseTitle');
  const modalClose = document.getElementById('modalCloseBtn');
  const startBtns = document.querySelectorAll('.pose-card .btn-start-practice');
  const cue=document.getElementById('practiceCue');
  const history=JSON.parse(zenfitStorage.getItem('zenfitYoga')||'[]');
  const length=document.getElementById('poseLength');
  function showHistory(){
    const list=document.getElementById('practiceLog');
    list.replaceChildren();
    for(const item of history.slice().reverse()){
      const li=document.createElement('li');
      li.textContent=new Date(item.at).toLocaleString()+' · '+item.name+' · '+item.seconds+' s';
      list.append(li);
    }
    document.getElementById('practiceTotal').textContent=history.length+' completed · '+history.reduce((sum,item)=>sum+item.seconds,0)+' seconds';
  }
  showHistory();
  document.getElementById('breathe').onclick=()=>{
    modalTitle.textContent='Breathing';
    resetTimer();
    modal.classList.add('show');
  };
  const timerDisplay = document.getElementById('timerDisplay');
  const toggleTimerBtn = document.getElementById('toggleTimerBtn');

  if (!modal) return;

  startBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      const card = e.target.closest('.pose-card');
      const poseName = card ? card.querySelector('.pose-name').textContent : 'Yoga Practice';
      if (modalTitle) modalTitle.textContent = poseName;

      resetTimer();
      modal.classList.add('show');
    });
  });

  if (modalClose) {
    modalClose.addEventListener('click', () => {
      clearInterval(practiceInterval);
      modal.classList.remove('show');
    });
  }

  window.addEventListener('click', (e) => {
    if (e.target === modal) {
      clearInterval(practiceInterval);
      modal.classList.remove('show');
    }
  });

  if (toggleTimerBtn) {
    toggleTimerBtn.addEventListener('click', () => {
      if (practiceInterval) {
        clearInterval(practiceInterval);
        practiceInterval = null;
        toggleTimerBtn.textContent = 'Resume Timer';
      } else {
        if(!secondsRemaining)resetTimer();
        startTimer();
        toggleTimerBtn.textContent = 'Pause Timer';
      }
    });
  }

  function startTimer(){
    const end=Date.now()+secondsRemaining*1000;
    practiceInterval=setInterval(()=>{
      secondsRemaining=Math.max(0,Math.ceil((end-Date.now())/1000));
      updateTimerDisplay();
      if(modalTitle.textContent==='Breathing')cue.textContent=(Number(length.value)-secondsRemaining)%8<4?'Inhale':'Exhale';
      if(!secondsRemaining){
        clearInterval(practiceInterval);
        practiceInterval=null;
        timerDisplay.textContent='Done!';
        cue.textContent='Practice saved';
        toggleTimerBtn.textContent='Restart Timer';
        history.push({at:Date.now(),name:modalTitle.textContent,seconds:Number(length.value)});
        zenfitStorage.setItem('zenfitYoga',JSON.stringify(history));
        showHistory();
      }
    },250);
  }

  function resetTimer() {
    clearInterval(practiceInterval);
    practiceInterval = null;
    secondsRemaining=Number(length.value);
    cue.textContent=modalTitle.textContent==='Breathing'?'Follow the breathing cues':'Practice timer';
    updateTimerDisplay();
    if (toggleTimerBtn) toggleTimerBtn.textContent = 'Start Timer';
  }

  function updateTimerDisplay() {
    if (!timerDisplay) return;
    const mins = Math.floor(secondsRemaining / 60);
    const secs = secondsRemaining % 60;
    timerDisplay.textContent = `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  }
}

/* ================= BOOKMARKS ================= */
function setupBookmarks() {
  const bookmarkBtns = document.querySelectorAll('.btn-bookmark');
  const saved=new Set(JSON.parse(zenfitStorage.getItem('zenfitYogaSaved')||'[]'));
  const filter=document.getElementById('poseFilter');
  function applyFilter(){
    bookmarkBtns.forEach((btn,i)=>{
      const card=btn.closest('.pose-card');
      const difficulty=[0,1,4,6,8].includes(i)?'Intermediate':'Beginner';
      btn.classList.toggle('active',saved.has(i));
      btn.setAttribute('aria-pressed',String(saved.has(i)));
      card.style.display=filter.value==='All'||filter.value===difficulty||(filter.value==='Saved'&&saved.has(i))?'':'none';
    });
  }
  bookmarkBtns.forEach((btn,i)=>btn.onclick=()=>{
    if(saved.has(i))saved.delete(i);else saved.add(i);
    zenfitStorage.setItem('zenfitYogaSaved',JSON.stringify([...saved]));
    applyFilter();
  });
  filter.onchange=applyFilter;
  applyFilter();
}
