document.addEventListener('DOMContentLoaded', () => {
    const token = localStorage.getItem('token');
    const userStr = localStorage.getItem('user');

    if (!token || !userStr) {
        window.location.href = '/login.html';
        return;
    }

    const user = JSON.parse(userStr);
    document.getElementById('userNameDisplay').textContent = user.name;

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

    // Fetch Profile
    async function fetchProfile() {
        try {
            const res = await fetch('/api/profile', {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });
            if (res.ok) {
                const data = await res.json();
                document.getElementById('profileName').value = data.name || '';
                document.getElementById('profileEmail').value = data.email || '';
                document.getElementById('profileBio').value = data.bio || '';
                document.getElementById('profileTech').value = data.technologies || '';
            }
        } catch (err) {
            console.error('Failed to fetch profile:', err);
        }
    }

    // Update Profile
    document.getElementById('profileForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const bio = document.getElementById('profileBio').value;
        const technologies = document.getElementById('profileTech').value;
        const msg = document.getElementById('profileMsg');

        try {
            const res = await fetch('/api/profile', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ bio, technologies })
            });

            if (res.ok) {
                msg.textContent = 'Profile updated successfully!';
                msg.className = 'text-green-500 text-sm text-center';
                msg.classList.remove('hidden');
                setTimeout(() => msg.classList.add('hidden'), 3000);
            } else {
                msg.textContent = 'Failed to update profile.';
                msg.className = 'text-red-500 text-sm text-center';
                msg.classList.remove('hidden');
            }
        } catch (err) {
            msg.textContent = 'Server error.';
            msg.className = 'text-red-500 text-sm text-center';
            msg.classList.remove('hidden');
        }
    });

    fetchProfile();
});