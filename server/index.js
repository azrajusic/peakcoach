import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import crypto from 'crypto';
import { ObjectId } from 'mongodb';
import { connectToMongo } from './db.js';

dotenv.config();

const app = express();
const port = Number(process.env.PORT) || 4000;

const DEFAULT_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@peakcoach.local').trim().toLowerCase();
const DEFAULT_ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'peakcoach2026';
const DEFAULT_BRAND_NAME = process.env.BRAND_NAME || 'PeakCoach';
const TOKEN_SECRET = process.env.ADMIN_TOKEN_SECRET || 'peakcoach-dev-secret-change-in-prod';

// Zaštita protiv punjenja baze i velikih payload-a
const MAX_WORKOUTS_PER_USER = Number(process.env.MAX_WORKOUTS_PER_USER) || 1500;
const MAX_WORKOUTS_PER_DAY = Number(process.env.MAX_WORKOUTS_PER_DAY) || 30;
const MAX_CLIENTS_LIMIT = Number(process.env.MAX_CLIENTS_LIMIT) || 500;

app.use(cors());
app.use(express.json({ limit: '256kb' }));

function normalizeUserKey(raw) {
  return String(raw || 'default_user').trim().toLowerCase().slice(0, 120);
}

function normalizeEmail(raw) {
  return String(raw || '').trim().toLowerCase().slice(0, 160);
}

function normalizeTrainerCode(raw) {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 16);
}

function generateRandomTrainerCode(length = 8) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

function cleanText(val, maxLen = 120) {
  return String(val ?? '').trim().slice(0, maxLen);
}

function clampNumber(val, min, max, fallback = 0) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function createAdminToken(email) {
  const payload = Buffer.from(
    JSON.stringify({ email, role: 'admin', exp: Date.now() + 1000 * 60 * 60 * 24 * 7 })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (data.role !== 'admin' || !data.exp || data.exp < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

function requireAdmin(req, res, next) {
  const admin = verifyAdminToken(req.headers.authorization);
  if (!admin) {
    return res.status(401).json({ error: 'Samo prijavljeni trener (admin) može izvršiti ovu radnju.' });
  }
  req.admin = admin;
  next();
}

async function getAdminRecord(db, email) {
  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail) return null;

  const adminDoc = await db.collection('admins').findOne({ email: cleanEmail });
  if (adminDoc) return adminDoc;

  // Migracija / kompatibilnost sa ranijim pojedinačnim zapisom u settings.admin_auth
  const legacyAuth = await db.collection('settings').findOne({ key: 'admin_auth' });
  const legacyCodeDoc = await db.collection('settings').findOne({ key: 'trainer_code' });

  if (legacyAuth?.email && normalizeEmail(legacyAuth.email) === cleanEmail) {
    const migrated = {
      email: cleanEmail,
      password: String(legacyAuth.password || DEFAULT_ADMIN_PASSWORD),
      trainerCode: normalizeTrainerCode(legacyCodeDoc?.code) || generateRandomTrainerCode(8),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    await db.collection('admins').updateOne(
      { email: cleanEmail },
      { $set: migrated },
      { upsert: true }
    );
    return migrated;
  }

  return null;
}

async function getOrCreateTrainerCodeForAdmin(db, adminEmail, regenerate = false) {
  const cleanEmail = normalizeEmail(adminEmail);
  const adminDoc = await getAdminRecord(db, cleanEmail);

  if (adminDoc && !regenerate && adminDoc.trainerCode) {
    return normalizeTrainerCode(adminDoc.trainerCode);
  }

  let nextCode = generateRandomTrainerCode(8);
  if (!regenerate) {
    const legacyCodeDoc = await db.collection('settings').findOne({ key: 'trainer_code' });
    if (legacyCodeDoc?.code) {
      nextCode = normalizeTrainerCode(legacyCodeDoc.code);
    }
  }

  await db.collection('admins').updateOne(
    { email: cleanEmail },
    {
      $set: {
        email: cleanEmail,
        trainerCode: nextCode,
        updatedAt: new Date(),
      },
      $setOnInsert: {
        password: DEFAULT_ADMIN_PASSWORD,
        createdAt: new Date(),
      },
    },
    { upsert: true }
  );

  return nextCode;
}

app.get('/api/health', async (_req, res) => {
  try {
    const db = await connectToMongo();
    await db.command({ ping: 1 });
    res.json({ ok: true, db: process.env.DB_NAME || 'peakcoach' });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const inputEmail = normalizeEmail(req.body?.email);
  const inputPassword = String(req.body?.password || '');

  if (!inputEmail || !inputPassword) {
    return res.status(400).json({ error: 'Unesite e-mail i admin šifru.' });
  }

  try {
    const db = await connectToMongo();
    const existingAdmin = await getAdminRecord(db, inputEmail);

    if (existingAdmin) {
      if (inputPassword !== String(existingAdmin.password || '')) {
        return res.status(401).json({ error: 'Pogrešan e-mail ili admin šifra.' });
      }
      const trainerCode = await getOrCreateTrainerCodeForAdmin(db, inputEmail, false);
      return res.json({
        role: 'admin',
        email: inputEmail,
        trainerCode,
        token: createAdminToken(inputEmail),
      });
    }

    // Novi trener može se registrovati/prijaviti sa početnom admin šifrom ili zadanom šifrom iz .env
    if (inputPassword !== DEFAULT_ADMIN_PASSWORD) {
      return res.status(401).json({ error: 'Pogrešan e-mail ili admin šifra.' });
    }

    const trainerCode = generateRandomTrainerCode(8);
    await db.collection('admins').updateOne(
      { email: inputEmail },
      {
        $set: {
          email: inputEmail,
          password: inputPassword,
          trainerCode,
          updatedAt: new Date(),
        },
        $setOnInsert: {
          createdAt: new Date(),
        },
      },
      { upsert: true }
    );

    res.json({
      role: 'admin',
      email: inputEmail,
      trainerCode,
      token: createAdminToken(inputEmail),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/auth/password', requireAdmin, async (req, res) => {
  const oldPassword = String(req.body?.oldPassword || '');
  const newPassword = String(req.body?.newPassword || '').trim();
  const currentEmail = normalizeEmail(req.admin.email);

  if (newPassword.length < 4) {
    return res.status(400).json({ error: 'Nova šifra mora imati najmanje 4 znaka.' });
  }

  try {
    const db = await connectToMongo();
    const adminDoc = await getAdminRecord(db, currentEmail);
    const activePassword = adminDoc?.password ? String(adminDoc.password) : DEFAULT_ADMIN_PASSWORD;

    if (oldPassword !== activePassword && oldPassword !== DEFAULT_ADMIN_PASSWORD) {
      return res.status(401).json({ error: 'Trenutna šifra nije tačna.' });
    }

    const trainerCode = await getOrCreateTrainerCodeForAdmin(db, currentEmail, false);

    await db.collection('admins').updateOne(
      { email: currentEmail },
      {
        $set: {
          email: currentEmail,
          password: newPassword,
          trainerCode,
          updatedAt: new Date(),
        },
        $setOnInsert: {
          createdAt: new Date(),
        },
      },
      { upsert: true }
    );

    res.json({ ok: true, email: currentEmail });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/admin/trainer-code', requireAdmin, async (req, res) => {
  try {
    const db = await connectToMongo();
    const trainerCode = await getOrCreateTrainerCodeForAdmin(db, req.admin.email, false);
    res.json({ trainerCode });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/trainer-code/regenerate', requireAdmin, async (req, res) => {
  try {
    const db = await connectToMongo();
    const trainerCode = await getOrCreateTrainerCodeForAdmin(db, req.admin.email, true);
    res.json({ trainerCode });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Naziv brenda vezan za konkretan trenerov (admin) e-mail; ako nije postavljen, vraća 'PeakCoach'
app.get('/api/branding', async (req, res) => {
  try {
    const adminEmail = normalizeEmail(req.query.adminEmail);
    if (!adminEmail) {
      return res.json({ brandName: DEFAULT_BRAND_NAME, updatedAt: null });
    }

    const db = await connectToMongo();
    const doc = await db.collection('trainerBrandings').findOne({ adminEmail });
    const customName = cleanText(doc?.brandName, 80);

    res.json({
      brandName: customName || DEFAULT_BRAND_NAME,
      updatedAt: doc?.updatedAt || null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/branding', requireAdmin, async (req, res) => {
  try {
    const adminEmail = normalizeEmail(req.admin.email);
    if (!adminEmail) {
      return res.status(400).json({ error: 'Nedostaje e-mail prijavljenog trenera.' });
    }

    const rawBrand = cleanText(req.body?.brandName, 80);
    const brandName = rawBrand || DEFAULT_BRAND_NAME;

    const db = await connectToMongo();
    if (!rawBrand || rawBrand.toLowerCase() === DEFAULT_BRAND_NAME.toLowerCase()) {
      await db.collection('trainerBrandings').deleteOne({ adminEmail });
    } else {
      await db.collection('trainerBrandings').updateOne(
        { adminEmail },
        {
          $set: {
            adminEmail,
            brandName,
            updatedAt: new Date(),
          },
        },
        { upsert: true }
      );
    }

    res.json({ ok: true, brandName });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/admin/clients', requireAdmin, async (req, res) => {
  try {
    const db = await connectToMongo();
    const currentAdminEmail = normalizeEmail(req.admin.email);
    const trainerCode = await getOrCreateTrainerCodeForAdmin(db, currentAdminEmail, false);

    const allAdmins = await db.collection('admins').find({}).toArray();
    const hiddenEmails = new Set(
      [
        currentAdminEmail,
        DEFAULT_ADMIN_EMAIL,
        'default_user',
        ...allAdmins.map((a) => normalizeEmail(a.email)),
      ].filter(Boolean)
    );

    const profileDocs = await db
      .collection('profiles')
      .find({ trainerCode })
      .sort({ updatedAt: -1 })
      .limit(MAX_CLIENTS_LIMIT)
      .toArray();

    const filteredProfiles = profileDocs.filter(
      (doc) => !hiddenEmails.has(normalizeEmail(doc.userKey))
    );

    const workoutCounts = await db
      .collection('workouts')
      .aggregate([{ $group: { _id: '$userKey', count: { $sum: 1 } } }])
      .toArray();

    const countMap = new Map(workoutCounts.map((item) => [item._id, item.count]));

    const clients = filteredProfiles.map((doc) => ({
      userKey: doc.userKey,
      trainerCode: doc.trainerCode || null,
      profile: doc.profile || null,
      workoutsCount: countMap.get(doc.userKey) || 0,
      updatedAt: doc.updatedAt || null,
    }));

    res.json({ clients, trainerCode });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/clients/:userKey', requireAdmin, async (req, res) => {
  try {
    const targetKey = normalizeUserKey(decodeURIComponent(req.params.userKey || ''));
    if (!targetKey) {
      return res.status(400).json({ error: 'Neispravan klijentski ključ.' });
    }

    const db = await connectToMongo();
    const currentAdminEmail = normalizeEmail(req.admin.email);
    const trainerCode = await getOrCreateTrainerCodeForAdmin(db, currentAdminEmail, false);

    const isAdminAccount = await db.collection('admins').findOne({ email: targetKey });
    if (isAdminAccount || targetKey === currentAdminEmail || targetKey === DEFAULT_ADMIN_EMAIL) {
      return res.status(400).json({ error: 'Admin nalog se ne može obrisati kao klijent.' });
    }

    const targetDoc = await db.collection('profiles').findOne({ userKey: targetKey });
    if (!targetDoc) {
      return res.status(404).json({ error: 'Klijent nije pronađen.' });
    }

    if (normalizeTrainerCode(targetDoc.trainerCode) !== trainerCode) {
      return res.status(403).json({ error: 'Ovaj klijent nije povezan na vaš trenerov kod.' });
    }

    await db.collection('profiles').deleteOne({ userKey: targetKey });
    await db.collection('workouts').deleteMany({ userKey: targetKey });

    res.json({ ok: true, userKey: targetKey });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/meal-plans', async (req, res) => {
  try {
    const goalKey = cleanText(req.query.goalKey || 'definicija', 30).toLowerCase();
    const db = await connectToMongo();
    const doc = await db.collection('mealPlans').findOne({ goalKey });
    res.json({
      goalKey,
      weeklyPlan: Array.isArray(doc?.weeklyPlan) ? doc.weeklyPlan : null,
      updatedAt: doc?.updatedAt || null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/meal-plans', requireAdmin, async (req, res) => {
  try {
    const goalKey = cleanText(req.body?.goalKey || 'definicija', 30).toLowerCase();
    const weeklyPlan = req.body?.weeklyPlan;
    if (!Array.isArray(weeklyPlan) || weeklyPlan.length === 0 || weeklyPlan.length > 14) {
      return res.status(400).json({ error: 'Neispravan format jelovnika.' });
    }
    const db = await connectToMongo();
    await db.collection('mealPlans').updateOne(
      { goalKey },
      { $set: { goalKey, weeklyPlan, updatedBy: req.admin.email, updatedAt: new Date() } },
      { upsert: true }
    );
    res.json({ ok: true, goalKey });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/state', async (req, res) => {
  try {
    const userKey = normalizeUserKey(req.query.userKey);
    const db = await connectToMongo();
    const profileDoc = await db.collection('profiles').findOne({ userKey });
    const workoutDocs = await db
      .collection('workouts')
      .find({ userKey })
      .sort({ isoDate: -1, createdAt: -1 })
      .limit(MAX_WORKOUTS_PER_USER)
      .toArray();

    const workouts = workoutDocs.map((w) => ({
      id: w._id.toString(),
      isoDate: w.isoDate,
      datum: w.datum,
      tip: w.tip,
      grupa: w.grupa,
      naziv: w.naziv,
      oprema: w.oprema,
      serije: w.serije ?? null,
      ponavljanja: w.ponavljanja ?? null,
      kilazaKg: w.kilazaKg ?? 0,
      trajanjeMin: w.trajanjeMin ?? null,
      kcal: w.kcal ?? 0,
      status: w.status || 'completed',
      assignedByTrainer: Boolean(w.assignedByTrainer),
      trainerEmail: w.trainerEmail || null,
      completedAt: w.completedAt || null,
    }));

    res.json({
      profile: profileDoc?.profile || null,
      trainerCode: profileDoc?.trainerCode || null,
      workouts,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/profile', async (req, res) => {
  try {
    const userKey = normalizeUserKey(req.body.userKey);
    const rawProfile = req.body.profile;
    const hasTrainerCodeField = Object.prototype.hasOwnProperty.call(req.body, 'trainerCode');
    const normalizedIncomingCode = normalizeTrainerCode(req.body.trainerCode);

    if (!rawProfile || typeof rawProfile !== 'object') {
      return res.status(400).json({ error: 'Nedostaje objekat profile.' });
    }

    const sanitizedProfile = {
      spol: rawProfile.spol === 'muski' ? 'muski' : 'zenski',
      godine: clampNumber(rawProfile.godine, 12, 100, 22),
      visinaCm: clampNumber(rawProfile.visinaCm, 120, 230, 168),
      tezinaKg: clampNumber(rawProfile.tezinaKg, 35, 250, 62),
      aktivnost: cleanText(rawProfile.aktivnost || 'umjereni', 30),
      cilj: ['bulk', 'definicija', 'deficit'].includes(rawProfile.cilj)
        ? rawProfile.cilj
        : 'definicija',
      sedmicniGubitakKg: clampNumber(rawProfile.sedmicniGubitakKg, 0.5, 2, 0.5),
    };

    const db = await connectToMongo();
    const existingProfile = await db.collection('profiles').findOne({ userKey });
    if (!existingProfile) {
      const totalProfiles = await db.collection('profiles').countDocuments();
      if (totalProfiles >= MAX_CLIENTS_LIMIT) {
        return res.status(429).json({ error: 'Dostignut maksimalan broj klijenata u bazi.' });
      }
    }

    const nextTrainerCode = hasTrainerCodeField
      ? normalizedIncomingCode || null
      : existingProfile?.trainerCode || null;

    await db
      .collection('profiles')
      .updateOne(
        { userKey },
        {
          $set: {
            userKey,
            trainerCode: nextTrainerCode,
            profile: sanitizedProfile,
            updatedAt: new Date(),
          },
        },
        { upsert: true }
      );
    res.json({ ok: true, trainerCode: nextTrainerCode });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/workouts', async (req, res) => {
  try {
    const userKey = normalizeUserKey(req.body.userKey);
    const workout = req.body.workout;
    const naziv = cleanText(workout?.naziv, 120);
    const isoDate = cleanText(workout?.isoDate, 20);

    if (!workout || !naziv || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
      return res.status(400).json({ error: 'Potrebni su naziv i ispravan isoDate treninga.' });
    }

    const db = await connectToMongo();
    const userTotal = await db.collection('workouts').countDocuments({ userKey });
    if (userTotal >= MAX_WORKOUTS_PER_USER) {
      return res.status(429).json({
        error: `Dostignut limit od ${MAX_WORKOUTS_PER_USER} treninga po korisniku.`,
      });
    }

    const dayTotal = await db.collection('workouts').countDocuments({ userKey, isoDate });
    if (dayTotal >= MAX_WORKOUTS_PER_DAY) {
      return res.status(429).json({
        error: `Dostignut limit od ${MAX_WORKOUTS_PER_DAY} unosa za datum ${isoDate}.`,
      });
    }

    const doc = {
      userKey,
      isoDate,
      datum: cleanText(workout.datum || isoDate, 30),
      tip: workout.tip === 'Kardio' ? 'Kardio' : 'Snaga',
      grupa: cleanText(workout.grupa || 'Noge', 40),
      naziv,
      oprema: cleanText(workout.oprema || 'Sprava', 40),
      serije: workout.serije != null ? clampNumber(workout.serije, 1, 30, 3) : null,
      ponavljanja:
        workout.ponavljanja != null ? clampNumber(workout.ponavljanja, 1, 200, 12) : null,
      kilazaKg: clampNumber(workout.kilazaKg, 0, 600, 0),
      trajanjeMin:
        workout.trajanjeMin != null ? clampNumber(workout.trajanjeMin, 1, 360, 20) : null,
      kcal: clampNumber(workout.kcal, 0, 5000, 0),
      status: workout.status === 'assigned' ? 'assigned' : 'completed',
      assignedByTrainer: Boolean(workout.assignedByTrainer),
      trainerEmail: workout.trainerEmail ? normalizeEmail(workout.trainerEmail) : null,
      completedAt: workout.status === 'assigned' ? null : new Date(),
      createdAt: new Date(),
    };

    const result = await db.collection('workouts').insertOne(doc);
    res.status(201).json({
      id: result.insertedId.toString(),
      isoDate: doc.isoDate,
      datum: doc.datum,
      tip: doc.tip,
      grupa: doc.grupa,
      naziv: doc.naziv,
      oprema: doc.oprema,
      serije: doc.serije,
      ponavljanja: doc.ponavljanja,
      kilazaKg: doc.kilazaKg,
      trajanjeMin: doc.trajanjeMin,
      kcal: doc.kcal,
      status: doc.status,
      assignedByTrainer: doc.assignedByTrainer,
      trainerEmail: doc.trainerEmail,
      completedAt: doc.completedAt,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/assign-workout', requireAdmin, async (req, res) => {
  try {
    const clientUserKey = normalizeUserKey(req.body?.userKey);
    const workout = req.body?.workout;
    const naziv = cleanText(workout?.naziv, 120);
    const isoDate = cleanText(workout?.isoDate, 20);

    if (!clientUserKey || clientUserKey === 'default_user') {
      return res.status(400).json({ error: 'Izaberite klijenta kojem zadajete trening.' });
    }
    if (!workout || !naziv || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
      return res.status(400).json({ error: 'Potrebni su naziv i ispravan isoDate treninga.' });
    }

    const db = await connectToMongo();
    const trainerCode = await getOrCreateTrainerCodeForAdmin(db, req.admin.email, false);
    const clientDoc = await db.collection('profiles').findOne({ userKey: clientUserKey });

    if (!clientDoc || normalizeTrainerCode(clientDoc.trainerCode) !== trainerCode) {
      return res.status(403).json({ error: 'Klijent nije povezan na vaš trenerov kod.' });
    }

    const userTotal = await db.collection('workouts').countDocuments({ userKey: clientUserKey });
    if (userTotal >= MAX_WORKOUTS_PER_USER) {
      return res.status(429).json({
        error: `Dostignut limit od ${MAX_WORKOUTS_PER_USER} treninga po korisniku.`,
      });
    }

    const dayTotal = await db.collection('workouts').countDocuments({ userKey: clientUserKey, isoDate });
    if (dayTotal >= MAX_WORKOUTS_PER_DAY) {
      return res.status(429).json({
        error: `Dostignut limit od ${MAX_WORKOUTS_PER_DAY} unosa za datum ${isoDate}.`,
      });
    }

    const doc = {
      userKey: clientUserKey,
      isoDate,
      datum: cleanText(workout.datum || isoDate, 30),
      tip: workout.tip === 'Kardio' ? 'Kardio' : 'Snaga',
      grupa: cleanText(workout.grupa || 'Noge', 40),
      naziv,
      oprema: cleanText(workout.oprema || 'Sprava', 40),
      serije: workout.serije != null ? clampNumber(workout.serije, 1, 30, 3) : null,
      ponavljanja:
        workout.ponavljanja != null ? clampNumber(workout.ponavljanja, 1, 200, 12) : null,
      kilazaKg: clampNumber(workout.kilazaKg, 0, 600, 0),
      trajanjeMin:
        workout.trajanjeMin != null ? clampNumber(workout.trajanjeMin, 1, 360, 20) : null,
      kcal: clampNumber(workout.kcal, 0, 5000, 0),
      status: 'assigned',
      assignedByTrainer: true,
      trainerEmail: normalizeEmail(req.admin.email),
      completedAt: null,
      createdAt: new Date(),
    };

    const result = await db.collection('workouts').insertOne(doc);
    res.status(201).json({
      id: result.insertedId.toString(),
      isoDate: doc.isoDate,
      datum: doc.datum,
      tip: doc.tip,
      grupa: doc.grupa,
      naziv: doc.naziv,
      oprema: doc.oprema,
      serije: doc.serije,
      ponavljanja: doc.ponavljanja,
      kilazaKg: doc.kilazaKg,
      trajanjeMin: doc.trajanjeMin,
      kcal: doc.kcal,
      status: doc.status,
      assignedByTrainer: doc.assignedByTrainer,
      trainerEmail: doc.trainerEmail,
      completedAt: doc.completedAt,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/workouts/:id/complete', async (req, res) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Neispravan ID treninga.' });
    }

    const db = await connectToMongo();
    const objectId = new ObjectId(id);
    const existing = await db.collection('workouts').findOne({ _id: objectId });
    if (!existing) {
      return res.status(404).json({ error: 'Trening nije pronađen.' });
    }

    const completedAt = new Date();
    await db.collection('workouts').updateOne(
      { _id: objectId },
      {
        $set: {
          status: 'completed',
          completedAt,
        },
      }
    );

    res.json({
      ok: true,
      id,
      status: 'completed',
      completedAt,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/workouts/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) return res.status(400).json({ error: 'Neispravan ID treninga.' });
    const db = await connectToMongo();
    await db.collection('workouts').deleteOne({ _id: new ObjectId(id) });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const server = app.listen(port, '0.0.0.0', () => {
  console.log(`PeakCoach Mongo API radi na portu ${port}`);
});
server.on('error', (err) => {
  console.error('SERVER LISTEN ERROR:', err);
});
// Poruke trenera za određenog klijenta i datum
app.get('/api/coach-notes', async (req, res) => {
  try {
    const clientKey = String(req.query.clientKey || '').trim().toLowerCase();
    if (!clientKey) {
      return res.status(400).json({ error: 'Nedostaje clientKey.' });
    }
    const db = await connectToMongo();
    const notes = await db
      .collection('coach_notes')
      .find({ clientKey })
      .sort({ isoDate: -1, updatedAt: -1 })
      .toArray();

    return res.json({
      notes: notes.map((n) => ({
        id: String(n._id),
        clientKey: n.clientKey,
        isoDate: n.isoDate,
        message: n.message,
        updatedAt: n.updatedAt,
      })),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/coach-notes', requireAdmin, async (req, res) => {
  try {
    const clientKey = String(req.body?.clientKey || '').trim().toLowerCase();
    const isoDate = String(req.body?.isoDate || '').trim();
    const message = String(req.body?.message || '').trim();

    if (!clientKey || !isoDate) {
      return res.status(400).json({ error: 'Potrebni su clientKey i isoDate.' });
    }

    const db = await connectToMongo();
    if (!message) {
      await db.collection('coach_notes').deleteOne({ clientKey, isoDate });
      return res.json({ deleted: true, clientKey, isoDate });
    }

    const doc = {
      clientKey,
      isoDate,
      message,
      trainerEmail: req.adminEmail || '',
      updatedAt: new Date(),
    };

    await db
      .collection('coach_notes')
      .updateOne({ clientKey, isoDate }, { $set: doc }, { upsert: true });

    const saved = await db
      .collection('coach_notes')
      .findOne({ clientKey, isoDate });

    return res.json({
      note: {
        id: String(saved._id),
        clientKey: saved.clientKey,
        isoDate: saved.isoDate,
        message: saved.message,
        updatedAt: saved.updatedAt,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});