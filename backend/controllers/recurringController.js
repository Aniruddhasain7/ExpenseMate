const RecurringTransaction = require("../models/RecurringTransaction");
const Expense = require("../models/Expense");
const Income = require("../models/Income");
const {
  isValidObjectIdHex,
  parsePositiveNumber,
  parseValidDate,
} = require("../utils/validation");

const VALID_TYPES = ["income", "expense"];
const VALID_FREQUENCIES = ["daily", "weekly", "monthly", "yearly"];
const MAX_OCCURRENCES_PER_RUN = 366;

const computeNextDue = (date, frequency, anchorDay) => {
  const d = new Date(date);
  switch (frequency) {
    case "daily":
      d.setUTCDate(d.getUTCDate() + 1);
      break;
    case "weekly":
      d.setUTCDate(d.getUTCDate() + 7);
      break;
    case "monthly": {
      const targetDay = anchorDay || d.getUTCDate();
      const nextMonth = d.getUTCMonth() + 1;
      const year = d.getUTCFullYear() + Math.floor(nextMonth / 12);
      const month = nextMonth % 12;
      const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
      d.setUTCFullYear(year, month, Math.min(targetDay, lastDay));
      break;
    }
    case "yearly": {
      const year = d.getUTCFullYear() + 1;
      const month = d.getUTCMonth();
      const targetDay = anchorDay || d.getUTCDate();
      const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
      d.setUTCFullYear(year, month, Math.min(targetDay, lastDay));
      break;
    }
    default:
      d.setUTCMonth(d.getUTCMonth() + 1);
  }
  return d;
};

exports.createRecurring = async (req, res) => {
  try {
    const { type, title, amount, icon, category, source, frequency, startDate } = req.body || {};
    const cleanTitle = typeof title === "string" ? title.trim() : "";
    const parsedAmount = parsePositiveNumber(amount);
    const start = parseValidDate(startDate);
    const freq = frequency || "monthly";

    if (
      !VALID_TYPES.includes(type) ||
      !cleanTitle ||
      parsedAmount === null ||
      !start ||
      !VALID_FREQUENCIES.includes(freq)
    ) {
      return res.status(400).json({
        message: "Valid type, title, positive amount, frequency, and startDate are required",
      });
    }

    const recurring = await RecurringTransaction.create({
      userId: req.user._id,
      type,
      title: cleanTitle,
      amount: parsedAmount,
      icon,
      category: (typeof category === "string" && category.trim()) || cleanTitle,
      source: (typeof source === "string" && source.trim()) || cleanTitle,
      frequency: freq,
      startDate: start,
      nextDueDate: start,
      isActive: true,
    });

    res.status(201).json(recurring);
  } catch (error) {
    console.error("CREATE RECURRING ERROR:", error);
    res.status(500).json({ message: "Server Error" });
  }
};

exports.getAllRecurring = async (req, res) => {
  try {
    const recurring = await RecurringTransaction.find({ userId: req.user._id }).sort({ createdAt: -1 });
    res.status(200).json(recurring);
  } catch (error) {
    res.status(500).json({ message: "Server Error" });
  }
};

exports.updateRecurring = async (req, res) => {
  try {
    if (!isValidObjectIdHex(req.params.id)) {
      return res.status(400).json({ message: "Invalid recurring transaction ID" });
    }

    const body = req.body || {};
    const allowedFields = [
      "type",
      "title",
      "amount",
      "icon",
      "category",
      "source",
      "frequency",
      "startDate",
      "nextDueDate",
      "isActive",
    ];
    const updates = {};
    for (const field of allowedFields) {
      if (body[field] !== undefined) {
        updates[field] = body[field];
      }
    }

    if (updates.title !== undefined) {
      const cleanTitle = typeof updates.title === "string" ? updates.title.trim() : "";
      if (!cleanTitle) {
        return res.status(400).json({ message: "Title cannot be empty" });
      }
      updates.title = cleanTitle;
    }

    if (updates.category !== undefined) {
      updates.category = typeof updates.category === "string" ? updates.category.trim() : "";
    }

    if (updates.source !== undefined) {
      updates.source = typeof updates.source === "string" ? updates.source.trim() : "";
    }

    if (updates.type !== undefined && !VALID_TYPES.includes(updates.type)) {
      return res.status(400).json({ message: "Invalid transaction type" });
    }

    if (updates.frequency !== undefined && !VALID_FREQUENCIES.includes(updates.frequency)) {
      return res.status(400).json({ message: "Invalid frequency" });
    }

    if (updates.amount !== undefined) {
      const parsedAmount = parsePositiveNumber(updates.amount);
      if (parsedAmount === null) {
        return res.status(400).json({ message: "Amount must be a positive number" });
      }
      updates.amount = parsedAmount;
    }

    if (updates.startDate !== undefined) {
      const parsed = parseValidDate(updates.startDate);
      if (!parsed) return res.status(400).json({ message: "Invalid startDate" });
      updates.startDate = parsed;
    }

    if (updates.nextDueDate !== undefined) {
      const parsed = parseValidDate(updates.nextDueDate);
      if (!parsed) return res.status(400).json({ message: "Invalid nextDueDate" });
      updates.nextDueDate = parsed;
    }

    const updated = await RecurringTransaction.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      updates,
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ message: "Not found" });
    res.status(200).json(updated);
  } catch (error) {
    res.status(500).json({ message: "Server Error" });
  }
};

exports.deleteRecurring = async (req, res) => {
  try {
    if (!isValidObjectIdHex(req.params.id)) {
      return res.status(400).json({ message: "Invalid recurring transaction ID" });
    }
    const deleted = await RecurringTransaction.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!deleted) {
      return res.status(404).json({ message: "Recurring transaction not found" });
    }
    res.status(200).json({ message: "Deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Server Error" });
  }
};

const processUserRecurring = async (userId) => {
  const now = new Date();
  const dueItems = await RecurringTransaction.find({
    userId,
    isActive: true,
    nextDueDate: { $lte: now },
  });

  const created = [];

  for (const item of dueItems) {
    const anchorDay = item.startDate ? new Date(item.startDate).getUTCDate() : undefined;
    let currentDue = new Date(item.nextDueDate);
    let iterations = 0;

    while (currentDue <= now && iterations < MAX_OCCURRENCES_PER_RUN) {
      iterations += 1;
      const nextDue = computeNextDue(currentDue, item.frequency, anchorDay);

      const previousLastProcessed = item.lastProcessed;
      const claimed = await RecurringTransaction.findOneAndUpdate(
        { _id: item._id, isActive: true, nextDueDate: currentDue },
        { $set: { lastProcessed: currentDue, nextDueDate: nextDue } },
        { new: true }
      );

      if (!claimed) {
        break;
      }

      try {
        if (item.type === "expense") {
          const entry = await Expense.create({
            userId: item.userId,
            icon: item.icon,
            category: item.category || item.title,
            amount: item.amount,
            date: new Date(currentDue),
          });
          created.push({ type: "expense", entry });
        } else {
          const entry = await Income.create({
            userId: item.userId,
            icon: item.icon,
            source: item.source || item.title,
            amount: item.amount,
            date: new Date(currentDue),
          });
          created.push({ type: "income", entry });
        }
      } catch (err) {
        await RecurringTransaction.updateOne(
          { _id: item._id },
          previousLastProcessed
            ? { $set: { nextDueDate: currentDue, lastProcessed: previousLastProcessed } }
            : { $set: { nextDueDate: currentDue }, $unset: { lastProcessed: "" } }
        );
        throw err;
      }

      item.lastProcessed = currentDue;
      currentDue = nextDue;
    }
  }

  return created;
};

exports.processUserRecurring = processUserRecurring;

exports.processDueRecurring = async (req, res) => {
  try {
    const created = await processUserRecurring(req.user._id);
    res.status(200).json({ processed: created.length, entries: created });
  } catch (error) {
    console.error("PROCESS RECURRING ERROR:", error);
    res.status(500).json({ message: "Server Error" });
  }
};
