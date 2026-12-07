// Small helpers shared with the Train module (same names as in Brain OS).
import { db } from "./store.js";
export const $ = s => document.querySelector(s);
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("on"), 2600); }
export const getDb = async () => db;
export const hasMcp = () => false;
// No Claude here: anything asking for a Claude capability gets null and degrades gracefully.
window.claude = { use: async () => null };
