document.addEventListener('DOMContentLoaded', () => {
  // 1. Authentication check via localStorage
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

  initHealthDashboard(currentUser);
});

function initHealthDashboard(user) {
  setupUserInfo(user);
  setupSidebarToggle();
  setupHeightRuler();
  setupLogout();
  setupBottomTabs();
}

/**
 * Setup sidebar toggle and backdrop
 */
function setupSidebarToggle() {
  const hamburgerBtn = document.getElementById('hamburgerBtn');
  const sidebarBackdrop = document.getElementById('sidebarBackdrop') || document.getElementById('sidebarOverlay');
  const sidebarCloseBtn = document.getElementById('sidebarCloseBtn') || document.getElementById('sidebarClose');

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
}

/**
 * Setup user information in header and sidebar
 */
function setupUserInfo(user) {
  let rawName = user.fullName || user.name || user.email || 'User';
  if (rawName.includes('@')) {
    const parts = rawName.split('@');
    if (parts[0]) rawName = parts[0].charAt(0).toUpperCase() + parts[0].slice(1);
  }
  const fullName = rawName;

  const avatarInitials = fullName
    .split(' ')
    .filter(Boolean)
    .map(n => n[0])
    .join('')
    .substring(0, 2)
    .toUpperCase() || 'U';

  // Header & Sidebar Initials
  const headerAvatarTextEl = document.getElementById('userAvatarBadgeText');
  if (headerAvatarTextEl) {
    headerAvatarTextEl.textContent = avatarInitials;
  } else {
    const headerAvatarEl = document.getElementById('userAvatarBadge');
    if (headerAvatarEl && headerAvatarEl.firstChild) headerAvatarEl.firstChild.textContent = avatarInitials;
  }

  const sidebarAvatarEl = document.getElementById('sidebarAvatar');
  if (sidebarAvatarEl) sidebarAvatarEl.textContent = avatarInitials;

  const sidebarNameEl = document.getElementById('sidebarUserName');
  if (sidebarNameEl) sidebarNameEl.textContent = fullName;

  const sidebarBadgeEl = document.getElementById('sidebarUserBadge');
  if (sidebarBadgeEl) {
    sidebarBadgeEl.textContent = zenfitStorage.guest ? '' : '👑 Pro Member 👋';
    sidebarBadgeEl.style.color = '#FF7043';
    sidebarBadgeEl.style.fontWeight = '600';
  }

  // Dynamic Height
  const heightValEl = document.getElementById('heightValueText');
  const floatingBadge = document.getElementById('heightFloatingBadge');
  const userHeight = parseFloat(user.height) || 175;
  if (heightValEl) heightValEl.textContent = Math.round(userHeight);
  if (floatingBadge) {
    floatingBadge.textContent = Math.round(userHeight);
    const minHeight = 150;
    const maxHeight = 190;
    const pct = Math.max(0, Math.min(100, ((userHeight - minHeight) / (maxHeight - minHeight)) * 100));
    floatingBadge.style.left = `${pct}%`;
  }

  // Dynamic Weight
  const weightValEl = document.getElementById('weightValueText');
  const userWeight = parseFloat(user.weight) || 72.0;
  if (weightValEl) weightValEl.textContent = Number(user.weight) ? userWeight.toFixed(1) : '—';
  if (!Number(user.height) || !Number(user.weight)) {
    if (!Number(user.height) && heightValEl) heightValEl.textContent = '—';
    document.getElementById('bmiValueText').textContent = '—';
    document.getElementById('bmiStatusBadge').textContent = 'Add measurements';
    document.getElementById('bmiPointer').hidden = true;
    return;
  }
  document.getElementById('bmiPointer').hidden = false;

  // Dynamic BMI Calculation
  let userBmi = parseFloat(user.bmi);
  if (!userBmi || isNaN(userBmi)) {
    const hM = userHeight / 100;
    userBmi = (userWeight / (hM * hM)).toFixed(1);
    user.bmi = userBmi;
  } else {
    userBmi = userBmi.toFixed(1);
  }

  const bmiValEl = document.getElementById('bmiValueText');
  if (bmiValEl) bmiValEl.textContent = userBmi;

  // BMI Category & Pointer Placement
  const bmiBadge = document.getElementById('bmiStatusBadge');
  const bmiPointer = document.getElementById('bmiPointer');
  let category = 'Normal';
  let badgeColor = '#15803D';
  let badgeBg = '#DCFCE7';
  let pct = 42;

  const bmiNum = parseFloat(userBmi);
  if (bmiNum < 18.5) {
    category = 'Underweight';
    badgeColor = '#1D4ED8';
    badgeBg = '#E0F2FE';
    pct = Math.max(5, (bmiNum / 18.5) * 20);
  } else if (bmiNum < 25) {
    category = 'Normal';
    badgeColor = '#15803D';
    badgeBg = '#DCFCE7';
    pct = 20 + ((bmiNum - 18.5) / (25 - 18.5)) * 40;
  } else if (bmiNum < 30) {
    category = 'Overweight';
    badgeColor = '#B45309';
    badgeBg = '#FEF3C7';
    pct = 60 + ((bmiNum - 25) / (30 - 25)) * 20;
  } else {
    category = 'Obese';
    badgeColor = '#B91C1C';
    badgeBg = '#FEE2E2';
    pct = Math.min(95, 80 + ((bmiNum - 30) / 10) * 15);
  }

  if (bmiBadge) {
    bmiBadge.textContent = category;
    bmiBadge.style.color = badgeColor;
    bmiBadge.style.backgroundColor = badgeBg;
  }

  if (bmiPointer) {
    bmiPointer.style.left = `${pct}%`;
  }
}

function openSidebar() {
  document.body.classList.add('sidebar-open');
}

function closeSidebar() {
  document.body.classList.remove('sidebar-open');
}

function setupSidebarToggle() {
  const hamburgerBtn = document.getElementById('hamburgerBtn');
  const sidebarCloseBtn = document.getElementById('sidebarCloseBtn');
  const sidebarBackdrop = document.getElementById('sidebarBackdrop');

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

  if (sidebarCloseBtn) {
    sidebarCloseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeSidebar();
    });
  }

  if (sidebarBackdrop) {
    sidebarBackdrop.addEventListener('click', () => {
      closeSidebar();
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeSidebar();
    }
  });
}

/**
 * Height Ruler Slider Interaction
 */
function setupHeightRuler() {
  const rulerTrack = document.getElementById('rulerTrack');
  const heightValEl = document.getElementById('heightValueText');
  const floatingBadge = document.getElementById('heightFloatingBadge');

  if (!rulerTrack || !heightValEl || !floatingBadge) return;

  const minHeight = 150;
  const maxHeight = 190;

  function updateHeightFromX(clientX) {
    const rect = rulerTrack.getBoundingClientRect();
    let percentage = (clientX - rect.left) / rect.width;
    percentage = Math.max(0, Math.min(1, percentage));

    const currentHeight = Math.round(minHeight + percentage * (maxHeight - minHeight));

    heightValEl.textContent = currentHeight;
    floatingBadge.textContent = currentHeight;
    floatingBadge.style.left = `${percentage * 100}%`;

    // Recalculate BMI dynamically
    const wKg = parseFloat(document.getElementById('weightValueText')?.textContent);
    if (!wKg) {
      document.querySelector('#measureForm [name=height]').value = currentHeight;
      document.getElementById('logFeedback').textContent = 'Enter your weight and save measurements to calculate BMI.';
      return;
    }
    const hM = currentHeight / 100;
    const newBmi = (wKg / (hM * hM)).toFixed(1);
    
    const bmiValEl = document.getElementById('bmiValueText');
    if (bmiValEl) bmiValEl.textContent = newBmi;

    const bmiBadge = document.getElementById('bmiStatusBadge');
    const bmiPointer = document.getElementById('bmiPointer');
    const bmiNum = parseFloat(newBmi);
    let category = 'Normal';
    let badgeColor = '#15803D';
    let badgeBg = '#DCFCE7';
    let pct = 42;

    if (bmiNum < 18.5) {
      category = 'Underweight';
      badgeColor = '#1D4ED8';
      badgeBg = '#E0F2FE';
      pct = Math.max(5, (bmiNum / 18.5) * 20);
    } else if (bmiNum < 25) {
      category = 'Normal';
      badgeColor = '#15803D';
      badgeBg = '#DCFCE7';
      pct = 20 + ((bmiNum - 18.5) / (25 - 18.5)) * 40;
    } else if (bmiNum < 30) {
      category = 'Overweight';
      badgeColor = '#B45309';
      badgeBg = '#FEF3C7';
      pct = 60 + ((bmiNum - 25) / (30 - 25)) * 20;
    } else {
      category = 'Obese';
      badgeColor = '#B91C1C';
      badgeBg = '#FEE2E2';
      pct = Math.min(95, 80 + ((bmiNum - 30) / 10) * 15);
    }

    if (bmiBadge) {
      bmiBadge.textContent = category;
      bmiBadge.style.color = badgeColor;
      bmiBadge.style.backgroundColor = badgeBg;
    }
    if (bmiPointer) bmiPointer.style.left = `${pct}%`;

    // Persist updated height and BMI directly to localStorage
    try {
      const currentUser = JSON.parse(zenfitStorage.getItem('zenfit_user') || '{}');
      const history = JSON.parse(zenfitStorage.getItem('zenfitMeasurements') || '{}');
      const date = new Date().toLocaleDateString('sv-SE');
      history[date] = {height: currentHeight, weight: Number(currentUser.weight) || null, bmi: newBmi};
      zenfitStorage.setItem('zenfitMeasurements', JSON.stringify(history));
      document.dispatchEvent(new Event('measurementchange'));
      currentUser.height = currentHeight;
      currentUser.bmi = newBmi;
      zenfitStorage.setItem('zenfit_user', JSON.stringify(currentUser));

      try {
        const prof = JSON.parse(zenfitStorage.getItem('zenfitProfile') || '{}');
        prof.height = currentHeight;
        prof.bmi = newBmi;
        zenfitStorage.setItem('zenfitProfile', JSON.stringify(prof));
      } catch (e) {}

    } catch (e) {
      console.error('Error persisting height:', e);
    }
  }

  let isDragging = false;

  rulerTrack.addEventListener('mousedown', (e) => {
    isDragging = true;
    updateHeightFromX(e.clientX);
  });

  window.addEventListener('mousemove', (e) => {
    if (isDragging) updateHeightFromX(e.clientX);
  });

  window.addEventListener('mouseup', () => {
    isDragging = false;
  });

  // Touch support for mobile
  rulerTrack.addEventListener('touchstart', (e) => {
    isDragging = true;
    updateHeightFromX(e.touches[0].clientX);
  });

  window.addEventListener('touchmove', (e) => {
    if (isDragging && e.touches.length > 0) updateHeightFromX(e.touches[0].clientX);
  });

  window.addEventListener('touchend', () => {
    isDragging = false;
  });
}

/**
 * Logout Handler
 */
function setupLogout() {
  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      logoutZenfit();
    });
  }
}

function setupBottomTabs() {
  const dailyTab = document.getElementById('tab-daily');
  if (dailyTab) {
    dailyTab.addEventListener('click', () => {
      window.location.href = 'dashboard.html';
    });
  }
  const athletesTab = document.getElementById('tab-athletes');
  if (athletesTab) {
    athletesTab.addEventListener('click', () => {
      window.location.href = 'athletes.html';
    });
  }
  const yogaTab = document.getElementById('tab-yoga');
  if (yogaTab) {
    yogaTab.addEventListener('click', () => {
      window.location.href = 'yoga.html';
    });
  }
  const nutritionTab = document.getElementById('tab-nutrition');
  if (nutritionTab) {
    nutritionTab.addEventListener('click', () => {
      window.location.href = 'nutrition.html';
    });
  }
}
