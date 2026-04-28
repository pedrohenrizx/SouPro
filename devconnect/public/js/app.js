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
    } else {
        document.documentElement.classList.remove('dark');
    }

    // Logout
    document.getElementById('logoutBtn').addEventListener('click', () => {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = '/login.html';
    });

    // Fetch Posts
    async function fetchPosts() {
        try {
            const res = await fetch('/api/posts', {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });
            if (res.status === 401 || res.status === 403) {
                localStorage.removeItem('token');
                window.location.href = '/login.html';
                return;
            }
            const posts = await res.json();
            renderPosts(posts);
        } catch (err) {
            console.error('Failed to fetch posts:', err);
        }
    }

    function renderPosts(posts) {
        const container = document.getElementById('postsContainer');
        container.innerHTML = '';

        if (posts.length === 0) {
            container.innerHTML = '<p class="text-gray-500">No posts yet. Be the first to post!</p>';
            return;
        }

        posts.forEach(post => {
            const postEl = document.createElement('div');
            postEl.className = 'bg-white dark:bg-gray-800 p-4 rounded shadow';

            let html = `<div class="font-bold mb-2">${escapeHTML(post.user_name)} <span class="text-xs text-gray-400 font-normal ml-2">${new Date(post.created_at).toLocaleString()}</span></div>`;

            if (post.content) {
                html += `<p class="mb-2 whitespace-pre-wrap">${escapeHTML(post.content)}</p>`;
            }
            if (post.code_snippet) {
                html += `<pre class="bg-gray-100 dark:bg-gray-900 p-2 rounded mb-2 overflow-x-auto text-sm font-mono"><code>${escapeHTML(post.code_snippet)}</code></pre>`;
            }
            if (post.image_url) {
                html += `<img src="${escapeHTML(post.image_url)}" alt="Post image" class="rounded max-h-96 object-contain mb-2">`;
            }

            // Actions (Like/Comment)
            const likeText = post.user_liked ? 'Unlike' : 'Like';
            const likeColor = post.user_liked ? 'text-blue-500' : 'text-gray-500 hover:text-blue-500';

            html += `
            <div class="mt-4 flex items-center space-x-4 border-t dark:border-gray-700 pt-2">
                <button onclick="toggleLike(${post.id})" class="text-sm font-medium ${likeColor}">${likeText} (${post.like_count})</button>
            </div>`;

            // Comments Section
            html += `<div class="mt-4 space-y-2">`;
            if (post.comments && post.comments.length > 0) {
                post.comments.forEach(c => {
                    html += `
                        <div class="bg-gray-50 dark:bg-gray-700 p-2 rounded text-sm">
                            <span class="font-semibold">${escapeHTML(c.user_name)}:</span> ${escapeHTML(c.content)}
                        </div>
                    `;
                });
            }
            html += `</div>`;

            // Add Comment Form
            html += `
            <form onsubmit="addComment(event, ${post.id})" class="mt-3 flex gap-2">
                <input type="text" id="comment-input-${post.id}" placeholder="Write a comment..." class="flex-grow p-2 border rounded text-sm dark:bg-gray-700 dark:border-gray-600 focus:outline-none focus:ring-blue-500 focus:border-blue-500" required>
                <button type="submit" class="bg-blue-600 text-white px-3 py-1 text-sm rounded hover:bg-blue-700">Comment</button>
            </form>`;

            postEl.innerHTML = html;
            container.appendChild(postEl);
        });
    }

    window.toggleLike = async function(postId) {
        try {
            await fetch(`/api/posts/${postId}/like`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            fetchPosts(); // Refresh feed to show new counts
        } catch (err) {
            console.error('Failed to toggle like', err);
        }
    };

    window.addComment = async function(e, postId) {
        e.preventDefault();
        const input = document.getElementById(`comment-input-${postId}`);
        const content = input.value;
        try {
            await fetch(`/api/posts/${postId}/comment`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ content })
            });
            input.value = '';
            fetchPosts(); // Refresh feed
        } catch (err) {
            console.error('Failed to add comment', err);
        }
    };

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

    // Create Post
    document.getElementById('createPostForm').addEventListener('submit', async (e) => {
        e.preventDefault();

        const content = document.getElementById('postContent').value;
        const codeSnippet = document.getElementById('postCode').value;
        const imageFile = document.getElementById('postImage').files[0];
        const errorMsg = document.getElementById('postErrorMsg');

        const formData = new FormData();
        formData.append('content', content);
        formData.append('code_snippet', codeSnippet);
        if (imageFile) {
            formData.append('image', imageFile);
        }

        try {
            const res = await fetch('/api/posts', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`
                },
                body: formData
            });

            if (res.ok) {
                document.getElementById('createPostForm').reset();
                errorMsg.classList.add('hidden');
                fetchPosts(); // Reload feed
            } else {
                const data = await res.json();
                errorMsg.textContent = data.error || 'Failed to create post';
                errorMsg.classList.remove('hidden');
            }
        } catch (err) {
            errorMsg.textContent = 'Server error';
            errorMsg.classList.remove('hidden');
        }
    });

    // Initial load
    fetchPosts();
});