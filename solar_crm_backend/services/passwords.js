const argon = require('@node-rs/argon2');
const bcrypt = require('bcrypt');
exports.hash = (password) =>
  argon.hash(password, { algorithm: argon.Algorithm.Argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
exports.verify = (password, hash) =>
  String(hash).startsWith('$argon2')
    ? argon.verify(hash, password)
    : bcrypt.compare(password, hash);
