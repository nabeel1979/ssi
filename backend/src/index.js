import "dotenv/config";
import express from "express";
import cors from "cors";
import sql from "mssql";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import multer from "multer";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOAD_ROOT = path.join(__dirname, "..", "uploads");
const UPLOAD_NEWS = path.join(UPLOAD_ROOT, "news");
fs.mkdirSync(UPLOAD_NEWS, { recursive: true });

/** مسار مخزّن تحت /uploads/news/ فقط (بدون روابط http) */
function sanitizeStoredImagePath(input) {
  let raw = String(input ?? "")
    .trim()
    .replace(/\\/g, "/");
  if (!raw) return null;
  raw = raw.replace(/\/+$/, "");
  const normalized = raw.startsWith("/") ? raw : `/${raw}`;
  const prefix = "/uploads/news/";
  if (!normalized.startsWith(prefix)) return null;
  const base = path.posix.basename(normalized);
  if (!base || base === "." || base === ".." || base.includes("..")) return null;
  if (base.length > 220) return null;
  if (/[/\\]/.test(base)) return null;
  return `${prefix}${base}`;
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_NEWS),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "") || "";
    const safeExt = ext && ext.length <= 8 && /^\.[a-zA-Z0-9]+$/.test(ext) ? ext : "";
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 10)}${safeExt || ".img"}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024, files: 5 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith("image/")) cb(null, true);
    else cb(new Error("Images only"));
  },
});

const newsImageFields = upload.fields([
  { name: "image1", maxCount: 1 },
  { name: "image2", maxCount: 1 },
  { name: "image3", maxCount: 1 },
  { name: "image4", maxCount: 1 },
  { name: "image5", maxCount: 1 },
]);

function isMultipartNews(req) {
  const ct = String(req.headers["content-type"] || "").toLowerCase();
  return ct.includes("multipart/form-data");
}

function newsUploadMiddleware(req, res, next) {
  if (!isMultipartNews(req)) {
    req._newsMultipart = false;
    return next();
  }
  req._newsMultipart = true;
  return newsImageFields(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    return next();
  });
}

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(cors({ origin: process.env.CORS_ORIGIN || true }));
app.use(express.json());
app.use("/uploads", express.static(UPLOAD_ROOT));

const useWindowsAuth = process.env.DB_WINDOWS_AUTH === "true";

const poolConfig = {
  server: process.env.DB_SERVER || "localhost",
  database: process.env.DB_DATABASE || "AppDb",
  options: {
    encrypt: process.env.DB_ENCRYPT !== "false",
    trustServerCertificate: process.env.DB_TRUST_CERT === "true",
    trustedConnection: useWindowsAuth,
  },
};

if (!useWindowsAuth) {
  poolConfig.user = process.env.DB_USER;
  poolConfig.password = process.env.DB_PASSWORD;
}

const portEnv = process.env.DB_PORT;
if (portEnv !== undefined && String(portEnv).trim() !== "") {
  const n = Number(portEnv);
  if (!Number.isNaN(n)) poolConfig.port = n;
} else if (!String(poolConfig.server).includes("\\")) {
  poolConfig.port = 1433;
}

let poolPromise;

function getPool() {
  if (!poolPromise) {
    if (!useWindowsAuth && (!poolConfig.user || poolConfig.password === undefined || poolConfig.password === null)) {
      throw new Error(
        "Missing DB_USER or DB_PASSWORD. Copy .env.example to .env and set SQL Server credentials. | لم يُضبط DB_USER أو DB_PASSWORD في ملف backend/.env"
      );
    }
    poolPromise = sql.connect(poolConfig);
  }
  return poolPromise;
}

/** يقرأ أعمدة SQL بغض النظر عن حالة الأحرف (مخرجات OUTPUT / tedious) */
function col(row, name) {
  if (!row || typeof row !== "object") return undefined;
  const keys = Object.keys(row);
  const found = keys.find((k) => k.toLowerCase() === name.toLowerCase());
  return found ? row[found] : undefined;
}

/** @param {Record<string, unknown>} row */
function mapNewsRow(row) {
  if (!row || typeof row !== "object") {
    throw new Error("Invalid news row");
  }
  const urls = [1, 2, 3, 4, 5].map((i) => {
    const v = col(row, `ImageUrl${i}`);
    return typeof v === "string" && v.trim() ? v.trim() : null;
  });
  const images = urls.filter((u) => u != null);
  return {
    id: col(row, "Id"),
    title: col(row, "Title"),
    summary: col(row, "Summary") ?? null,
    body: col(row, "Body") ?? null,
    images,
    imageSlots: urls,
    publishedAt: col(row, "PublishedAt"),
  };
}

const JWT_SECRET = process.env.JWT_SECRET || "news-secret-key-change-in-production";
const JWT_EXPIRES = process.env.JWT_EXPIRES || "7d";

function authMiddleware(req, res, next) {
  const header = req.headers["authorization"] || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "غير مصرح" });
  try {
    req.jwtUser = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: "الجلسة منتهية أو غير صالحة" });
  }
}

function adminOnly(req, res, next) {
  if (req.jwtUser?.role !== "admin") return res.status(403).json({ error: "للمديرين فقط" });
  next();
}

function mapUserRow(row) {
  return {
    id: col(row, "Id"),
    username: col(row, "Username"),
    fullName: col(row, "FullName") ?? null,
    role: col(row, "Role"),
    isActive: col(row, "IsActive") === true || col(row, "IsActive") === 1,
    createdAt: col(row, "CreatedAt"),
  };
}

app.get("/api/health", async (_req, res) => {
  try {
    await getPool();
    await sql.query`SELECT 1 AS ok`;
    res.json({ status: "ok", database: "connected" });
  } catch (err) {
    res.status(503).json({
      status: "degraded",
      database: "disconnected",
      message: err.message,
    });
  }
});

app.get("/api/items", async (_req, res) => {
  try {
    await getPool();
    const result = await sql.query`
      SELECT Id, Name, CreatedAt
      FROM dbo.Items
      ORDER BY Id DESC
    `;
    res.json(result.recordset);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/items", async (req, res) => {
  const name = String(req.body?.name ?? "").trim();
  if (!name) {
    return res.status(400).json({ error: "Name is required" });
  }
  try {
    await getPool();
    const result = await sql.query`
      INSERT INTO dbo.Items (Name)
      OUTPUT INSERTED.Id, INSERTED.Name, INSERTED.CreatedAt
      VALUES (${name})
    `;
    res.status(201).json(result.recordset[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/contacts", async (_req, res) => {
  try {
    await getPool();
    const result = await sql.query`
      SELECT Id, Email, Phone, CreatedAt
      FROM dbo.Contacts
      ORDER BY Id DESC
    `;
    res.json(result.recordset);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/contacts", async (req, res) => {
  const email = String(req.body?.email ?? "").trim();
  const phone = String(req.body?.phone ?? "").trim();
  if (!email) {
    return res.status(400).json({ error: "Email is required" });
  }
  if (!email.includes("@")) {
    return res.status(400).json({ error: "Invalid email" });
  }
  if (!phone) {
    return res.status(400).json({ error: "Phone is required" });
  }
  try {
    await getPool();
    const result = await sql.query`
      INSERT INTO dbo.Contacts (Email, Phone)
      OUTPUT INSERTED.Id, INSERTED.Email, INSERTED.Phone, INSERTED.CreatedAt
      VALUES (${email}, ${phone})
    `;
    res.status(201).json(result.recordset[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/news", async (_req, res) => {
  try {
    await getPool();
    const result = await sql.query`
      SELECT Id, Title, Summary, Body, ImageUrl1, ImageUrl2, ImageUrl3, ImageUrl4, ImageUrl5, PublishedAt
      FROM dbo.News
      ORDER BY PublishedAt DESC, Id DESC
    `;
    res.json(result.recordset.map(mapNewsRow));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/news/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ error: "Invalid id" });
  }
  try {
    await getPool();
    const result = await sql.query`
      SELECT TOP (1) Id, Title, Summary, Body, ImageUrl1, ImageUrl2, ImageUrl3, ImageUrl4, ImageUrl5, PublishedAt
      FROM dbo.News
      WHERE Id = ${id}
    `;
    const row = result.recordset[0];
    if (!row) {
      return res.status(404).json({ error: "Not found" });
    }
    res.json(mapNewsRow(row));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/news", newsUploadMiddleware, async (req, res) => {
  const title = String(req.body?.title ?? "").trim();
  if (!title) {
    return res.status(400).json({ error: "Title is required" });
  }
  const summary = String(req.body?.summary ?? "").trim() || null;
  const bodyText = String(req.body?.body ?? "").trim() || null;

  let slots;
  if (req._newsMultipart) {
    slots = [1, 2, 3, 4, 5].map((i) => {
      const arr = req.files?.[`image${i}`];
      const f = arr?.[0];
      if (f?.filename) return `/uploads/news/${f.filename}`;
      const manual = sanitizeStoredImagePath(req.body?.[`path${i}`]);
      return manual;
    });
  } else {
    const rawImages = Array.isArray(req.body?.images) ? req.body.images : [];
    slots = [0, 1, 2, 3, 4].map((i) => {
      const s = String(rawImages[i] ?? "").trim();
      return s || null;
    });
  }

  try {
    await getPool();
    const result = await sql.query`
      INSERT INTO dbo.News (Title, Summary, Body, ImageUrl1, ImageUrl2, ImageUrl3, ImageUrl4, ImageUrl5)
      VALUES (${title}, ${summary}, ${bodyText}, ${slots[0]}, ${slots[1]}, ${slots[2]}, ${slots[3]}, ${slots[4]});
      SELECT Id, Title, Summary, Body, ImageUrl1, ImageUrl2, ImageUrl3, ImageUrl4, ImageUrl5, PublishedAt
      FROM dbo.News
      WHERE Id = CAST(SCOPE_IDENTITY() AS INT);
    `;
    const sets = result.recordsets;
    let row;
    if (sets && sets.length) {
      for (let i = sets.length - 1; i >= 0; i--) {
        const candidate = sets[i]?.[0];
        if (candidate && (col(candidate, "Id") != null || candidate.Id != null || candidate.id != null)) {
          row = candidate;
          break;
        }
      }
    }
    if (!row) row = result.recordset?.[0];
    if (!row) {
      return res.status(500).json({ error: "Insert succeeded but no row returned" });
    }
    res.status(201).json(mapNewsRow(row));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.put("/api/news/:id", newsUploadMiddleware, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ error: "Invalid id" });
  }
  const title = String(req.body?.title ?? "").trim();
  if (!title) {
    return res.status(400).json({ error: "Title is required" });
  }
  const summary = String(req.body?.summary ?? "").trim() || null;
  const bodyText = String(req.body?.body ?? "").trim() || null;
  const youtubeUrl = String(req.body?.youtubeUrl ?? "").trim() || null;

  let slots;
  if (req._newsMultipart) {
    slots = [1, 2, 3, 4, 5].map((i) => {
      const arr = req.files?.[`image${i}`];
      const f = arr?.[0];
      if (f?.filename) return `/uploads/news/${f.filename}`;
      const manual = sanitizeStoredImagePath(req.body?.[`path${i}`]);
      return manual;
    });
  } else {
    const rawImages = Array.isArray(req.body?.images) ? req.body.images : [];
    slots = [0, 1, 2, 3, 4].map((i) => {
      const s = String(rawImages[i] ?? "").trim();
      return s || null;
    });
  }

  try {
    await getPool();

    // تحقق من وجود الخبر
    const check = await sql.query`SELECT TOP(1) Id FROM dbo.News WHERE Id = ${id}`;
    if (!check.recordset[0]) {
      return res.status(404).json({ error: "Not found" });
    }

    // تحديث الخبر مع YoutubeUrl إن وجد العمود
    try {
      await sql.query`
        UPDATE dbo.News
        SET Title=${title}, Summary=${summary}, Body=${bodyText},
            ImageUrl1=${slots[0]}, ImageUrl2=${slots[1]}, ImageUrl3=${slots[2]},
            ImageUrl4=${slots[3]}, ImageUrl5=${slots[4]}, YoutubeUrl=${youtubeUrl}
        WHERE Id=${id}
      `;
    } catch (updateErr) {
      // إذا لم يوجد عمود YoutubeUrl، نحدّث بدونه
      if (String(updateErr.message).toLowerCase().includes("youtubeurl") || String(updateErr.message).toLowerCase().includes("invalid column")) {
        await sql.query`
          UPDATE dbo.News
          SET Title=${title}, Summary=${summary}, Body=${bodyText},
              ImageUrl1=${slots[0]}, ImageUrl2=${slots[1]}, ImageUrl3=${slots[2]},
              ImageUrl4=${slots[3]}, ImageUrl5=${slots[4]}
          WHERE Id=${id}
        `;
      } else {
        throw updateErr;
      }
    }

    const result = await sql.query`
      SELECT TOP(1) Id, Title, Summary, Body, ImageUrl1, ImageUrl2, ImageUrl3, ImageUrl4, ImageUrl5, PublishedAt
      FROM dbo.News WHERE Id = ${id}
    `;
    res.json(mapNewsRow(result.recordset[0]));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.delete("/api/news/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ error: "Invalid id" });
  }
  try {
    await getPool();
    const result = await sql.query`DELETE FROM dbo.News WHERE Id = ${id}`;
    const n = result.rowsAffected?.[0] ?? 0;
    if (n === 0) {
      return res.status(404).json({ error: "Not found" });
    }
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ─── AUTH ───────────────────────────────────────────────────────────────────

app.post("/api/auth/login", async (req, res) => {
  const username = String(req.body?.username ?? "").trim();
  const password = String(req.body?.password ?? "");
  if (!username || !password) return res.status(400).json({ error: "اسم المستخدم وكلمة المرور مطلوبان" });
  try {
    await getPool();
    const result = await sql.query`
      SELECT TOP(1) Id, Username, FullName, PasswordHash, Role, IsActive
      FROM dbo.Users WHERE Username = ${username}
    `;
    const row = result.recordset[0];
    if (!row) return res.status(401).json({ error: "اسم المستخدم أو كلمة المرور غير صحيحة" });
    if (!(col(row, "IsActive") === true || col(row, "IsActive") === 1))
      return res.status(403).json({ error: "الحساب معطّل" });
    const match = await bcrypt.compare(password, col(row, "PasswordHash"));
    if (!match) return res.status(401).json({ error: "اسم المستخدم أو كلمة المرور غير صحيحة" });
    const user = { id: col(row, "Id"), username: col(row, "Username"), fullName: col(row, "FullName") ?? null, role: col(row, "Role") };
    const token = jwt.sign(user, JWT_SECRET, { expiresIn: JWT_EXPIRES });
    res.json({ token, user });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ─── USERS ──────────────────────────────────────────────────────────────────

app.get("/api/users", authMiddleware, adminOnly, async (_req, res) => {
  try {
    await getPool();
    const result = await sql.query`
      SELECT Id, Username, FullName, Role, IsActive, CreatedAt FROM dbo.Users ORDER BY Id
    `;
    res.json(result.recordset.map(mapUserRow));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/users", authMiddleware, adminOnly, async (req, res) => {
  const username = String(req.body?.username ?? "").trim();
  const password = String(req.body?.password ?? "");
  const fullName = String(req.body?.fullName ?? "").trim() || null;
  const role = ["admin", "editor"].includes(req.body?.role) ? req.body.role : "editor";
  if (!username || !password) return res.status(400).json({ error: "اسم المستخدم وكلمة المرور مطلوبان" });
  try {
    await getPool();
    const hash = await bcrypt.hash(password, 10);
    const result = await sql.query`
      INSERT INTO dbo.Users (Username, FullName, PasswordHash, Role)
      OUTPUT INSERTED.Id, INSERTED.Username, INSERTED.FullName, INSERTED.Role, INSERTED.IsActive, INSERTED.CreatedAt
      VALUES (${username}, ${fullName}, ${hash}, ${role})
    `;
    res.status(201).json(mapUserRow(result.recordset[0]));
  } catch (err) {
    if (String(err.message).includes("UNIQUE") || String(err.message).includes("duplicate")) {
      return res.status(409).json({ error: "اسم المستخدم مستخدم بالفعل" });
    }
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.put("/api/users/:id", authMiddleware, adminOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "Invalid id" });
  const fullName = req.body?.fullName !== undefined ? (String(req.body.fullName).trim() || null) : undefined;
  const role = ["admin", "editor"].includes(req.body?.role) ? req.body.role : undefined;
  const isActive = typeof req.body?.isActive === "boolean" ? req.body.isActive : undefined;
  const password = req.body?.password ? String(req.body.password) : null;
  try {
    await getPool();
    if (password) {
      const hash = await bcrypt.hash(password, 10);
      await sql.query`UPDATE dbo.Users SET PasswordHash=${hash} WHERE Id=${id}`;
    }
    if (fullName !== undefined) await sql.query`UPDATE dbo.Users SET FullName=${fullName} WHERE Id=${id}`;
    if (role !== undefined) await sql.query`UPDATE dbo.Users SET Role=${role} WHERE Id=${id}`;
    if (isActive !== undefined) await sql.query`UPDATE dbo.Users SET IsActive=${isActive ? 1 : 0} WHERE Id=${id}`;
    const result = await sql.query`
      SELECT Id, Username, FullName, Role, IsActive, CreatedAt FROM dbo.Users WHERE Id=${id}
    `;
    if (!result.recordset[0]) return res.status(404).json({ error: "Not found" });
    res.json(mapUserRow(result.recordset[0]));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.delete("/api/users/:id", authMiddleware, adminOnly, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "Invalid id" });
  try {
    await getPool();
    const result = await sql.query`DELETE FROM dbo.Users WHERE Id=${id}`;
    if ((result.rowsAffected?.[0] ?? 0) === 0) return res.status(404).json({ error: "Not found" });
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`API listening on http://localhost:${PORT}`);
});
