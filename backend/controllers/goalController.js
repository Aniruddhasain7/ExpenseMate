const Goal = require("../models/Goal");
const {
  isValidObjectIdHex,
  parsePositiveNumber,
  parseNonNegativeNumber,
  parseValidDate,
} = require("../utils/validation");

exports.createGoal = async (req, res) => {
  const userId = req.user.id;
  const { title, targetAmount, currentAmount, deadline, category, icon } = req.body || {};
  const cleanTitle = typeof title === "string" ? title.trim() : "";
  const parsedTarget = parsePositiveNumber(targetAmount);
  const parsedCurrent =
    currentAmount !== undefined && currentAmount !== "" && currentAmount !== null
      ? parseNonNegativeNumber(currentAmount)
      : 0;
  const parsedDeadline = deadline ? parseValidDate(deadline) : null;

  if (!cleanTitle || parsedTarget === null) {
    return res.status(400).json({ message: "Valid title and target amount are required" });
  }
  if (parsedCurrent === null) {
    return res.status(400).json({ message: "Current amount must be a non-negative number" });
  }
  if (deadline && !parsedDeadline) {
    return res.status(400).json({ message: "Invalid deadline date" });
  }

  try {
    const goal = new Goal({
      userId,
      title: cleanTitle,
      targetAmount: parsedTarget,
      currentAmount: parsedCurrent,
      deadline: parsedDeadline,
      category: (typeof category === "string" && category.trim()) || "General",
      icon: icon || "🎯",
      isCompleted: parsedCurrent >= parsedTarget,
    });

    await goal.save();
    res.status(201).json({ message: "Savings goal created successfully", goal });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

exports.getGoals = async (req, res) => {
  const userId = req.user.id;

  try {
    const goals = await Goal.find({ userId }).sort({ isCompleted: 1, createdAt: -1 });

    const enrichedGoals = goals.map((g) => {
      const target = g.targetAmount || 0;
      const current = g.currentAmount || 0;
      const remaining = Math.max(0, target - current);
      const percentage = target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0;
      const isCompleted = current >= target;

      let daysRemaining = null;
      if (g.deadline) {
        const diffTime = new Date(g.deadline) - new Date();
        daysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      }

      return {
        _id: g._id,
        title: g.title,
        targetAmount: target,
        currentAmount: current,
        remaining,
        percentage,
        deadline: g.deadline,
        daysRemaining,
        category: g.category,
        icon: g.icon,
        isCompleted,
        createdAt: g.createdAt,
      };
    });

    const totalTarget = enrichedGoals.reduce((s, g) => s + g.targetAmount, 0);
    const totalSaved = enrichedGoals.reduce((s, g) => s + g.currentAmount, 0);
    const completedCount = enrichedGoals.filter((g) => g.isCompleted).length;

    res.status(200).json({
      goals: enrichedGoals,
      summary: {
        totalTarget,
        totalSaved,
        completedCount,
        activeCount: enrichedGoals.length - completedCount,
      },
    });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

exports.depositToGoal = async (req, res) => {
  const userId = req.user.id;
  const { id } = req.params;
  const { amount } = req.body || {};
  const parsedAmount = parsePositiveNumber(amount);

  if (!isValidObjectIdHex(id)) {
    return res.status(400).json({ message: "Invalid goal ID" });
  }
  if (parsedAmount === null) {
    return res.status(400).json({ message: "Valid deposit amount is required" });
  }

  try {
    const goal = await Goal.findOneAndUpdate(
      { _id: id, userId },
      [
        {
          $set: {
            currentAmount: { $add: ["$currentAmount", parsedAmount] },
          },
        },
        {
          $set: {
            isCompleted: { $gte: ["$currentAmount", "$targetAmount"] },
          },
        },
      ],
      { new: true }
    );
    if (!goal) {
      return res.status(404).json({ message: "Savings goal not found" });
    }

    res.status(200).json({ message: "Deposit added successfully", goal });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

exports.updateGoal = async (req, res) => {
  const userId = req.user.id;
  const { id } = req.params;
  const { title, targetAmount, currentAmount, deadline, category, icon } = req.body || {};

  if (!isValidObjectIdHex(id)) {
    return res.status(400).json({ message: "Invalid goal ID" });
  }

  try {
    const goal = await Goal.findOne({ _id: id, userId });
    if (!goal) {
      return res.status(404).json({ message: "Savings goal not found" });
    }

    if (typeof title === "string" && title.trim()) goal.title = title.trim();
    if (targetAmount !== undefined) {
      const parsedTarget = parsePositiveNumber(targetAmount);
      if (parsedTarget === null) {
        return res.status(400).json({ message: "Target amount must be a positive number" });
      }
      goal.targetAmount = parsedTarget;
    }
    if (currentAmount !== undefined) {
      const parsedCurrent = parseNonNegativeNumber(currentAmount);
      if (parsedCurrent === null) {
        return res.status(400).json({ message: "Current amount must be a non-negative number" });
      }
      goal.currentAmount = parsedCurrent;
    }
    if (deadline !== undefined) {
      if (!deadline) {
        goal.deadline = null;
      } else {
        const parsedDeadline = parseValidDate(deadline);
        if (!parsedDeadline) {
          return res.status(400).json({ message: "Invalid deadline date" });
        }
        goal.deadline = parsedDeadline;
      }
    }
    if (typeof category === "string" && category.trim()) goal.category = category.trim();
    if (icon) goal.icon = icon;
    goal.isCompleted = (goal.currentAmount || 0) >= (goal.targetAmount || 0);

    await goal.save();
    res.status(200).json({ message: "Goal updated successfully", goal });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

exports.deleteGoal = async (req, res) => {
  const userId = req.user.id;
  const { id } = req.params;

  if (!isValidObjectIdHex(id)) {
    return res.status(400).json({ message: "Invalid goal ID" });
  }

  try {
    const deleted = await Goal.findOneAndDelete({ _id: id, userId });
    if (!deleted) {
      return res.status(404).json({ message: "Savings goal not found" });
    }
    res.status(200).json({ message: "Goal deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};
