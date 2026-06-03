const express = require("express");
const router = express.Router();
const { protect } = require("../middlewares/authMiddleware");
const {
  getNotifications,
  markAllRead,
  markOneRead,
  clearRead,
} = require("../controllers/notificationController");

router.use(protect);

router.get("/", getNotifications);
router.patch("/read", markAllRead);
router.patch("/:id/read", markOneRead);
router.delete("/", clearRead);

module.exports = router;