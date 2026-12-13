const xlsx = require("xlsx");
const Expense = require("../models/Expense");
const { processUserRecurring } = require("./recurringController");
const {
  isValidObjectIdHex,
  escapeRegex,
  sanitizeSpreadsheetCell,
  parsePositiveNumber,
  parseValidDate,
  parseEndDate,
} = require("../utils/validation");

exports.addExpense = async (req, res) => {
  try {
    const { icon, category, amount, date } = req.body || {};
    const cleanCategory = typeof category === "string" ? category.trim() : "";
    const parsedAmount = parsePositiveNumber(amount);
    const parsedDate = parseValidDate(date);

    if (!cleanCategory || parsedAmount === null || !parsedDate) {
      return res.status(400).json({ message: "Valid category, positive amount, and date are required" });
    }

    const newExpense = await Expense.create({
      userId: req.user._id,   
      icon,
      category: cleanCategory,
      amount: parsedAmount,
      date: parsedDate,
    });

    res.status(201).json(newExpense);
  } catch (error) {
    console.error("ADD EXPENSE ERROR:", error);
    res.status(500).json({ message: "Server Error" });
  }
};

exports.getAllExpense = async (req, res) => {
  try {
    await processUserRecurring(req.user._id);
    const { search, category, startDate, endDate, minAmount, maxAmount } = req.query;
    const filter = { userId: req.user._id };

    const categoryConditions = [];
    if (category) {
      categoryConditions.push({ category: { $regex: escapeRegex(category), $options: "i" } });
    }
    if (search) {
      categoryConditions.push({ category: { $regex: escapeRegex(search), $options: "i" } });
    }
    if (categoryConditions.length === 1) {
      filter.category = categoryConditions[0].category;
    } else if (categoryConditions.length > 1) {
      filter.$and = categoryConditions;
    }

    if (startDate || endDate) {
      const parsedStart = startDate ? parseValidDate(startDate) : null;
      const parsedEnd = endDate ? parseEndDate(endDate) : null;
      if ((startDate && !parsedStart) || (endDate && !parsedEnd)) {
        return res.status(400).json({ message: "Invalid date filter" });
      }
      filter.date = {};
      if (parsedStart) filter.date.$gte = parsedStart;
      if (parsedEnd) filter.date.$lte = parsedEnd;
    }
    if (minAmount !== undefined || maxAmount !== undefined) {
      const min = minAmount !== undefined && minAmount !== "" ? Number(minAmount) : null;
      const max = maxAmount !== undefined && maxAmount !== "" ? Number(maxAmount) : null;
      if ((min !== null && !Number.isFinite(min)) || (max !== null && !Number.isFinite(max))) {
        return res.status(400).json({ message: "Invalid amount filter" });
      }
      if (min !== null || max !== null) {
        filter.amount = {};
        if (min !== null) filter.amount.$gte = min;
        if (max !== null) filter.amount.$lte = max;
      }
    }

    const expense = await Expense.find(filter).sort({ date: -1 });
    res.status(200).json(expense);
  } catch (error) {
    console.error("GET EXPENSE ERROR:", error);
    res.status(500).json({ message: "Server Error" });
  }
};

exports.deleteExpense = async (req, res) => {
  try {
    if (!isValidObjectIdHex(req.params.id)) {
      return res.status(400).json({ message: "Invalid expense ID" });
    }
    const deleted = await Expense.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!deleted) {
      return res.status(404).json({ message: "Expense not found" });
    }
    res.status(200).json({ message: "Expense deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Server Error" });
  }
};

exports.downloadExpenseExcel = async (req, res) => {
  try {
    const expenses = await Expense.find({
      userId: req.user._id,
    }).sort({ date: -1 });

    const totalExpense = expenses.reduce(
      (sum, item) => sum + Number(item.amount || 0),
      0
    );

    const data = expenses.map((item, index) => ({
      "#": index + 1,
      Date: item.date
        ? new Date(item.date).toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric",
          })
        : "N/A",
      Category: sanitizeSpreadsheetCell(item.category || "Uncategorized"),
      Amount: Number(item.amount || 0),
    }));

    if (data.length > 0) {
      data.push({
        "#": "",
        Date: "TOTAL",
        Category: "",
        Amount: totalExpense,
      });
    }

    const wb = xlsx.utils.book_new();
    const ws = xlsx.utils.json_to_sheet(data);

    ws["!cols"] = [{ wch: 6 }, { wch: 16 }, { wch: 25 }, { wch: 16 }];
    xlsx.utils.book_append_sheet(wb, ws, "Expenses");

    const buffer = xlsx.write(wb, { type: "buffer", bookType: "xlsx" });
    const filename = `Expense_Report_${new Date().toISOString().split("T")[0]}.xlsx`;

    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    return res.send(buffer);
  } catch (error) {
    console.error("Download Expense Excel error:", error);
    res.status(500).json({ message: "Server Error" });
  }
};
