"use client";

import { TextInput, type TextInputProps } from "react-admin";
import { formatMoneyInput, parseMoneyInput, type StoredMoneyUnit } from "./money-input";

/** One currency at the editing boundary, independent of the API's stored unit. */
export function MoneyInput({ storedUnit = "rial", label, helperText, validate, ...props }: Omit<TextInputProps, "format" | "parse"> & { storedUnit?: StoredMoneyUnit }) {
  const moneyValidator = (value: unknown) => value == null || value === "" || (typeof value === "number" && Number.isSafeInteger(value) && value >= 0)
    ? undefined : "مبلغ معتبر و غیرمنفی وارد کنید.";
  return <TextInput {...props} label={label} fullWidth
    validate={[moneyValidator, ...(Array.isArray(validate) ? validate : validate ? [validate] : [])]}
    format={(value) => formatMoneyInput(value, storedUnit)}
    parse={(value) => parseMoneyInput(value, storedUnit)}
    helperText={helperText ?? "مبلغ را به تومان وارد کنید؛ ارقام فارسی و انگلیسی پذیرفته می‌شوند."}
    slotProps={{ htmlInput: { inputMode: "decimal", dir: "ltr" } }} />;
}
