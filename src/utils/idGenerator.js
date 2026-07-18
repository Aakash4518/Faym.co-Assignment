const crypto = require('crypto');

// just wrapping crypto.randomUUID so services don't import node's crypto
// module directly - makes it a one-line swap if we ever want prefixed
// ids like "ledger_ab12cd" instead of raw uuids.
function generateId(prefix = '') {
  const uuid = crypto.randomUUID();
  return prefix ? `${prefix}_${uuid}` : uuid;
}

module.exports = { generateId };
