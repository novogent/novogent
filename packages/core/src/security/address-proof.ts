import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { addressProofText } from "@novogent/api/schemas/access";

/**
 * What the server a sign-in belongs to answers for `nonce` at `origin`. Only it and the phone know
 * the sign-in's token, which the answer does not reveal, so another machine that holds the same
 * home address on another network cannot give it.
 */
export const addressProof = (token: string, origin: string, nonce: string): string =>
  bytesToHex(hmac(sha256, utf8ToBytes(token), utf8ToBytes(addressProofText(origin, nonce))));
