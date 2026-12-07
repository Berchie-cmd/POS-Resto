export function formatOrderNumber(number) {
    const value = String(number ?? "");
    return /^\d+$/.test(value) ? `#${value}` : value;
}