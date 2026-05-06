/* ═══════════════════════════════════════════════════════════════
   ORDER DESIGN — Login Controller (Demo Mode)
   Simulates real authentication flow for GitHub Pages showcase
   ═══════════════════════════════════════════════════════════════ */

document.addEventListener('DOMContentLoaded', () => {
    const splash = document.getElementById('splash-screen');
    const login = document.getElementById('login-screen');
    const loginForm = document.getElementById('login-form');
    const loginBtn = loginForm.querySelector('.btn-login');

    // Demo credentials (shown in placeholder)
    const DEMO_USER = 'admin';
    const DEMO_PASS = '1234';

    // ── Splash → Login transition ──
    setTimeout(() => {
        splash.style.opacity = '0';
        setTimeout(() => {
            splash.classList.add('hidden');
            login.classList.remove('hidden');
        }, 800);
    }, 2200);

    // ── Login submit ──
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = document.getElementById('username').value.trim();
        const password = document.getElementById('password').value.trim();

        if (!username || !password) return;

        // Show loading state
        loginBtn.disabled = true;
        loginBtn.innerHTML = `
            <span class="btn-spinner"></span>
            Verificando...
        `;

        // Simulate server delay (makes it feel real)
        await sleep(1200);

        // Accept any credentials for demo (or specific ones)
        if (username && password) {
            loginBtn.innerHTML = `
                <span class="material-symbols-rounded" style="font-size:1.1rem">check_circle</span>
                ¡Bienvenido, ${username}!
            `;
            loginBtn.style.background = '#059669';

            localStorage.setItem('user', username);
            localStorage.setItem('user_role', 'Administrador');
            localStorage.setItem('login_time', new Date().toISOString());

            // Ensure demo data exists
            if (window.LocalDB) {
                const pedidos = LocalDB.getAll(LocalDB.PEDIDOS);
                if (pedidos.length === 0) LocalDB.resetDemo();
            }

            await sleep(600);
            window.location.href = 'dashboard.html';
        } else {
            // Error state
            loginBtn.innerHTML = 'Credenciales inválidas';
            loginBtn.style.background = '#dc2626';
            shakeElement(document.querySelector('.login-card'));

            await sleep(1500);
            loginBtn.innerHTML = 'Entrar al Sistema';
            loginBtn.style.background = '';
            loginBtn.disabled = false;
        }
    });

    // ── Input focus animations ──
    document.querySelectorAll('.login-form input').forEach(input => {
        input.addEventListener('focus', () => {
            input.parentElement.classList.add('focused');
        });
        input.addEventListener('blur', () => {
            input.parentElement.classList.remove('focused');
        });
    });
});

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function shakeElement(el) {
    el.style.animation = 'shake 0.5s ease-in-out';
    el.addEventListener('animationend', () => { el.style.animation = ''; }, { once: true });
}
