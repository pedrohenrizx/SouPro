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

    let currentChatUserId = null;

    // Fetch Users
    async function fetchUsers() {
        try {
            const res = await fetch('/api/users', { headers: { 'Authorization': `Bearer ${token}` } });
            if (res.ok) {
                const users = await res.json();
                renderUsers(users);
            }
        } catch (err) {
            console.error('Failed to fetch users:', err);
        }
    }

    function renderUsers(users) {
        const list = document.getElementById('usersList');
        list.innerHTML = '';
        users.forEach(u => {
            const li = document.createElement('li');
            li.className = 'p-4 hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer';
            li.textContent = u.name;
            li.onclick = () => openChat(u.id, u.name);
            list.appendChild(li);
        });
    }

    async function openChat(userId, userName) {
        currentChatUserId = userId;
        document.getElementById('chatArea').classList.remove('hidden');
        document.getElementById('chatHeader').textContent = `Chat with ${userName}`;
        fetchMessages(userId);
    }

    async function fetchMessages(userId) {
        try {
            const res = await fetch(`/api/messages/${userId}`, { headers: { 'Authorization': `Bearer ${token}` } });
            if (res.ok) {
                const messages = await res.json();
                renderMessages(messages);
            }
        } catch (err) {
            console.error('Failed to fetch messages:', err);
        }
    }

    function renderMessages(messages) {
        const container = document.getElementById('messagesContainer');
        container.innerHTML = '';
        messages.forEach(msg => {
            const div = document.createElement('div');
            const isMine = msg.sender_id === currentUser.id;
            div.className = `p-2 rounded max-w-[70%] ${isMine ? 'bg-blue-500 text-white self-end' : 'bg-gray-200 dark:bg-gray-600 self-start'}`;
            div.textContent = msg.content;
            container.appendChild(div);
        });
        container.scrollTop = container.scrollHeight;
    }

    // Send Message
    document.getElementById('messageForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!currentChatUserId) return;

        const input = document.getElementById('messageInput');
        const content = input.value;

        try {
            const res = await fetch('/api/messages', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ receiver_id: currentChatUserId, content })
            });

            if (res.ok) {
                input.value = '';
                fetchMessages(currentChatUserId);
            }
        } catch (err) {
            console.error('Failed to send message:', err);
        }
    });

    fetchUsers();
});