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
        return str.replace(/[&<>'"]/g,
            tag => ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                "'": '&#39;',
                '"': '&quot;'
            }[tag])
        );
    }

    // Fetch Groups
    async function fetchGroups() {
        try {
            const res = await fetch('/api/groups', { headers: { 'Authorization': `Bearer ${token}` } });
            if (res.ok) {
                const groups = await res.json();
                renderGroups(groups);
            }
        } catch (err) {
            console.error('Failed to fetch groups:', err);
        }
    }

    function renderGroups(groups) {
        const container = document.getElementById('groupsContainer');
        container.innerHTML = '';
        if (groups.length === 0) {
            container.innerHTML = '<p class="text-gray-500">No groups found. Create one!</p>';
            return;
        }
        groups.forEach(g => {
            const div = document.createElement('div');
            div.className = 'bg-white dark:bg-gray-800 p-4 rounded shadow border dark:border-gray-700';
            div.innerHTML = `
                <h3 class="text-lg font-bold text-blue-600 dark:text-blue-400 mb-2">${escapeHTML(g.name)}</h3>
                <p class="text-sm mb-4">${escapeHTML(g.description)}</p>
                <div class="text-xs text-gray-500 dark:text-gray-400">Created by ${escapeHTML(g.creator_name)}</div>
            `;
            container.appendChild(div);
        });
    }

    // Create Group
    document.getElementById('createGroupForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('groupName').value;
        const description = document.getElementById('groupDescription').value;

        try {
            const res = await fetch('/api/groups', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ name, description })
            });

            if (res.ok) {
                document.getElementById('createGroupForm').reset();
                document.getElementById('createGroupModal').classList.add('hidden');
                fetchGroups();
            }
        } catch (err) {
            console.error('Failed to create group:', err);
        }
    });

    fetchGroups();
});