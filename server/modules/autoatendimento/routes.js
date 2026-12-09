const { Router } = require("express");
const multer = require("multer");
const path = require("node:path");
const fs = require("node:fs");
const crypto = require("node:crypto");
const rateLimit = require("../../middleware/rateLimiter");
const controller = require("./controller");
const { requireAuth, requireCompany } = require("../../middleware/requireAuth");

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadDir = path.join(__dirname, "../../public/uploads");
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;
    const extensionByMime = {
      "image/jpeg": ".jpg",
      "image/png": ".png",
      "image/webp": ".webp",
    };
    cb(null, `${uniqueSuffix}${extensionByMime[file.mimetype] || ".bin"}`);
  },
});

const allowedMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!allowedMimeTypes.has(file.mimetype)) {
      return cb(new Error("Apenas imagens JPEG, PNG ou WebP são aceitas."));
    }
    return cb(null, true);
  },
});

function hasValidImageSignature(filePath, mimeType) {
  const header = fs.readFileSync(filePath).subarray(0, 12);
  if (mimeType === "image/jpeg") {
    return header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return header.equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  }
  if (mimeType === "image/webp") {
    return header.toString("ascii", 0, 4) === "RIFF" &&
      header.toString("ascii", 8, 12) === "WEBP";
  }
  return false;
}

function validateImageSignature(req, res, next) {
  if (!req.file) return next();
  try {
    if (!hasValidImageSignature(req.file.path, req.file.mimetype)) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ error: "Arquivo de imagem inválido." });
    }
    return next();
  } catch (error) {
    if (req.file.path && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    return next(error);
  }
}

// ?? Rutas P?BLICAS (sin autenticaci?n) ? Autoatendimento del cliente
const publicLimiter = rateLimit(20, 60000);
const publicRouter = Router();
publicRouter.get("/self-order", publicLimiter, (req, res) =>
  controller.publicConfig(req, res),
);
publicRouter.post("/self-order", publicLimiter, (req, res) =>
  controller.submitOrder(req, res),
);
publicRouter.post("/self-order/payment", publicLimiter, upload.single("image"), validateImageSignature, (req, res) =>
  controller.submitReceipt(req, res),
);
publicRouter.get("/self-order/acompanhar", publicLimiter, (req, res) =>
  controller.trackOrder(req, res),
);

// ?? Rutas do Operador (autenticadas)
const router = Router();
router.use(requireAuth);
router.use(requireCompany);
router.get("/", (req, res) => controller.index(req, res));
router.get("/summary", (req, res) => controller.summary(req, res));
router.post("/:id/mark-paid", (req, res) => controller.markPaid(req, res));
router.get("/:id", (req, res) => controller.show(req, res));
router.post("/receipts/:id/validate", (req, res) =>
  controller.validateReceipt(req, res),
);

module.exports = { router, publicRouter };
