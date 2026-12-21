const { Types } = require("mongoose");
const Income = require("../models/Income");
const Expense = require("../models/Expense");
const Budget = require("../models/Budget");
const Goal = require("../models/Goal");
const RecurringTransaction = require("../models/RecurringTransaction");

async function getUserFinancialContext(userId) {
  const userObjectId = new Types.ObjectId(String(userId));

  const totalIncomeAgg = await Income.aggregate([
    { $match: { userId: userObjectId } },
    { $group: { _id: null, total: { $sum: "$amount" } } },
  ]);
  const totalExpenseAgg = await Expense.aggregate([
    { $match: { userId: userObjectId } },
    { $group: { _id: null, total: { $sum: "$amount" } } },
  ]);

  const totalIncome = totalIncomeAgg[0]?.total || 0;
  const totalExpense = totalExpenseAgg[0]?.total || 0;
  const balance = totalIncome - totalExpense;

  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const recentExpenses = await Expense.find({
    userId,
    date: { $gte: thirtyDaysAgo },
  }).sort({ date: -1 });

  const categorySpending = {};
  recentExpenses.forEach((exp) => {
    const cat = exp.category || "Uncategorized";
    categorySpending[cat] = (categorySpending[cat] || 0) + Number(exp.amount || 0);
  });

  const now = new Date();
  const currentMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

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
  const budgets = Array.from(budgetByCategory.values());

  const monthlyExpenses = await Expense.find({
    userId,
    date: { $gte: startOfMonth },
  });

  const budgetAnalysis = budgets.map((b) => {
    const bCat = (b.category || "").trim().toLowerCase();
    const spent = monthlyExpenses
      .filter((e) => (e.category || "").trim().toLowerCase() === bCat)
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);
    return {
      category: b.category,
      monthlyLimit: b.monthlyLimit,
      spent,
      remaining: b.monthlyLimit - spent,
      percentUsed: Math.round((spent / (b.monthlyLimit || 1)) * 100),
      isExceeded: spent > b.monthlyLimit,
    };
  });

  const goals = await Goal.find({ userId });
  const goalsAnalysis = goals.map((g) => ({
    title: g.title,
    target: g.targetAmount,
    current: g.currentAmount,
    progress: Math.round((g.currentAmount / (g.targetAmount || 1)) * 100),
    isCompleted: g.isCompleted || g.currentAmount >= g.targetAmount,
  }));

  const recurring = await RecurringTransaction.find({ userId, isActive: true });
  const recurringMonthlyTotal = recurring
    .filter((r) => r.type === "expense")
    .reduce((sum, r) => {
      const amt = Number(r.amount || 0);
      switch (r.frequency) {
        case "daily":
          return sum + amt * 30;
        case "weekly":
          return sum + amt * 4.33;
        case "yearly":
          return sum + amt / 12;
        default:
          return sum + amt;
      }
    }, 0);

  const savingsRate = totalIncome > 0 ? Math.round(((totalIncome - totalExpense) / totalIncome) * 100) : 0;
  const topCategory = Object.entries(categorySpending).sort((a, b) => b[1] - a[1])[0] || ["None", 0];

  return {
    overview: {
      totalBalance: balance,
      totalIncome,
      totalExpense,
      savingsRatePercent: savingsRate,
      topSpendingCategory: topCategory[0],
      topSpendingAmount: topCategory[1],
      recurringMonthlyTotal: Math.round(recurringMonthlyTotal),
    },
    categorySpending,
    budgets: budgetAnalysis,
    goals: goalsAnalysis,
    recentExpenseCount: recentExpenses.length,
  };
}

const SUPPORTED_CURRENCIES = {
  INR: { code: "INR", symbol: "₹", name: "Indian Rupee", defaultRate: 1.0 },
  USD: { code: "USD", symbol: "$", name: "US Dollar", defaultRate: 0.0116 },
  EUR: { code: "EUR", symbol: "€", name: "Euro", defaultRate: 0.0108 },
  GBP: { code: "GBP", symbol: "£", name: "British Pound", defaultRate: 0.0092 },
  AED: { code: "AED", symbol: "د.إ", name: "UAE Dirham", defaultRate: 0.0426 },
  CAD: { code: "CAD", symbol: "C$", name: "Canadian Dollar", defaultRate: 0.016 },
  AUD: { code: "AUD", symbol: "A$", name: "Australian Dollar", defaultRate: 0.0178 },
  JPY: { code: "JPY", symbol: "¥", name: "Japanese Yen", defaultRate: 1.78 },
};

function resolveCurrencyConfig(currencyInput) {
  const rawCode =
    typeof currencyInput === "string" ? currencyInput : currencyInput?.code;
  const normalizedCode =
    typeof rawCode === "string" && rawCode.trim()
      ? rawCode.trim().toUpperCase().slice(0, 10)
      : "INR";

  const known = SUPPORTED_CURRENCIES[normalizedCode];
  const rawSymbol =
    typeof currencyInput === "object" && currencyInput !== null
      ? currencyInput.symbol
      : undefined;
  const rawName =
    typeof currencyInput === "object" && currencyInput !== null
      ? currencyInput.name
      : undefined;
  const rawRate =
    typeof currencyInput === "object" && currencyInput !== null
      ? Number(currencyInput.rate)
      : NaN;

  const symbol =
    typeof rawSymbol === "string" && rawSymbol.trim()
      ? rawSymbol.trim().slice(0, 10)
      : known?.symbol || normalizedCode;

  const name =
    typeof rawName === "string" && rawName.trim()
      ? rawName.trim().slice(0, 60)
      : known?.name || normalizedCode;

  const rate =
    normalizedCode === "INR"
      ? 1.0
      : Number.isFinite(rawRate) && rawRate > 0
      ? rawRate
      : known?.defaultRate || 1.0;

  return {
    code: normalizedCode,
    symbol,
    name,
    rate,
  };
}

function convertFromINR(inrAmount, currencyConfig) {
  const converted = Number(inrAmount || 0) * currencyConfig.rate;
  const useDecimals = currencyConfig.code !== "INR" && currencyConfig.code !== "JPY";
  return useDecimals
    ? Math.round(converted * 100) / 100
    : Math.round(converted);
}

function formatCurrencyAmount(inrAmount, currencyConfig) {
  const converted = Number(inrAmount || 0) * currencyConfig.rate;
  const isNegative = converted < 0;
  const absVal = Math.abs(converted);
  const useDecimals = currencyConfig.code !== "INR" && currencyConfig.code !== "JPY";
  const formatted = useDecimals
    ? absVal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : Math.round(absVal).toLocaleString(currencyConfig.code === "INR" ? "en-IN" : "en-US");
  return `${isNegative ? "-" : ""}${currencyConfig.symbol}${formatted}`;
}

function convertFinancialContext(financialContext, currencyConfig) {
  const { overview, categorySpending, budgets, goals, recentExpenseCount } = financialContext;

  const convertedCategorySpending = {};
  Object.entries(categorySpending || {}).forEach(([cat, amt]) => {
    convertedCategorySpending[cat] = convertFromINR(amt, currencyConfig);
  });

  return {
    currency: {
      code: currencyConfig.code,
      symbol: currencyConfig.symbol,
      name: currencyConfig.name,
      baseCurrency: "INR",
      exchangeRateFromINR: currencyConfig.rate,
    },
    overview: {
      totalBalance: convertFromINR(overview.totalBalance, currencyConfig),
      totalIncome: convertFromINR(overview.totalIncome, currencyConfig),
      totalExpense: convertFromINR(overview.totalExpense, currencyConfig),
      savingsRatePercent: overview.savingsRatePercent,
      topSpendingCategory: overview.topSpendingCategory,
      topSpendingAmount: convertFromINR(overview.topSpendingAmount, currencyConfig),
      recurringMonthlyTotal: convertFromINR(overview.recurringMonthlyTotal, currencyConfig),
    },
    categorySpending: convertedCategorySpending,
    budgets: budgets.map((b) => ({
      ...b,
      monthlyLimit: convertFromINR(b.monthlyLimit, currencyConfig),
      spent: convertFromINR(b.spent, currencyConfig),
      remaining: convertFromINR(b.remaining, currencyConfig),
    })),
    goals: goals.map((g) => ({
      ...g,
      target: convertFromINR(g.target, currencyConfig),
      current: convertFromINR(g.current, currencyConfig),
    })),
    recentExpenseCount,
  };
}

const AI_MODEL = "openai/gpt-oss-20b";

async function callAIChat({ apiKey, messages, jsonMode = false }) {
  const url = "https://api.groq.com/openai/v1/chat/completions";

  const body = {
    model: AI_MODEL,
    messages,
    temperature: 0.4,
    max_tokens: 1500,
  };

  if (jsonMode) {
    body.response_format = { type: "json_object" };
  }

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey.trim()}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    const errorMsg = errorData?.error?.message || `AI service responded with status ${response.status}`;
    throw new Error(errorMsg);
  }

  const data = await response.json();
  return data?.choices?.[0]?.message?.content || "";
}

exports.generateAudit = async (req, res) => {
  try {
    const userId = req.user.id;
    const currencyConfig = resolveCurrencyConfig(req.body?.currency);
    const financialContext = await getUserFinancialContext(userId);
    const convertedContext = convertFinancialContext(financialContext, currencyConfig);
    const rawApiKey =
      process.env.GROQ_API_KEY ||
      process.env.AI_API_KEY ||
      process.env.OPENAI_API_KEY ||
      req.headers["x-api-key"] ||
      req.headers["x-groq-api-key"] ||
      req.body?.apiKey;
    const apiKey = typeof rawApiKey === "string" ? rawApiKey.trim() : "";

    const { overview, budgets, goals } = financialContext;

    let baseScore = 60;
    if (overview.savingsRatePercent >= 30) baseScore += 25;
    else if (overview.savingsRatePercent >= 15) baseScore += 15;
    else if (overview.savingsRatePercent < 0) baseScore -= 25;

    const overBudgetCount = budgets.filter((b) => b.isExceeded).length;
    if (overBudgetCount > 0) baseScore -= overBudgetCount * 8;
    else if (budgets.length > 0) baseScore += 10;

    if (goals.some((g) => g.isCompleted)) baseScore += 5;
    const finalCalculatedScore = Math.max(10, Math.min(99, baseScore));

    const formattedBalance = formatCurrencyAmount(overview.totalBalance, currencyConfig);
    const formattedTopSpend = formatCurrencyAmount(overview.topSpendingAmount, currencyConfig);

    if (!apiKey) {
      return res.json({
        isLiveAI: false,
        currency: currencyConfig,
        healthScore: finalCalculatedScore,
        rating:
          finalCalculatedScore >= 80
            ? "Excellent"
            : finalCalculatedScore >= 65
            ? "Good"
            : finalCalculatedScore >= 45
            ? "Fair"
            : "Needs Attention",
        summary: `You are currently saving ${overview.savingsRatePercent}% of your income with a net balance of ${formattedBalance} (${currencyConfig.code}).`,
        strengths: [
          overview.totalBalance >= 0
            ? `Positive cash balance of ${formattedBalance}`
            : "Active tracking enabled to optimize cash flow",
          goals.length > 0 ? `${goals.length} active savings goals set` : "Ready to set your first savings goal",
          overview.savingsRatePercent > 0 ? `Savings rate is currently ${overview.savingsRatePercent}%` : "Income and expenses actively monitored",
        ],
        alerts: [
          overview.topSpendingCategory !== "None"
            ? `Top spending area is ${overview.topSpendingCategory} (${formattedTopSpend})`
            : "Log more expenses to identify leak patterns",
          overBudgetCount > 0 ? `${overBudgetCount} budget(s) have exceeded monthly thresholds` : "All budgets currently in healthy standing",
        ],
        actionPlan: [
          `Review your top expense category: ${overview.topSpendingCategory}`,
          "Keep monthly expenses aligned with active category budgets",
          "Automate recurring bill checks to prevent surprise subscription creep.",
        ],
        suggestedQuestions: [
          "How can I boost my monthly savings rate?",
          "Analyze my top spending categories",
          "What is a realistic 50/30/20 budget for my income?",
          "How do I reach my savings goals faster?",
        ],
        context: financialContext,
      });
    }

    const systemPrompt = `You are ExpenseMate AI Copilot, an elite personal financial strategist and advisor.
You are evaluating a user's real-time financial portfolio.
The user's active display currency is ${currencyConfig.name} (${currencyConfig.code}, symbol: ${currencyConfig.symbol}).
All monetary numbers in the provided portfolio are ALREADY converted to ${currencyConfig.code}.
Always write every monetary figure, target, and benchmark using ${currencyConfig.symbol} (${currencyConfig.code}) and NEVER default to USD or $ unless ${currencyConfig.code} is USD.
Return ONLY a valid JSON object without markdown formatting, following this exact schema:
{
  "healthScore": number (0-100 based on savings rate, budget discipline, net cash flow),
  "rating": "Excellent" | "Good" | "Fair" | "Needs Attention",
  "summary": "2-sentence executive summary of their financial posture with exact numbers in ${currencyConfig.code} (${currencyConfig.symbol})",
  "strengths": ["point 1 with specifics in ${currencyConfig.code}", "point 2 with specifics", "point 3"],
  "alerts": ["leak or risk 1 in ${currencyConfig.code}", "leak or risk 2"],
  "actionPlan": ["concrete step 1 with specific ${currencyConfig.symbol} (${currencyConfig.code}) targets", "concrete step 2", "concrete step 3"],
  "suggestedQuestions": ["tailored question 1", "tailored question 2", "tailored question 3"]
}`;

    const userPrompt = `Here is the user's current live financial portfolio in ExpenseMate (all monetary values are in ${currencyConfig.name} - ${currencyConfig.code} [${currencyConfig.symbol}]):
${JSON.stringify(convertedContext, null, 2)}

Provide an accurate, honest, motivating, and specific financial audit tailored strictly to these numbers in ${currencyConfig.code} (${currencyConfig.symbol}).`;

    const aiResponse = await callAIChat({
      apiKey,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      jsonMode: true,
    });

    let auditData;
    try {
      auditData = JSON.parse(aiResponse);
    } catch {
      try {
        const cleanJson = aiResponse.replace(/```json/g, "").replace(/```/g, "").trim();
        auditData = JSON.parse(cleanJson);
      } catch {
        throw new Error("AI service returned invalid JSON format");
      }
    }

    const parsedScore = Number(auditData?.healthScore);
    const normalizedScore = Number.isFinite(parsedScore)
      ? Math.max(0, Math.min(100, Math.round(parsedScore)))
      : finalCalculatedScore;
    const validRatings = ["Excellent", "Good", "Fair", "Needs Attention"];
    const normalizedRating = validRatings.includes(auditData?.rating)
      ? auditData.rating
      : normalizedScore >= 80
      ? "Excellent"
      : normalizedScore >= 65
      ? "Good"
      : normalizedScore >= 45
      ? "Fair"
      : "Needs Attention";

    return res.json({
      ...(auditData && typeof auditData === "object" ? auditData : {}),
      healthScore: normalizedScore,
      rating: normalizedRating,
      summary:
        typeof auditData?.summary === "string" && auditData.summary.trim()
          ? auditData.summary
          : `You are currently saving ${overview.savingsRatePercent}% of your income with a net balance of ${formattedBalance} (${currencyConfig.code}).`,
      strengths: Array.isArray(auditData?.strengths) ? auditData.strengths : [],
      alerts: Array.isArray(auditData?.alerts) ? auditData.alerts : [],
      actionPlan: Array.isArray(auditData?.actionPlan) ? auditData.actionPlan : [],
      suggestedQuestions: Array.isArray(auditData?.suggestedQuestions)
        ? auditData.suggestedQuestions
        : [],
      isLiveAI: true,
      currency: currencyConfig,
      context: financialContext,
    });
  } catch (error) {
    console.error("AI Copilot Audit Error:", error);
    return res.status(500).json({
      message: "Failed to generate AI Copilot audit",
      error: error.message,
    });
  }
};

exports.chatWithCopilot = async (req, res) => {
  try {
    const userId = req.user.id;
    const { messages = [], userQuery, currency } = req.body || {};
    const currencyConfig = resolveCurrencyConfig(currency);
    const safeMessages = Array.isArray(messages) ? messages : [];
    const safeQuery = typeof userQuery === "string" ? userQuery : "";
    const rawApiKey =
      process.env.GROQ_API_KEY ||
      process.env.AI_API_KEY ||
      process.env.OPENAI_API_KEY ||
      req.headers["x-api-key"] ||
      req.headers["x-groq-api-key"] ||
      req.body?.apiKey;
    const apiKey = typeof rawApiKey === "string" ? rawApiKey.trim() : "";

    const financialContext = await getUserFinancialContext(userId);
    const convertedContext = convertFinancialContext(financialContext, currencyConfig);

    if (!apiKey) {
      const lastMsg = safeMessages.length > 0 ? safeMessages[safeMessages.length - 1] : null;
      const query = safeQuery || (lastMsg && typeof lastMsg.content === "string" ? lastMsg.content : "");
      const formattedBalance = formatCurrencyAmount(financialContext.overview.totalBalance, currencyConfig);
      const formattedTopSpend = formatCurrencyAmount(financialContext.overview.topSpendingAmount, currencyConfig);
      return res.json({
        isLiveAI: false,
        currency: currencyConfig,
        reply: `### 💡 AI Service Key Needed\n\nPlease configure your AI API key in the backend environment to activate live Copilot conversations.\n\n---\n\n### 📊 Quick Snapshot of Your Finances (${currencyConfig.code}):\n- **Total Balance**: ${formattedBalance}\n- **Monthly Savings Rate**: ${financialContext.overview.savingsRatePercent}%\n- **Top Expense Category**: **${financialContext.overview.topSpendingCategory}** (${formattedTopSpend})\n- **Active Budgets**: ${financialContext.budgets.length} (${financialContext.budgets.filter((b) => b.isExceeded).length} exceeded)\n\n*Once configured, I will provide instant answers to: "${query || "optimizing your finances"}"!*`,
      });
    }

    const systemPrompt = `You are ExpenseMate AI Copilot — a world-class, sharp, friendly, and practical personal wealth and finance copilot.
You have immediate access to the user's real financial records in ExpenseMate.

ACTIVE USER CURRENCY:
${currencyConfig.name} (${currencyConfig.code}, symbol: ${currencyConfig.symbol})

FINANCIAL CONTEXT (all monetary amounts are already converted to ${currencyConfig.code}):
${JSON.stringify(convertedContext, null, 2)}

GUIDELINES:
1. Always base your advice on the user's real numbers (balance, category spending, active budgets, and savings goals) in ${currencyConfig.code}.
2. Always display every monetary figure, target, budget, and example in ${currencyConfig.code} using ${currencyConfig.symbol} (NEVER default to USD or $ unless the active currency is USD, even if earlier messages in the conversation used a different currency).
3. When answering, be clear, structured, and concise. Use markdown (bolding, bullet points, headers, small tables if useful).
4. If they ask about saving money, pinpoint specific categories where they spend the most and calculate realistic target reductions in ${currencyConfig.code}.
5. If they ask about budgets, assess their actual monthly limits and recent spending.
6. If they ask general financial questions (e.g. 50/30/20 rule, emergency funds, debt vs investing), tailor the answer specifically to their current income and balance in ${currencyConfig.code}.
7. Maintain an encouraging, financially savvy, proactive tone.`;

    const conversation = [{ role: "system", content: systemPrompt }];

    const recentMsgs = safeMessages.slice(-10);
    recentMsgs.forEach((msg) => {
      if (
        msg &&
        (msg.role === "user" || msg.role === "assistant") &&
        typeof msg.content === "string"
      ) {
        conversation.push({
          role: msg.role,
          content: msg.content,
        });
      }
    });

    if (
      safeQuery &&
      (!safeMessages.length || safeMessages[safeMessages.length - 1]?.content !== safeQuery)
    ) {
      conversation.push({ role: "user", content: safeQuery });
    }

    const reply = await callAIChat({
      apiKey,
      messages: conversation,
      jsonMode: false,
    });

    return res.json({
      isLiveAI: true,
      currency: currencyConfig,
      reply,
    });
  } catch (error) {
    console.error("AI Copilot Chat Error:", error);
    return res.status(500).json({
      message: "AI Copilot encountered an error communicating with AI service",
      error: error.message,
    });
  }
};
