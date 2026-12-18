const path = require("node:path");
const cors = require("cors");
const dotenv = require("dotenv");
const express = require("express");
const { getPool } = require("./src/config/db");
const authRoutes = require("./src/routes/authRoutes");
const taskRoutes = require("./src/routes/taskRoutes");
const documentRoutes = require("./src/routes/documentRoutes");
const sprint1Routes = require("./src/routes/sprint1Routes");
const directionRoutes = require("./src/routes/directionRoutes");
const approvalRoutes = require("./src/routes/approvalRoutes");
const extensionRoutes = require("./src/routes/extensionRoutes");
const { createAttachmentRouter } = require("./src/routes/attachmentRoutes");
const meetingRoutes = require("./src/routes/meetingRoutes");
const briefingRoutes = require("./src/routes/briefingRoutes");
const quickAskRoutes = require("./src/routes/quickAskRoutes");
const adminRoutes = require("./src/routes/adminRoutes");        // bổ sung: tài khoản, nhật ký, dữ liệu mẫu
const draftingRoutes = require("./src/routes/draftingRoutes");  // bổ sung: soạn thảo theo mẫu NĐ 30
const {
  mapErrorToHttp,
  sendError,
  sendSuccess,
} = require("./src/utils/apiResponse");

dotenv.config({ path: path.resolve(__dirname, "..", ".env") });

const app = express();
const PORT = Number(process.env.PORT || 8080);

app.use(
  cors({
    origin: process.env.CORS_ORIGIN || "http://localhost:5173",
    // cho trình duyệt đọc tên tệp khi tải .docx / .csv
    exposedHeaders: ["Content-Disposition"],
  }),
);
app.use(express.json());

app.get("/api/health", async (req, res) => {
  try {
    const pool = await getPool();
    await pool.request().query("SELECT 1 AS [health_check]");

    return sendSuccess(res, {
      database: "connected",
    });
  } catch (error) {
    console.error("SQL Server health check failed:", error.message);

    return sendError(
      res,
      503,
      "DATABASE_UNAVAILABLE",
      "Không thể kết nối SQL Server.",
    );
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api/deadlines", taskRoutes);
app.use("/api/directions", directionRoutes);
app.use("/api/approvals", approvalRoutes);
app.use("/api/extensions", extensionRoutes);
app.use("/api/meetings", meetingRoutes);     // 3.3
app.use("/api/briefing", briefingRoutes);    // 3.2
app.use("/api/quick-ask", quickAskRoutes);   // 3.4
app.use("/api/admin", adminRoutes);
app.use("/api/drafting", draftingRoutes);
app.use("/api/documents", createAttachmentRouter());
app.use("/api", sprint1Routes);

app.use("/api", (req, res) => {
  return sendError(
    res,
    404,
    "NOT_FOUND",
    "Không tìm thấy đường dẫn API yêu cầu.",
  );
});

app.use((error, req, res, next) => {
  if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
    return sendError(
      res,
      400,
      "BAD_REQUEST",
      "Dữ liệu JSON gửi lên không hợp lệ.",
      50400,
    );
  }

  const mapped = mapErrorToHttp(error);
  if (mapped.status === 500) {
    console.error("Unhandled API error:", error);
  }

  return sendError(
    res,
    mapped.status,
    mapped.code,
    mapped.message,
    mapped.sqlError,
  );
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
  });
}

module.exports = {
  app,
  getPool,
};
