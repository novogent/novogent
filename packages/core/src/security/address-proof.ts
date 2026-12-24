import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { addressProofText, endProofText } from "@novogent/api/schemas/access";

const signed = (key: string, text: string): string =>
  bytesToHex(hmac(sha256, utf8ToBytes(key), utf8ToBytes(text)));

/**
 * What the server a sign-in belongs to answers for `nonce` at `origin`. Only it and the phone know
 * the sign-in's token, which the answer does not reveal, so another machine that holds the same
 * home address on another network cannot give it.
 */
export const addressProof = (token: string, origin: string, nonce: string): string =>
  signed(token, addressProofText(origin, nonce));

/** What that server answers once the sign-in is over, by the key it gave the phone before. */
export const endProof = (end: string, origin: string, nonce: string): string =>
  signed(end, endProofText(origin, nonce));
