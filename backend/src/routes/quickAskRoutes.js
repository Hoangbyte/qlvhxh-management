const express = require("express");
const { requireAuth } = require("../middleware/authMiddleware");
const { quickAsk } = require("../services/quickAskService");
const { sendSuccess } = require("../utils/apiResponse");

const router = express.Router();

router.post("/", requireAuth, async (req, res, next) => {
  try {
    return sendSuccess(res, await quickAsk(req.auth, req.body?.question));
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
