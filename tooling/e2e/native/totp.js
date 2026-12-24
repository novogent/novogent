// What an authenticator app shows now for the setup key the flow copied (RFC 6238). Maestro's engine
// has no crypto, so HMAC-SHA1 is written out here.
const rotate = (word, by) => (word << by) | (word >>> (32 - by));

function sha1(bytes) {
  const data = [...bytes, 0x80];
  while (data.length % 64 !== 56) data.push(0);
  const bits = bytes.length * 8;
  data.push(0, 0, 0, 0, (bits >>> 24) & 255, (bits >>> 16) & 255, (bits >>> 8) & 255, bits & 255);
  const hash = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
  for (let at = 0; at < data.length; at += 64) {
    const words = [];
    for (let i = 0; i < 80; i += 1) {
      const from = at + i * 4;
      words.push(
        i < 16
          ? (data[from] << 24) | (data[from + 1] << 16) | (data[from + 2] << 8) | data[from + 3]
          : rotate(words[i - 3] ^ words[i - 8] ^ words[i - 14] ^ words[i - 16], 1),
      );
    }
    let [a, b, c, d, e] = hash;
    words.forEach((word, i) => {
      const [mix, constant] =
        i < 20
          ? [(b & c) | (~b & d), 0x5a827999]
          : i < 40
            ? [b ^ c ^ d, 0x6ed9eba1]
            : i < 60
              ? [(b & c) | (b & d) | (c & d), 0x8f1bbcdc]
              : [b ^ c ^ d, 0xca62c1d6];
      const next = (rotate(a, 5) + mix + e + constant + word) | 0;
      [a, b, c, d, e] = [next, a, rotate(b, 30), c, d];
    });
    [a, b, c, d, e].forEach((word, i) => {
      hash[i] = (hash[i] + word) | 0;
    });
  }
  return hash.flatMap((word) => [24, 16, 8, 0].map((by) => (word >>> by) & 255));
}

function hmac(key, message) {
  const block = key.length > 64 ? sha1(key) : [...key];
  while (block.length < 64) block.push(0);
  const inner = sha1([...block.map((byte) => byte ^ 0x36), ...message]);
  return sha1([...block.map((byte) => byte ^ 0x5c), ...inner]);
}

// The key is on the screen once; the flow asks for later codes with the one kept here.
if (typeof output.key === "undefined") output.key = maestro.copiedText.replace(/\s/g, "");
const bits = [...output.key]
  .map((letter) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(letter).toString(2).padStart(5, "0"))
  .join("");
const secret = (bits.match(/.{8}/g) || []).map((byte) => parseInt(byte, 2));
const counter = Math.floor(Date.now() / 30000);
const digest = hmac(secret, [0, 0, 0, 0, ...[24, 16, 8, 0].map((by) => (counter >>> by) & 255)]);
const at = digest[19] & 15;
const number =
  ((digest[at] & 127) * 16777216 + digest[at + 1] * 65536 + digest[at + 2] * 256 + digest[at + 3]) %
  1000000;
output.code = String(number).padStart(6, "0");
