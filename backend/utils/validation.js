const { isValidObjectId } = require("mongoose");

const isValidObjectIdHex = (id) =>
  typeof id === "string" && /^[a-fA-F0-9]{24}$/.test(id) && isValidObjectId(id);

const escapeRegex = (str) =>
  String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const sanitizeSpreadsheetCell = (val) => {
  if (typeof val !== "string") return val;
  return /^[=+\-@\t\r]/.test(val) ? `'${val}` : val;
};

const parsePositiveNumber = (val) => {
  if (val === "" || val === null || val === undefined) return null;
  const num = Number(val);
  return Number.isFinite(num) && num > 0 ? num : null;
};

const parseNonNegativeNumber = (val) => {
  if (val === "" || val === null || val === undefined) return null;
  const num = Number(val);
  return Number.isFinite(num) && num >= 0 ? num : null;
};

const parseValidDate = (val) => {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
};

const parseEndDate = (val) => {
  if (!val) return null;
  if (typeof val === "string" && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
    const d = new Date(`${val.trim()}T23:59:59.999Z`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return parseValidDate(val);
};

module.exports = {
  isValidObjectIdHex,
  escapeRegex,
  sanitizeSpreadsheetCell,
  parsePositiveNumber,
  parseNonNegativeNumber,
  parseValidDate,
  parseEndDate,
};
