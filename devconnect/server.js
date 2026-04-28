require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./db');
const multer = require('multer');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'fallback_development_secret_only';

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static files from the 'public' directory
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'public/uploads')));

// Middleware to protect routes
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (token == null) return res.sendStatus(401);

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.sendStatus(403);
        req.user = user;
        next();
    });
};

// API: Register User
app.post('/api/register', async (req, res) => {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
        return res.status(400).json({ error: "Missing required fields" });
    }

    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        db.run(`INSERT INTO Users (name, email, password) VALUES (?, ?, ?)`, [name, email, hashedPassword], function(err) {
            if (err) {
                if (err.message.includes('UNIQUE constraint failed')) {
                    return res.status(400).json({ error: "Email already registered" });
                }
                return res.status(500).json({ error: err.message });
            }
            res.status(201).json({ id: this.lastID, name, email });
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// API: Get Profile
app.get('/api/profile', authenticateToken, (req, res) => {
    db.get(`SELECT id, name, email, bio, profile_pic, technologies, created_at FROM Users WHERE id = ?`, [req.user.id], (err, user) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!user) return res.status(404).json({ error: "User not found" });
        res.json(user);
    });
});

// API: Update Profile
app.put('/api/profile', authenticateToken, (req, res) => {
    const { bio, technologies } = req.body;
    db.run(`UPDATE Users SET bio = ?, technologies = ? WHERE id = ?`, [bio, technologies, req.user.id], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: "Profile updated successfully" });
    });
});

// API: Login User
app.post('/api/login', (req, res) => {
    const { email, password } = req.body;

    db.get(`SELECT * FROM Users WHERE email = ?`, [email], async (err, user) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!user) return res.status(400).json({ error: "User not found" });

        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) return res.status(400).json({ error: "Invalid password" });

        const token = jwt.sign({ id: user.id, name: user.name, email: user.email }, JWT_SECRET, { expiresIn: '24h' });
        res.json({ token, user: { id: user.id, name: user.name, email: user.email } });
    });
});

// Configure multer for image uploads
const uploadDir = path.join(__dirname, 'public/uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, uploadDir);
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + '-' + file.originalname);
    }
});
const upload = multer({ storage: storage });

// API: Get Posts
app.get('/api/posts', authenticateToken, (req, res) => {
    const query = `
        SELECT Posts.*, Users.name as user_name, Users.profile_pic as user_pic,
        (SELECT COUNT(*) FROM Likes WHERE post_id = Posts.id) as like_count,
        (SELECT COUNT(*) FROM Likes WHERE post_id = Posts.id AND user_id = ?) as user_liked
        FROM Posts
        JOIN Users ON Posts.user_id = Users.id
        ORDER BY Posts.created_at DESC
    `;
    db.all(query, [req.user.id], async (err, posts) => {
        if (err) return res.status(500).json({ error: err.message });

        // Fetch comments for each post
        const postsWithComments = await Promise.all(posts.map(post => {
            return new Promise((resolve, reject) => {
                db.all(`SELECT Comments.*, Users.name as user_name FROM Comments JOIN Users ON Comments.user_id = Users.id WHERE post_id = ? ORDER BY Comments.created_at ASC`, [post.id], (err, comments) => {
                    if (err) reject(err);
                    post.comments = comments || [];
                    resolve(post);
                });
            });
        }));
        res.json(postsWithComments);
    });
});

// API: Create Post
app.post('/api/posts', authenticateToken, upload.single('image'), (req, res) => {
    const { content, code_snippet } = req.body;
    const user_id = req.user.id;
    let image_url = null;

    if (req.file) {
        image_url = '/uploads/' + req.file.filename;
    }

    if (!content && !code_snippet && !image_url) {
         return res.status(400).json({ error: "Post cannot be empty" });
    }

    db.run(
        `INSERT INTO Posts (user_id, content, code_snippet, image_url) VALUES (?, ?, ?, ?)`,
        [user_id, content, code_snippet, image_url],
        function(err) {
            if (err) return res.status(500).json({ error: err.message });
            res.status(201).json({ id: this.lastID, user_id, content, code_snippet, image_url });
        }
    );
});

// API: Like a Post
app.post('/api/posts/:id/like', authenticateToken, (req, res) => {
    const postId = req.params.id;
    const userId = req.user.id;

    // Check if already liked
    db.get(`SELECT id FROM Likes WHERE post_id = ? AND user_id = ?`, [postId, userId], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });

        if (row) {
            // Unlike
            db.run(`DELETE FROM Likes WHERE id = ?`, [row.id], (err) => {
                if (err) return res.status(500).json({ error: err.message });
                res.json({ message: "Post unliked" });
            });
        } else {
            // Like
            db.run(`INSERT INTO Likes (post_id, user_id) VALUES (?, ?)`, [postId, userId], (err) => {
                if (err) return res.status(500).json({ error: err.message });
                res.json({ message: "Post liked" });
            });
        }
    });
});

// API: Comment on a Post
app.post('/api/posts/:id/comment', authenticateToken, (req, res) => {
    const postId = req.params.id;
    const userId = req.user.id;
    const { content } = req.body;

    if (!content) return res.status(400).json({ error: "Comment cannot be empty" });

    db.run(`INSERT INTO Comments (post_id, user_id, content) VALUES (?, ?, ?)`, [postId, userId, content], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.status(201).json({ id: this.lastID, post_id: postId, user_id: userId, content });
    });
});

// API: Get Users for Messages
app.get('/api/users', authenticateToken, (req, res) => {
    db.all(`SELECT id, name FROM Users WHERE id != ?`, [req.user.id], (err, users) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(users);
    });
});

// API: Get Messages with a User
app.get('/api/messages/:userId', authenticateToken, (req, res) => {
    const otherUserId = req.params.userId;
    const currentUserId = req.user.id;

    const query = `
        SELECT Messages.*, Users.name as sender_name
        FROM Messages
        JOIN Users ON Messages.sender_id = Users.id
        WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
        ORDER BY created_at ASC
    `;

    db.all(query, [currentUserId, otherUserId, otherUserId, currentUserId], (err, messages) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(messages);
    });
});

// API: Send a Message
app.post('/api/messages', authenticateToken, (req, res) => {
    const { receiver_id, content } = req.body;
    const sender_id = req.user.id;

    if (!content) return res.status(400).json({ error: "Message content required" });

    db.run(
        `INSERT INTO Messages (sender_id, receiver_id, content) VALUES (?, ?, ?)`,
        [sender_id, receiver_id, content],
        function(err) {
            if (err) return res.status(500).json({ error: err.message });
            res.status(201).json({ id: this.lastID, sender_id, receiver_id, content });
        }
    );
});

// API: Get Groups
app.get('/api/groups', authenticateToken, (req, res) => {
    db.all(`SELECT Groups.*, Users.name as creator_name FROM Groups JOIN Users ON Groups.created_by = Users.id ORDER BY Groups.created_at DESC`, [], (err, groups) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(groups);
    });
});

// API: Create Group
app.post('/api/groups', authenticateToken, (req, res) => {
    const { name, description } = req.body;
    const created_by = req.user.id;

    if (!name) return res.status(400).json({ error: "Group name is required" });

    db.run(
        `INSERT INTO Groups (name, description, created_by) VALUES (?, ?, ?)`,
        [name, description, created_by],
        function(err) {
            if (err) return res.status(500).json({ error: err.message });
            res.status(201).json({ id: this.lastID, name, description, created_by });
        }
    );
});

// API: Get Notifications
app.get('/api/notifications', authenticateToken, (req, res) => {
    // For MVP: Fetch recent comments and likes on the user's posts
    const query = `
        SELECT 'comment' as type, Comments.content as details, Users.name as from_user, Comments.created_at
        FROM Comments
        JOIN Posts ON Comments.post_id = Posts.id
        JOIN Users ON Comments.user_id = Users.id
        WHERE Posts.user_id = ? AND Comments.user_id != ?

        UNION ALL

        SELECT 'like' as type, 'liked your post' as details, Users.name as from_user, Likes.created_at as created_at
        FROM Likes
        JOIN Posts ON Likes.post_id = Posts.id
        JOIN Users ON Likes.user_id = Users.id
        WHERE Posts.user_id = ? AND Likes.user_id != ?

        ORDER BY created_at DESC LIMIT 20
    `;

    db.all(query, [req.user.id, req.user.id, req.user.id, req.user.id], (err, notifications) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(notifications);
    });
});

app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});
