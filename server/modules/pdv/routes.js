const { Router } = require("express");
const controller = require("./controller");
const { requireAuth, requireCompany } = require("../../middleware/requireAuth");

const router = Router();
router.use(requireAuth);
router.use(requireCompany);

router.get("/products", (req, res) => controller.products(req, res));
router.get("/customers", (req, res) => controller.customers(req, res));
router.post("/customers", (req, res) => controller.createCustomer(req, res));
router.get("/sellers", (req, res) => controller.sellers(req, res));
router.get("/summary", (req, res) => controller.summary(req, res));
router.post("/orders", (req, res) => controller.checkout(req, res));
router.post("/orders/:id/pay", (req, res) => controller.pay(req, res));

module.exports = router;
