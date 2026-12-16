export type CsvCell = string | number | boolean | null | undefined;

const escapeCell = (value: CsvCell) => {
  const s = value === null || value === undefined ? "" : String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// Leading BOM makes Excel open the file as UTF-8 (units like "°C").
export const toCsv = (rows: CsvCell[][]) =>
  "﻿" + rows.map((row) => row.map(escapeCell).join(",")).join("\r\n") + "\r\n";

export const downloadBlob = (blob: Blob, fileName: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
