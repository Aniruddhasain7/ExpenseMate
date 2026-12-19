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
  if (typeof val === "string") {
    const isoDateMatch = val.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (isoDateMatch) {
      const year = Number(isoDateMatch[1]);
      const month = Number(isoDateMatch[2]);
      const day = Number(isoDateMatch[3]);
      const d = new Date(Date.UTC(year, month - 1, day));
      if (
        d.getUTCFullYear() !== year ||
        d.getUTCMonth() !== month - 1 ||
        d.getUTCDate() !== day
      ) {
        return null;
      }
      return d;
    }
  }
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
