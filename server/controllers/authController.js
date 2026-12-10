const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

async function login(req, res) {
  try {
    const { identifier, password } = req.body;
    if (!identifier || !password) {
      return res.status(400).json({ message: 'Email/Mobile and password are required' });
    }

    const trimmed = String(identifier).trim();
    const numericMobile = Number(trimmed);
    const nameRegex = new RegExp(`^${trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    const query =
      Number.isFinite(numericMobile) && /^\d+$/.test(trimmed)
        ? { $or: [{ mobile: numericMobile }, { email: trimmed.toLowerCase() }, { name: nameRegex }] }
        : { $or: [{ email: trimmed.toLowerCase() }, { name: nameRegex }] };

    const user = await User.findOne(query);
    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const payload = {
      id: user._id,
      name: user.name,
      email: user.email || null,
      mobile: user.mobile || null,
      role: user.role,
    };

    const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: payload });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ message: 'Server error during login' });
  }
}

async function me(req, res) {
  res.json({ user: req.user });
}

module.exports = { login, me };
