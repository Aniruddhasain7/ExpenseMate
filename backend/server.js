require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const app = express();
const connectDB = require("./config/db");

app.set("trust proxy", 1);

[
  path.join(__dirname, "uploads"),
  path.join(__dirname, "uploads", "receipts"),
].forEach((dir) => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

const authRoutes = require("./routes/authRoutes");
const incomeRoutes = require("./routes/incomeRoutes");
const expenseRoutes = require("./routes/expenseRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const recurringRoutes = require("./routes/recurringRoutes");
const receiptRoutes = require("./routes/receiptRoutes");
const budgetRoutes = require("./routes/budgetRoutes");
const goalRoutes = require("./routes/goalRoutes");
const copilotRoutes = require("./routes/copilotRoutes");

const allowedOrigin = process.env.CLIENT_URL
  ? process.env.CLIENT_URL.replace(/\/+$/, "")
  : "*";

app.use(
  cors({
    origin: allowedOrigin,
    methods: ["GET", "POST", "PUT", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization", "x-api-key", "x-groq-api-key"],
  }),
);

app.get("/", (req, res) => {
  res.send("ExpenseMate API is running 🚀");
});

app.use(express.json());

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/income", incomeRoutes);
app.use("/api/v1/expense", expenseRoutes);
app.use("/api/v1/dashboard", dashboardRoutes);
app.use("/api/v1/recurring", recurringRoutes);
app.use("/api/v1/receipt", receiptRoutes);
app.use("/api/v1/budget", budgetRoutes);
app.use("/api/v1/goals", goalRoutes);
app.use("/api/v1/copilot", copilotRoutes);

app.use(
  "/uploads",
  express.static(path.join(__dirname, "uploads"), {
    setHeaders: (res) => {
      res.setHeader("X-Content-Type-Options", "nosniff");
    },
  }),
);

app.use((err, req, res, next) => {
  if (err?.name === "MulterError") {
    return res.status(400).json({ message: err.message });
  }
  if (err) {
    const status = err.statusCode || (err.message?.includes("allowed") ? 400 : 500);
    return res.status(status).json({ message: err.message || "Server Error" });
  }
  next();
});

const PORT = process.env.PORT || 5000;

connectDB().then(() => {
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
});
