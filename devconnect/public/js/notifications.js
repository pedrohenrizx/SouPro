document.addEventListener('DOMContentLoaded', () => {
    const token = localStorage.getItem('token');
    const userStr = localStorage.getItem('user');

    if (!token || !userStr) {
        window.location.href = '/login.html';
        return;
    }

    const currentUser = JSON.parse(userStr);
    document.getElementById('userNameDisplay').textContent = currentUser.name;

    // Theme toggling
    const themeToggleBtn = document.getElementById('themeToggle');
    themeToggleBtn.addEventListener('click', () => {
        document.documentElement.classList.toggle('dark');
        const isDark = document.documentElement.classList.contains('dark');
        localStorage.setItem('theme', isDark ? 'dark' : 'light');
    });

    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark' || (!savedTheme && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
        document.documentElement.classList.add('dark');
    }

    // Logout
    document.getElementById('logoutBtn').addEventListener('click', () => {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = '/login.html';
    });

    // Helper to prevent XSS
    function escapeHTML(str) {
        if (!str) return '';
        return str.toString().replace(/[&<>'"]/g,
            tag => ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                "'": '&#39;',
                '"': '&quot;'
            }[tag])
        );
    }

    // Fetch Notifications
    async function fetchNotifications() {
        try {
            const res = await fetch('/api/notifications', { headers: { 'Authorization': `Bearer ${token}` } });
            if (res.ok) {
                const notifications = await res.json();
                renderNotifications(notifications);
            }
        } catch (err) {
            console.error('Failed to fetch notifications:', err);
        }
    }

    function renderNotifications(notifications) {
        const container = document.getElementById('notificationsContainer');
        container.innerHTML = '';
        if (notifications.length === 0) {
            container.innerHTML = '<p class="text-gray-500 bg-white dark:bg-gray-800 p-4 rounded shadow">No new notifications.</p>';
            return;
        }
        notifications.forEach(n => {
            const div = document.createElement('div');
            div.className = 'bg-white dark:bg-gray-800 p-4 rounded shadow border-l-4 border-blue-500';

            let message = '';
            if (n.type === 'like') {
                message = `<strong>${escapeHTML(n.from_user)}</strong> liked your post.`;
            } else if (n.type === 'comment') {
                message = `<strong>${escapeHTML(n.from_user)}</strong> commented: "${escapeHTML(n.details)}"`;
            }

            div.innerHTML = `<p>${message}</p>`;
            container.appendChild(div);
        });
    }

    fetchNotifications();
});