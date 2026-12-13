const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const MIME_TO_EXT = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const uploadDir = path.join(__dirname, "..", "uploads");

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = MIME_TO_EXT[file.mimetype] || ".png";
    const uniqueId = crypto.randomBytes(12).toString("hex");
    cb(null, `${Date.now()}-${uniqueId}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || "").toLowerCase();
  const allowedExts = [".jpeg", ".jpg", ".png", ".webp"];
  if (MIME_TO_EXT[file.mimetype] && allowedExts.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error("Only .jpeg, .jpg, .png and .webp image formats are allowed"), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 },
});

module.exports = upload;
