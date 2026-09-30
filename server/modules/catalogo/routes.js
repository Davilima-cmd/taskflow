const { Router } = require("express");
const multer = require("multer");
const path = require("node:path");
const fs = require("node:fs");
const crypto = require("node:crypto");
const controller = require("./controller");
const validator = require("./validator");
const { requireAuth, requireCompany } = require("../../middleware/requireAuth");

const router = Router();
router.use(requireAuth);
router.use(requireCompany);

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
    cb(null, `${uniqueSuffix}${path.extname(file.originalname)}`);
  },
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Formato inv?lido. Apenas PNG/JPEG/WEBP s?o permitidos!"), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 },
});

// ?? Productos
router.get("/", (req, res) => controller.index(req, res));
router.get("/categories", (req, res) => controller.categories(req, res));
router.post("/categories", (req, res) => controller.storeCategory(req, res));
router.put("/categories/:id", (req, res) => controller.updateCategory(req, res));
router.delete("/categories/:id", (req, res) => controller.destroyCategory(req, res));
router.get("/:id", (req, res) => controller.show(req, res));
router.post("/", upload.single("image"), validator.validateCreateProduct, (req, res) => controller.store(req, res));
router.put("/:id", upload.single("image"), (req, res) => controller.update(req, res));
router.delete("/:id", (req, res) => controller.destroy(req, res));

module.exports = router;
