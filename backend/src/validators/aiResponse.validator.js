import { GAME_RULES } from '../config/gameRules.js';

export const EFFECT_FIELDS = GAME_RULES.coreStats;

export function effectBudgetFor(eventType) {
  return eventType === 'ADVANCED' ? GAME_RULES.aiEffects.advancedBudget : GAME_RULES.aiEffects.generalBudget;
}

export function validateEventResolution(result, { eventType, money, maxEffect = 10 } = {}) {
  const errors = [];
  if (!result || typeof result !== 'object' || Array.isArray(result)) return ['response must be an object'];
  if (typeof result.outcome !== 'string' || !result.outcome.trim()) errors.push('outcome must be a non-empty string');
  if (typeof result.successful !== 'boolean') errors.push('successful must be a boolean');
  if (!result.effects || typeof result.effects !== 'object' || Array.isArray(result.effects)) return [...errors, 'effects must be an object'];
  for (const key of EFFECT_FIELDS) {
    if (!Number.isInteger(result.effects[key])) errors.push(`${key} must be an integer`);
    else if (Math.abs(result.effects[key]) > maxEffect) errors.push(`${key} exceeds per-stat limit`);
  }
  for (const key of Object.keys(result.effects)) if (!EFFECT_FIELDS.includes(key)) errors.push(`unexpected effect: ${key}`);
  const total = EFFECT_FIELDS.reduce((sum, key) => sum + Math.abs(Number(result.effects[key]) || 0), 0);
  if (total > effectBudgetFor(eventType)) errors.push(`total effect ${total} exceeds budget ${effectBudgetFor(eventType)}`);
  if (Number.isFinite(money) && Number(result.effects.money) < -money) errors.push('money effect exceeds available resources');
  return errors;
}

export function sanitizeFallbackEffects(choice, { money = 0, eventType } = {}) {
  const source = choice?.effects || {};
  const budget = effectBudgetFor(eventType);
  const effects = Object.fromEntries(EFFECT_FIELDS.map((key) => [key, Math.max(-10, Math.min(10, Math.trunc(Number(source[key]) || 0)))]));
  effects.money = Math.max(-Math.max(0, money), effects.money);
  let remaining = budget;
  for (const key of EFFECT_FIELDS) {
    const magnitude = Math.abs(effects[key]);
    if (magnitude > remaining) effects[key] = remaining === 0 ? 0 : Math.sign(effects[key]) * remaining;
    remaining -= Math.abs(effects[key]);
  }
  return effects;
}
