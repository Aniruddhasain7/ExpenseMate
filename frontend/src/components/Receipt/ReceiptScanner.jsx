import React, { useState, useRef, useCallback, useEffect } from "react";
import { LuUpload, LuScanLine, LuX, LuCircleCheck, LuCircleAlert } from "react-icons/lu";
import { createWorker } from "tesseract.js";
import { useCurrency } from "../../context/CurrencyContext";

const formatLocalDate = (d) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const parseAmount = (text) => {
  const patterns = [
    /(?:grand\s*total|net\s*total|total\s*amount|total|amount|sum)[:\s₹$€£.]*(?:rs\.?|inr|usd|eur|gbp|aed|cad|aud|jpy)?[\s:]*([\d,]*\d(?:\.\d{1,2})?)/i,
    /₹\s*([\d,]*\d(?:\.\d{1,2})?)/,
    /rs\.?\s*([\d,]*\d(?:\.\d{1,2})?)/i,
    /inr\s*([\d,]*\d(?:\.\d{1,2})?)/i,
    /subtotal[:\s₹$€£.]*(?:rs\.?|inr)?[\s:]*([\d,]*\d(?:\.\d{1,2})?)/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      const parsed = parseFloat(match[1].replace(/,/g, ""));
      if (!Number.isNaN(parsed) && parsed > 0) return parsed;
    }
  }

  const numbers = [...text.matchAll(/[\d,]*\d(?:\.\d{1,2})?/g)]
    .map((m) => parseFloat(m[0].replace(/,/g, "")))
    .filter((n) => Number.isFinite(n) && n > 0 && n < 1000000);
  return numbers.length ? Math.max(...numbers) : null;
};

const MONTHS = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

const parseDate = (text) => {
  const numericMatch = text.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
  if (numericMatch) {
    const first = Number(numericMatch[1]);
    const second = Number(numericMatch[2]);
    let year = Number(numericMatch[3]);
    if (year < 100) year += 2000;

    const day = second > 12 && first <= 12 ? second : first;
    const month = second > 12 && first <= 12 ? first : second;

    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const d = new Date(year, month - 1, day);
      if (!Number.isNaN(d.getTime())) return formatLocalDate(d);
    }
  }

  const textMonthMatch = text.match(
    /(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\s+(\d{2,4})/i
  );
  if (textMonthMatch) {
    const day = Number(textMonthMatch[1]);
    const month = MONTHS[textMonthMatch[2].toLowerCase()];
    let year = Number(textMonthMatch[3]);
    if (year < 100) year += 2000;
    const d = new Date(year, month, day);
    if (!Number.isNaN(d.getTime())) return formatLocalDate(d);
  }

  return formatLocalDate(new Date());
};

const guessCategory = (text) => {
  const t = text.toLowerCase();
  if (/restaurant|cafe|hotel|food|pizza|burger|swiggy|zomato|eat/i.test(t)) return "Food";
  if (/amazon|flipkart|shop|mart|store|mall|purchase/i.test(t)) return "Shopping";
  if (/uber|ola|metro|bus|taxi|fuel|petrol|diesel/i.test(t)) return "Transport";
  if (/pharmacy|medical|hospital|clinic|health/i.test(t)) return "Health";
  if (/electricity|water|gas|bill|utility/i.test(t)) return "Utilities";
  if (/netflix|spotify|youtube|subscription|prime/i.test(t)) return "Entertainment";
  return "Other";
};

const ReceiptScanner = ({ onDataExtracted }) => {
  const { currency, convertAmount } = useCurrency();
  const [preview, setPreview] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [extracted, setExtracted] = useState(null);
  const [scanError, setScanError] = useState("");
  const fileRef = useRef(null);
  const scanIdRef = useRef(0);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const processFile = useCallback(async (file) => {
    if (!file) return;
    if (!file.type || !file.type.startsWith("image/")) {
      setScanError("Please upload a valid image file (JPG, PNG, or WEBP).");
      return;
    }

    const currentScanId = ++scanIdRef.current;
    const url = URL.createObjectURL(file);
    setPreview(url);
    setScanning(true);
    setProgress(0);
    setExtracted(null);
    setScanError("");

    let worker;
    try {
      worker = await createWorker("eng", 1, {
        logger: (m) => {
          if (m.status === "recognizing text" && currentScanId === scanIdRef.current) {
            setProgress(Math.round(m.progress * 100));
          }
        },
      });

      const { data } = await worker.recognize(file);
      if (currentScanId !== scanIdRef.current) return;

      const text = data.text || "";
      const rawAmount = parseAmount(text);
      const isInrReceipt = /₹|\brs\.?\b|\binr\b/i.test(text);
      const displayAmount =
        rawAmount !== null && isInrReceipt && currency.code !== "INR"
          ? Math.round(convertAmount(rawAmount) * 100) / 100
          : rawAmount;
      setExtracted({
        amount: displayAmount,
        date: parseDate(text),
        category: guessCategory(text),
        description: text.split("\n")[0]?.trim().slice(0, 60) || "",
      });
    } catch (err) {
      if (currentScanId !== scanIdRef.current) return;
      console.error("OCR Error:", err);
      setScanError("Could not read text from this image. You can enter the details manually below.");
      setExtracted({
        amount: null,
        date: formatLocalDate(new Date()),
        category: "Other",
        description: "",
      });
    } finally {
      if (worker) {
        await worker.terminate().catch(() => {});
      }
      if (currentScanId === scanIdRef.current) {
        setScanning(false);
        setProgress(100);
      }
    }
  }, [currency.code, convertAmount]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  const handleUseData = () => {
    if (extracted) onDataExtracted(extracted);
  };

  const handleReset = () => {
    scanIdRef.current += 1;
    setPreview(null);
    setExtracted(null);
    setScanning(false);
    setScanError("");
    setProgress(0);
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <div className="space-y-4">
      {scanError && (
        <div className="flex items-center gap-2 text-xs font-medium text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-[#281c09] border border-amber-200 dark:border-[#422d0e] rounded-xl px-3.5 py-2.5">
          <LuCircleAlert size={16} className="shrink-0" />
          <span>{scanError}</span>
        </div>
      )}

      {!preview && (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          onClick={() => fileRef.current?.click()}
          className="flex flex-col items-center justify-center gap-3 border-2 border-dashed border-green-300 dark:border-[#1b3d26] rounded-2xl p-5 sm:p-8 bg-green-50/50 dark:bg-[#0c1f13]/20 cursor-pointer hover:bg-green-100/50 dark:hover:bg-[#0c1f13]/40 transition-colors"
        >
          <div className="w-14 h-14 rounded-2xl bg-green-100 dark:bg-[#0c1f13] flex items-center justify-center text-green-600 dark:text-green-400">
            <LuUpload className="text-2xl" />
          </div>
          <div className="text-center">
            <p className="text-sm font-semibold text-slate-800 dark:text-white">
              Drag &amp; drop your receipt image
            </p>
            <p className="text-xs text-slate-400 dark:text-gray-400 mt-1">
              or click to browse (JPG, PNG, WEBP)
            </p>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={handleFileChange}
          />
        </div>
      )}

      {preview && (
        <div className="relative">
          <img
            src={preview}
            alt="Receipt preview"
            className="w-full max-h-60 object-contain rounded-xl border border-slate-200 dark:border-[#262626] bg-slate-50 dark:bg-[#0c0c0c]"
          />
          <button
            type="button"
            onClick={handleReset}
            className="absolute top-2 right-2 bg-white dark:bg-[#181818] rounded-full p-1.5 shadow-md text-slate-500 hover:text-rose-500 dark:text-gray-400 dark:hover:text-rose-400 cursor-pointer border border-slate-200 dark:border-[#282828]"
            aria-label="Remove image"
          >
            <LuX size={15} />
          </button>
        </div>
      )}

      {scanning && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm text-green-600 dark:text-green-400 font-medium">
            <LuScanLine className="animate-pulse" />
            Scanning receipt… {progress}%
          </div>
          <div className="w-full bg-slate-100 dark:bg-[#1c1c1c] rounded-full h-2 overflow-hidden">
            <div
              className="bg-green-500 h-2 rounded-full transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {extracted && !scanning && (
        <div className="border border-green-200 dark:border-[#1b3d26] bg-green-50/70 dark:bg-[#0c1f13]/30 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2 text-green-700 dark:text-green-400 font-bold text-sm">
            <LuCircleCheck size={18} />
            Data Extracted — Please verify
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-600 dark:text-gray-400 font-medium">
                Amount ({currency.symbol})
              </label>
              <input
                type="number"
                value={extracted.amount || ""}
                onChange={({ target }) =>
                  setExtracted({ ...extracted, amount: target.value })
                }
                className="w-full mt-1 text-sm px-3 py-2 bg-white dark:bg-[#141414] text-slate-900 dark:text-white border border-slate-200 dark:border-[#282828] rounded-xl outline-none focus:ring-2 focus:ring-green-400"
                placeholder="0"
              />
            </div>
            <div>
              <label className="text-xs text-slate-600 dark:text-gray-400 font-medium">
                Date
              </label>
              <input
                type="date"
                value={extracted.date || ""}
                onChange={({ target }) =>
                  setExtracted({ ...extracted, date: target.value })
                }
                className="w-full mt-1 text-sm px-3 py-2 bg-white dark:bg-[#141414] text-slate-900 dark:text-white border border-slate-200 dark:border-[#282828] rounded-xl outline-none focus:ring-2 focus:ring-green-400"
              />
            </div>
            <div>
              <label className="text-xs text-slate-600 dark:text-gray-400 font-medium">
                Category
              </label>
              <input
                type="text"
                value={extracted.category || ""}
                onChange={({ target }) =>
                  setExtracted({ ...extracted, category: target.value })
                }
                className="w-full mt-1 text-sm px-3 py-2 bg-white dark:bg-[#141414] text-slate-900 dark:text-white border border-slate-200 dark:border-[#282828] rounded-xl outline-none focus:ring-2 focus:ring-green-400"
                placeholder="e.g. Food"
              />
            </div>
            <div>
              <label className="text-xs text-slate-600 dark:text-gray-400 font-medium">
                Description
              </label>
              <input
                type="text"
                value={extracted.description || ""}
                onChange={({ target }) =>
                  setExtracted({ ...extracted, description: target.value })
                }
                className="w-full mt-1 text-sm px-3 py-2 bg-white dark:bg-[#141414] text-slate-900 dark:text-white border border-slate-200 dark:border-[#282828] rounded-xl outline-none focus:ring-2 focus:ring-green-400"
                placeholder="Receipt description"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex gap-2 sm:gap-3 justify-end pt-1">
            <button
              type="button"
              onClick={handleReset}
              className="text-xs sm:text-sm text-slate-600 dark:text-gray-400 hover:text-slate-800 dark:hover:text-white px-3.5 sm:px-4 py-2.5 sm:py-2 rounded-xl border border-slate-200 dark:border-[#282828] hover:bg-slate-50 dark:hover:bg-[#1c1c1c] cursor-pointer transition-colors"
            >
              Scan Another
            </button>
            <button
              type="button"
              onClick={handleUseData}
              className="text-xs sm:text-sm text-white bg-green-500 hover:bg-green-600 px-4 sm:px-5 py-2.5 sm:py-2 rounded-xl font-medium cursor-pointer transition-colors shadow-sm"
            >
              Use This Data
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ReceiptScanner;
