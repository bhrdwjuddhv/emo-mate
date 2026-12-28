const CRISIS_PATTERNS = [
  /\bkill\s+myself\b/i,
  /\bend\s+my\s+life\b/i,
  /\bwant\s+to\s+die\b/i,
  /\bdon'?t\s+want\s+to\s+live\b/i,
  /\bno\s+reason\s+to\s+live\b/i,
  /\bsuicid(e|al)\b/i,
  /\bself[\s-]?harm\b/i,
  /\bhurt\s+myself\b/i,
  /\bcut\s+myself\b/i,
  /\boverdose\b/i,
  /\bending\s+it\s+all\b/i,
  /\bmarna\s+(chahta|chahti|hai)\b/i,
  /\bzindagi\s+khatam\b/i,
  /\bjeena\s+nahi\b/i,
  /\bkhatam\s+karna\s+chahta\b/i,
  /\bkhatam\s+karna\s+chahti\b/i,
];

export const containsCrisisLanguage = (text) => {
  if (typeof text !== "string" || !text.trim()) return false;
  return CRISIS_PATTERNS.some((pattern) => pattern.test(text));
};
