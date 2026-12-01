const path = require("node:path");
const dotenv = require("dotenv");
const sql = require("mssql");

// The project keeps its private environment file in backend/.env.
dotenv.config({ path: path.resolve(__dirname, "..", "..", ".env") });

const parseBoolean = (value, fallback = false) => {
  if (value === undefined || value === null || value === "") return fallback;
  return ["1", "true", "yes", "on"].includes(String(value).trim().toLowerCase());
};

const configuredHost = String(process.env.DB_HOST || "").trim();
const hostParts = configuredHost.split("\\", 2);
const serverHost = hostParts[0];
const instanceName = process.env.DB_INSTANCE_NAME || hostParts[1] || undefined;

const dbConfig = {
  server: serverHost,
  ...(instanceName ? {} : { port: Number(process.env.DB_PORT || 1433) }),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  connectionTimeout: Number(process.env.DB_CONNECTION_TIMEOUT || 15000),
  requestTimeout: Number(process.env.DB_REQUEST_TIMEOUT || 30000),
  pool: {
    max: 10,
    min: 0,
    idleTimeoutMillis: 30000,
  },
  options: {
    encrypt: parseBoolean(process.env.DB_ENCRYPT, false),
    trustServerCertificate: parseBoolean(
      process.env.DB_TRUST_SERVER_CERTIFICATE,
      true,
    ),
    enableArithAbort: true,
    ...(instanceName ? { instanceName } : {}),
  },
};

function validateDbConfig() {
  const required = ["DB_HOST", "DB_NAME", "DB_USER", "DB_PASSWORD"];
  const missing = required.filter((key) => !String(process.env[key] || "").trim());
  if (missing.length) {
    const error = new Error(
      `Thiếu cấu hình SQL Server trong backend/.env: ${missing.join(", ")}`,
    );
    error.code = "DB_CONFIG_MISSING";
    throw error;
  }
  if (!instanceName && (!Number.isInteger(dbConfig.port) || dbConfig.port < 1 || dbConfig.port > 65535)) {
    const error = new Error("DB_PORT phải là số nguyên từ 1 đến 65535.");
    error.code = "DB_CONFIG_INVALID";
    throw error;
  }
}

let poolPromise;
let customPoolProvider = null;

function setPoolProvider(providerFn) {
  customPoolProvider = typeof providerFn === "function" ? providerFn : null;
  poolPromise = undefined;
}

function getPool() {
  if (customPoolProvider) {
    return Promise.resolve(customPoolProvider());
  }

  if (!poolPromise) {
    try {
      validateDbConfig();
    } catch (error) {
      return Promise.reject(error);
    }

    const pool = new sql.ConnectionPool(dbConfig);
    poolPromise = pool.connect().catch((error) => {
      poolPromise = undefined;
      throw error;
    });
  }

  return poolPromise;
}

module.exports = {
  sql,
  dbConfig,
  getPool,
  setPoolProvider,
};
