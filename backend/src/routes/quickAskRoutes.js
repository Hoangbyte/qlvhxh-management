/**
 * 3.4 – Hỏi tình hình.
 *   POST /api/quick-ask { question }  -> { intent, answer, scope, filters, as_of, items[], link, examples[] }
 *   GET  /api/quick-ask/examples      -> câu hỏi mẫu
 */
const express = require("express");
const quickAskService = require("../services/quickAskService");
const { requireAuth } = require("../middleware/authMiddleware");
const { sendSuccess } = require("../utils/apiResponse");

const router = express.Router();
router.use(requireAuth);

router.get("/examples", (req, res) => sendSuccess(res, quickAskService.EXAMPLES));

router.post("/", async (req, res, next) => {
  try {
    const data = await quickAskService.answer({ auth: req.auth, question: (req.body || {}).question });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
