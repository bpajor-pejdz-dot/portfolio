const { createHash } = require("node:crypto");

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalize(value[key])]));
  }
  return value;
}

function fingerprintEditorialValue(value) {
  const serialized = JSON.stringify(canonicalize(value));
  if (serialized === undefined) throw new TypeError("Editorial values must be JSON-serializable.");
  return createHash("sha256").update(serialized).digest("hex");
}

function isEditorialApprovalCurrent(registry, collection, key, value) {
  if (registry?.schemaVersion !== 1) return false;
  const approvedFingerprint = registry[collection]?.[key];
  return typeof approvedFingerprint === "string"
    && /^[a-f0-9]{64}$/.test(approvedFingerprint)
    && approvedFingerprint === fingerprintEditorialValue(value);
}

module.exports = { fingerprintEditorialValue, isEditorialApprovalCurrent };
