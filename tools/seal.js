/* Budowanie shared/seal.js: npm i @noble/ciphers@2.5.0 @noble/hashes@2.5.1 esbuild && npx esbuild tools/seal.js --bundle --minify --format=iife --global-name=PakerSeal --target=safari15 */
import { chacha20poly1305 } from '@noble/ciphers/chacha.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
const enc = new TextEncoder();
const nonce = (n) => { const b = new Uint8Array(12), v = new DataView(b.buffer); v.setUint32(4, Math.floor(n / 2 ** 32)); v.setUint32(8, n >>> 0); return b; };
export const derive = (secret, salt, info, len) => hkdf(sha256, secret, salt, enc.encode(info), len);
export const seal = (key, n, aad, data) => chacha20poly1305(key, nonce(n), enc.encode(aad)).encrypt(data);
export const open = (key, n, aad, data) => chacha20poly1305(key, nonce(n), enc.encode(aad)).decrypt(data);
