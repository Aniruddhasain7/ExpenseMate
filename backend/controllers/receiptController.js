const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const MIME_TO_EXT = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/gif": ".gif",
  "image/webp": ".webp",
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, "../uploads/receipts");
    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = MIME_TO_EXT[file.mimetype] || ".png";
    const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(8).toString("hex")}`;
    cb(null, uniqueSuffix + ext);
  },
});

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || "").toLowerCase();
  const allowedExts = [".jpg", ".jpeg", ".png", ".gif", ".webp"];
  if (MIME_TO_EXT[file.mimetype] && allowedExts.includes(ext)) cb(null, true);
  else cb(new Error("Only image files (.jpg, .png, .gif, .webp) are allowed"), false);
};

const upload = multer({ storage, fileFilter, limits: { fileSize: 5 * 1024 * 1024 } });


exports.uploadReceipt = [
  upload.single("receipt"),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: "No file uploaded" });
      }

      const fileUrl = `/uploads/receipts/${req.file.filename}`;


      res.status(200).json({
        fileUrl,
        parsed: {
          amount: null,
          date: null,
          category: null,
          description: null,
        },
        message: "Receipt uploaded. Please verify extracted data.",
      });
    } catch (error) {
      console.error("RECEIPT UPLOAD ERROR:", error);
      res.status(500).json({ message: error.message || "Server Error" });
    }
  },
];
