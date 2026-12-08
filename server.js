const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const session = require('express-session');
const SQLiteStoreFactory = require('connect-sqlite3');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
require('dotenv').config();

const app = express();
const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.env.DATA_DIR || './data');
const DB_FILE = path.join(DATA_DIR, 'cards.json');
const MAX_HTML_BYTES = 1024 * 1024;
const MAX_TITLE_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 500;
const SQLiteStore = SQLiteStoreFactory(session);

if (!process.env.SHARED_PASSWORD || process.env.SHARED_PASSWORD.length < 12) {
  throw new Error('Set SHARED_PASSWORD to a shared password of at least 12 characters.');
}
if (!process.env.SESSION_SECRET || Buffer.byteLength(process.env.SESSION_SECRET) < 32) {
  throw new Error('Set SESSION_SECRET to a random secret of at least 32 bytes.');
}

fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, '{"cards":[]} ', { mode: 0o600 });

function readCards() {
  try {
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    return Array.isArray(parsed.cards) ? parsed.cards : [];
  } catch {
    throw new Error('The flashcard database could not be read.');
  }
}

function writeCards(cards) {
  const temporary = `${DB_FILE}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify({ cards }), { mode: 0o600 });
  fs.renameSync(temporary, DB_FILE);
}

app.disable('x-powered-by');
if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      // Inline scripts are needed in isolated, sandboxed card games. The app itself uses external scripts only.
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:'],
      fontSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      frameSrc: ["'self'", 'data:'],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null
    }
  },
  crossOriginEmbedderPolicy: false
}));
app.use(express.json({ limit: '1100kb', strict: true }));
app.use(session({
  name: 'mathflash.sid',
  store: new SQLiteStore({ db: 'sessions.sqlite', dir: DATA_DIR, table: 'sessions' }),
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 1000 * 60 * 60 * 12
  }
}));

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many password attempts. Please wait 15 minutes and try again.' }
});

function isAuthenticated(req, res, next) {
  if (req.session && req.session.authenticated === true) return next();
  return res.status(401).json({ error: 'Please enter the shared password first.' });
}

function equalSecret(input, expected) {
  const inputHash = crypto.createHash('sha256').update(String(input)).digest();
  const expectedHash = crypto.createHash('sha256').update(String(expected)).digest();
  return crypto.timingSafeEqual(inputHash, expectedHash);
}

app.get('/api/session', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ authenticated: req.session.authenticated === true });
});

app.post('/api/login', loginLimiter, (req, res, next) => {
  const password = req.body && req.body.password;
  if (typeof password !== 'string' || !equalSecret(password, process.env.SHARED_PASSWORD)) {
    return res.status(401).json({ error: 'That password did not match. Try again.' });
  }
  req.session.regenerate((error) => {
    if (error) return next(error);
    req.session.authenticated = true;
    req.session.save((saveError) => {
      if (saveError) return next(saveError);
      res.set('Cache-Control', 'no-store');
      return res.json({ authenticated: true });
    });
  });
});

app.post('/api/logout', isAuthenticated, (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie('mathflash.sid', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict'
    });
    return res.json({ authenticated: false });
  });
});

app.get('/api/cards', isAuthenticated, (_req, res, next) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json(readCards().map(({ id, title, description, createdAt }) => ({ id, title, description, createdAt })));
  } catch (error) { next(error); }
});

app.post('/api/cards', isAuthenticated, (req, res, next) => {
  const { title, description = '', html } = req.body || {};
  if (typeof title !== 'string' || !title.trim() || title.trim().length > MAX_TITLE_LENGTH) {
    return res.status(400).json({ error: `Give your flashcard a name (up to ${MAX_TITLE_LENGTH} characters).` });
  }
  if (typeof description !== 'string' || description.length > MAX_DESCRIPTION_LENGTH) {
    return res.status(400).json({ error: `Description must be ${MAX_DESCRIPTION_LENGTH} characters or fewer.` });
  }
  if (typeof html !== 'string' || !/<html[\s>]/i.test(html) || !/<\/html\s*>/i.test(html)) {
    return res.status(400).json({ error: 'Upload a complete .html file.' });
  }
  if (Buffer.byteLength(html, 'utf8') > MAX_HTML_BYTES) {
    return res.status(413).json({ error: 'HTML files must be 1 MB or smaller.' });
  }
  try {
    const cards = readCards();
    const card = {
      id: crypto.randomUUID(),
      title: title.trim(),
      description: description.trim(),
      html,
      createdAt: new Date().toISOString()
    };
    cards.unshift(card);
    writeCards(cards);
    return res.status(201).json({ id: card.id, title: card.title, description: card.description, createdAt: card.createdAt });
  } catch (error) { return next(error); }
});

app.get('/api/cards/:id', isAuthenticated, (req, res, next) => {
  try {
    const card = readCards().find((item) => item.id === req.params.id);
    if (!card) return res.status(404).json({ error: 'Flashcard not found.' });
    res.set('Cache-Control', 'no-store');
    return res.json({ id: card.id, title: card.title, description: card.description, html: card.html, createdAt: card.createdAt });
  } catch (error) { return next(error); }
});

app.use(express.static(path.join(__dirname, 'public'), {
  etag: true,
  maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0,
  setHeaders(res, filePath) {
    if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-store');
  }
}));

app.use((error, _req, res, _next) => {
  console.error(error);
  if (res.headersSent) return;
  const status = error.status === 413 ? 413 : 500;
  return res.status(status).json({ error: status === 413 ? 'Request is too large.' : 'Something went wrong. Please try again.' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Math Flashcards is listening on port ${PORT}`);
});
