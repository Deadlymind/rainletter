// A number input can silently drop commas before the input event. Keep
// the original text in the editor and interpret one decimal separator.
export function decimal(raw) {
  const value = raw.trim()
    .replace(/[٠-٩۰-۹०-९০-৯]/g, digit => {
      const code = digit.charCodeAt(0);
      if (code >= 0x09e6) return code - 0x09e6;
      if (code >= 0x0966) return code - 0x0966;
      return code % 16;
    })
    .replace('−','-').replace(/[,٫]/g,'.');
  if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value)) return NaN;
  const number = Number(value);
  return Number.isFinite(number) ? number : NaN;
}
