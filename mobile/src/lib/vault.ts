import { pbkdf2Async } from "@noble/hashes/pbkdf2.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync, getRandomBytes } from "expo-crypto";
import { setVaultCrypto, type VaultCrypto } from "@shared/engines/vault";

/**
 * The website's vault format (.fov files, "fov1:" text) on the phone:
 * PBKDF2-SHA-256 in JavaScript (the phone has no native PBKDF2), AES-256-GCM
 * natively through expo-crypto. Files encrypted here open on the website and back.
 */
const keyFor = async (password: string, salt: Uint8Array, iterations: number) =>
  AESEncryptionKey.import(await pbkdf2Async(sha256, new TextEncoder().encode(password), salt, { c: iterations, dkLen: 32, asyncTick: 20 }));

export const nativeVault: VaultCrypto = {
  random: (n) => getRandomBytes(n),
  encrypt: async (password, salt, iterations, iv, aad, data) => {
    const sealed = await aesEncryptAsync(data, await keyFor(password, salt, iterations), { nonce: { bytes: iv }, additionalData: aad });
    return sealed.ciphertext({ includeTag: true });
  },
  decrypt: async (password, salt, iterations, iv, aad, ciphertext) =>
    aesDecryptAsync(AESSealedData.fromParts(iv, ciphertext, 16), await keyFor(password, salt, iterations), { additionalData: aad }),
};

setVaultCrypto(nativeVault);

export { decryptFile, encryptFile, inspect as inspectVault, FILE_EXT, VaultError } from "@shared/engines/vault";
