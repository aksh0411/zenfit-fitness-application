//  VIEW TOGGLING (Signup ↔ Login)
// ========================================

/**
 * Switch to the Login view
 */
function showLogin(event) {
    if (event) event.preventDefault();
    clearNotice();

    // Hide signup, show login
    document.getElementById('signupView').style.display = 'none';
    document.getElementById('loginView').style.display = 'block';

    // Swap headings
    document.getElementById('signupHeading').style.display = 'none';
    document.getElementById('loginHeading').style.display = 'block';

    // Re-trigger fade-in animation
    replayAnimation('loginView');
    replayAnimation('loginHeading');

    // Re-bind focus animations for new inputs
    initInputAnimations();
}

/**
 * Switch to the Signup view
 */
function showSignup(event) {
    if (event) event.preventDefault();
    clearNotice();

    // Hide login, show signup
    document.getElementById('loginView').style.display = 'none';
    document.getElementById('signupView').style.display = 'block';

    // Swap headings
    document.getElementById('loginHeading').style.display = 'none';
    document.getElementById('signupHeading').style.display = 'block';

    // Re-trigger fade-in animation
    replayAnimation('signupView');
    replayAnimation('signupHeading');

    // Re-bind focus animations for new inputs
    initInputAnimations();
}

/**
 * Replay CSS animation on an element by briefly removing it from the DOM flow
 */
function replayAnimation(elementId) {
    const el = document.getElementById(elementId);
    if (!el) return;
    el.style.animation = 'none';
    // Trigger reflow
    void el.offsetHeight;
    el.style.animation = '';
}

// ========================================
//  PASSWORD TOGGLE
// ========================================

/**
 * Toggle password field visibility
 * @param {string} inputId - The ID of the password input
 * @param {HTMLElement} btn - The toggle button element
 */
function togglePasswordVisibility(inputId, btn) {
    const passwordInput = document.getElementById(inputId);
    btn.setAttribute('aria-pressed', String(passwordInput.type === 'password'));
    const eyeOpen = btn.querySelector('.eye-open');
    const eyeClosed = btn.querySelector('.eye-closed');

    if (passwordInput.type === 'password') {
        passwordInput.type = 'text';
        eyeOpen.style.display = 'none';
        eyeClosed.style.display = 'block';
    } else {
        passwordInput.type = 'password';
        eyeOpen.style.display = 'block';
        eyeClosed.style.display = 'none';
    }
}

// ========================================
//  STATUS TOAST
// ========================================

function showToast(message, type) {
    const toast = document.getElementById('statusToast');
    const form = document.getElementById('loginView').style.display === 'block' ? 'loginForm' : 'signupForm';
    const button = document.querySelector('#'+form+' [type=submit]');
    button.before(toast);
    toast.className = 'status-toast ' + type;
    toast.textContent = message;
}

function clearNotice() {
    document.getElementById('statusToast').replaceChildren();
}

async function requestLogin(action,data) {
    const button = document.getElementById(action === 'login' ? 'signInBtn' : 'getStartedBtn');
    button.disabled = true;
    button.setAttribute('aria-busy','true');
    clearNotice();
    try {
        return await accountRequest(action,data);
    } catch (error) {
        if (error instanceof TypeError || error instanceof SyntaxError) {
            throw new Error('Cannot reach the ZENFIT server. Check your connection and try again.');
        }
        throw error;
    } finally {
        button.disabled = false;
        button.removeAttribute('aria-busy');
    }
}

// ========================================
//  SIGNUP HANDLER
// ========================================

async function handleSignup(event) {
    event.preventDefault();
    clearErrors();
    const email = document.getElementById('signupEmail').value.trim();
    try {
        if (document.getElementById('signupConfirm').value !== document.getElementById('signupPassword').value) {
            return showToast('Passwords do not match.', 'error');
        }
        const result = await requestLogin('signup', {
            email,
            fullName: document.getElementById('fullName').value.trim(),
            password: document.getElementById('signupPassword').value
        });
        document.getElementById('signupForm').reset();
        showLogin(null);
        document.getElementById('loginEmail').value = email;
        if (result.code) displayRecovery(result.code);
        else showToast('Account created. Sign in to continue.', 'success');
    } catch (error) {
        showToast(error.message, 'error');
    }
}

async function handleLogin(event) {
    event.preventDefault();
    clearErrors();
    try {
        await requestLogin('login', {
            remember: document.getElementById('rememberMe').checked,
            email: document.getElementById('loginEmail').value.trim(),
            password: document.getElementById('loginPassword').value
        });
        location.replace('/dashboard.html');
    } catch (error) {
        showToast(error.message, 'error');
    }
}

// ========================================
//  ERROR HELPERS
// ========================================

/**
 * Add error styling to an input's parent group
 */
function markError(inputId) {
    const input = document.getElementById(inputId);
    if (input) {
        input.closest('.input-group').classList.add('error');
    }
}

/**
 * Remove all error states from input groups
 */
function clearErrors() {
    document.querySelectorAll('.input-group.error').forEach(group => {
        group.classList.remove('error');
    });
}

// ========================================
//  INPUT FOCUS ANIMATIONS
// ========================================

function initInputAnimations() {
    document.querySelectorAll('.input-group input').forEach(input => {
        // Remove existing listeners to avoid duplicates
        input.removeEventListener('focus', handleInputFocus);
        input.removeEventListener('blur', handleInputBlur);

        input.addEventListener('focus', handleInputFocus);
        input.addEventListener('blur', handleInputBlur);
    });
}

function handleInputFocus() {
    clearNotice();
    this.closest('.input-group').classList.add('focused');
    this.closest('.input-group').classList.remove('error');
}

function handleInputBlur() {
    this.closest('.input-group').classList.remove('focused');
}

// ========================================
//  INITIALIZATION
// ========================================

document.addEventListener('DOMContentLoaded', initInputAnimations);

const loginDialog = document.getElementById('loginDialog');
const recoveryForm = document.getElementById('recoverForm');
function showAccountInfo(title, text, code = '', note = '') {
    const ending = document.getElementById('dialogNote');
    ending.hidden = !note;
    ending.textContent = note;
    document.getElementById('dialogTitle').textContent = title;
    document.getElementById('dialogInfo').textContent = text;
    const output = document.getElementById('recoveryCode');
    output.textContent = code;
    output.hidden = !code;
    recoveryForm.hidden = true;
    if (!loginDialog.open) loginDialog.showModal();
}
function displayRecovery(code) {
    showAccountInfo('Save your recovery code','Keep this single-use code in a password manager. It lets you reset your password without email. You can generate a replacement in Settings.',code);
}
loginDialog.onclose = () => {
    recoveryForm.reset();
    document.getElementById('recoveryCode').textContent = '';
};
document.getElementById('signupPassword').addEventListener('input', event => {
    const n = event.target.value.length;
    document.getElementById('strengthHint').textContent = n < 8 ? 'Too short · 8 characters minimum' :
      n < 14 ? 'Minimum length met.' : 'Long passphrase entered.';
});
document.getElementById('forgot').onclick = () => {
    showAccountInfo('Reset password','Use the code saved at signup or generated in Settings. ZENFIT does not send email.');
    recoveryForm.hidden = false;
    recoveryForm.elements.email.value = document.getElementById('loginEmail').value;
};
recoveryForm.onsubmit = async event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(recoveryForm));
    try {
        if (data.password !== data.confirm) throw Error('Passwords do not match.');
        const result = await accountRequest('reset',data);
        document.getElementById('loginEmail').value = data.email;
        document.getElementById('loginPassword').value = '';
        displayRecovery(result.code);
    } catch(error) { document.getElementById('dialogInfo').textContent = error.message; }
};
document.getElementById('privacyLink').onclick = event => {
    event.preventDefault();
    showAccountInfo('Privacy Policy','Guest records stay in this browser unless exported. Your account and synced fitness records are stored in the server database (local SQLite or hosted Turso). Browser storage keeps a local copy, including full route history and profile photos. Signing out ends the session but leaves cached records on this device. Maps, fonts and icons may contact third-party hosts.', '',
        'WE ARE ALWAYS WATCHING YOU AND WE KNOW WHAT YOU DID ,WE ARE COMING FOR YOUR SOUL!');
};
document.getElementById('termsLink').onclick = event => {
    event.preventDefault();
    showAccountInfo('Terms & Conditions','ZENFIT is a fitness tracker. Use your own account, keep backups and recovery codes private, and treat activity and calorie estimates as approximate. It is not a medical service.', '',
        'If you read this, msg me 20-8-5 15-14-5 23-8-15 18-5-1-4 20-8-9-19 9-19 4-21-13-2 on aksh77201@gmail.com');
};

if (document.documentElement.hasAttribute('data-guest-only')) {
    document.querySelector('#loginHeading p').textContent = 'Continue as a guest to plan your workouts, log meals and review your progress.';
    document.title = 'Guest mode · ZENFIT';
}
const startGuest = document.getElementById('startGuest');
startGuest.onclick = async () => {
    startGuest.disabled = true;
    try {
        localStorage.setItem('zenfit:storage-check','1');
        localStorage.removeItem('zenfit:storage-check');
        await accountRequest('guest');
        location.assign('/dashboard.html');
    } catch (error) {
        const notice = document.getElementById('statusToast');
        startGuest.before(notice);
        notice.className = 'status-toast error';
        notice.textContent = 'Could not start guest mode. Check your connection and allow browser storage.';
        startGuest.disabled = false;
    }
};

if (location.protocol === 'file:') {
    const box = document.querySelector('.card-right');
    const message = document.createElement('p');
    message.textContent = 'Double-click Start ZENFIT.cmd in the project folder. Keep the server window open while you use the app.';
    const open = document.createElement('a');
    open.href = 'http://localhost:3003/';
    open.className = 'btn-primary';
    open.textContent = 'Open local ZENFIT';
    box.replaceChildren(message, open);
}
