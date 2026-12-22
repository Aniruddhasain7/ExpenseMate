const Budget = require("../models/Budget");
const Expense = require("../models/Expense");
const {
  isValidObjectIdHex,
  escapeRegex,
  parsePositiveNumber,
} = require("../utils/validation");

exports.setBudget = async (req, res) => {
  const userId = req.user.id;
  const { category, monthlyLimit, icon, month } = req.body || {};
  const cleanCategory = typeof category === "string" ? category.trim() : "";
  const parsedLimit = parsePositiveNumber(monthlyLimit);

  if (!cleanCategory || parsedLimit === null) {
    return res.status(400).json({ message: "Valid category and monthly limit are required" });
  }

  try {
    const targetMonth = month || "all";
    const existing = await Budget.findOne({
      userId,
      category: { $regex: new RegExp(`^${escapeRegex(cleanCategory)}$`, "i") },
      month: targetMonth,
    });

    if (existing) {
      existing.category = cleanCategory;
      existing.monthlyLimit = parsedLimit;
      if (icon !== undefined) existing.icon = icon;
      existing.month = targetMonth;
      await existing.save();
      return res.status(200).json({ message: "Budget updated successfully", budget: existing });
    }

    const newBudget = new Budget({
      userId,
      category: cleanCategory,
      monthlyLimit: parsedLimit,
      icon: icon || "",
      month: targetMonth,
    });

    await newBudget.save();
    res.status(201).json({ message: "Budget created successfully", budget: newBudget });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

const getActiveMonthBudgets = async (userId, now = new Date()) => {
  const currentMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const allBudgets = await Budget.find({
    userId,
    month: { $in: ["all", currentMonth] },
  }).sort({ createdAt: -1 });

  const budgetByCategory = new Map();
  for (const b of allBudgets) {
    const key = (b.category || "").trim().toLowerCase();
    const existing = budgetByCategory.get(key);
    if (!existing || (existing.month === "all" && b.month === currentMonth)) {
      budgetByCategory.set(key, b);
    }
  }
  return Array.from(budgetByCategory.values());
};

exports.getActiveMonthBudgets = getActiveMonthBudgets;

exports.getBudgets = async (req, res) => {
  const userId = req.user.id;

  try {
    const now = new Date();
    const budgets = await getActiveMonthBudgets(userId, now);

    const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const endOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999));

    const expenses = await Expense.find({
      userId,
      date: { $gte: startOfMonth, $lte: endOfMonth },
    });

    const spentMap = {};
    expenses.forEach((e) => {
      const catKey = (e.category || "Other").trim().toLowerCase();
      spentMap[catKey] = (spentMap[catKey] || 0) + Number(e.amount || 0);
    });

    const enrichedBudgets = budgets.map((b) => {
      const catKey = (b.category || "").trim().toLowerCase();
      const spent = spentMap[catKey] || 0;
      const limit = b.monthlyLimit;
      const remaining = limit - spent;
      const percentage = limit > 0 ? Math.round((spent / limit) * 100) : 0;

      let status = "safe";
      if (percentage >= 100) {
        status = "exceeded";
      } else if (percentage >= 75) {
        status = "warning";
      }

      return {
        _id: b._id,
        category: b.category,
        monthlyLimit: limit,
        icon: b.icon,
        month: b.month,
        spent,
        remaining,
        percentage,
        status,
      };
    });

    const totalBudget = enrichedBudgets.reduce((acc, curr) => acc + curr.monthlyLimit, 0);
    const totalSpent = enrichedBudgets.reduce((acc, curr) => acc + curr.spent, 0);
    const exceededCount = enrichedBudgets.filter((b) => b.status === "exceeded").length;
    const warningCount = enrichedBudgets.filter((b) => b.status === "warning").length;

    res.status(200).json({
      budgets: enrichedBudgets,
      summary: {
        totalBudget,
        totalSpent,
        exceededCount,
        warningCount,
      },
    });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

exports.deleteBudget = async (req, res) => {
  const userId = req.user.id;
  const { id } = req.params;

  if (!isValidObjectIdHex(id)) {
    return res.status(400).json({ message: "Invalid budget ID" });
  }

  try {
    const deleted = await Budget.findOneAndDelete({ _id: id, userId });
    if (!deleted) {
      return res.status(404).json({ message: "Budget not found" });
    }
    res.status(200).json({ message: "Budget deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};
