import { open, stat } from "node:fs/promises";
import { dirname } from "node:path";

import { AwsClient } from "aws4fetch";

import { freeBytes, requireRoom } from "./archive";
import type { S3Target } from "./schemas";

// Backups go to any S3-compatible storage by its path-style address (`<endpoint>/<bucket>/<key>`),
// which Amazon S3, Cloudflare R2, Backblaze B2 and MinIO all answer. aws4fetch signs each call.

/** A file larger than this goes up in parts, each read whole into memory and signed on its own. */
const PART_SIZE = 64 << 20;

function client(target: S3Target): AwsClient {
  return new AwsClient({
    accessKeyId: target.accessKeyId,
    secretAccessKey: target.secretAccessKey,
    service: "s3",
    region: target.region,
    retries: 3,
  });
}

function objectUrl(target: S3Target, key: string, query = ""): string {
  const base = target.endpoint.replace(/\/+$/, "");
  const path = key
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");
  return `${base}/${encodeURIComponent(target.bucket)}/${path}${query}`;
}

/** A call the storage refused, with its status and the code it named. */
export class S3Error extends Error {
  override name = "S3Error";
  constructor(
    readonly status: number,
    readonly code: string | null,
  ) {
    super(`S3 answered ${status}${code ? ` ${code}` : ""}`);
  }
}

async function call(aws: AwsClient, url: string, init: RequestInit): Promise<Response> {
  const answer = await aws.fetch(url, { ...init, signal: AbortSignal.timeout(10 * 60_000) });
  if (answer.ok) return answer;
  const text = await readUpTo(answer, REFUSAL_BYTES)
    .then((bytes) => new TextDecoder().decode(bytes))
    .catch(() => "");
  throw new S3Error(answer.status, /<Code>([^<]+)<\/Code>/.exec(text)?.[1] ?? null);
}

/** A part of the file in memory of its own, the kind a fetch body takes in every TypeScript lib. */
async function readPart(
  file: string,
  start: number,
  length: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const handle = await open(file, "r");
  try {
    const bytes = new Uint8Array(length);
    const { bytesRead } = await handle.read(bytes, 0, length, start);
    return bytes.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

/** Uploads `file` as `<prefix><name>`, in parts when it is large. */
export async function uploadToS3(target: S3Target, file: string, name: string): Promise<void> {
  const aws = client(target);
  const key = `${target.prefix}${name}`;
  const { size } = await stat(file);
  if (size <= PART_SIZE) {
    await call(aws, objectUrl(target, key), { method: "PUT", body: await readPart(file, 0, size) });
    return;
  }
  const started = await call(aws, objectUrl(target, key, "?uploads"), { method: "POST" });
  const uploadId = /<UploadId>([^<]+)<\/UploadId>/.exec(
    new TextDecoder().decode(await readUpTo(started, REFUSAL_BYTES)),
  )?.[1];
  if (!uploadId) throw new S3Error(started.status, "NoUploadId");
  const id = encodeURIComponent(uploadId);
  try {
    const etags: string[] = [];
    for (let start = 0, number = 1; start < size; start += PART_SIZE, number += 1) {
      const body = await readPart(file, start, Math.min(PART_SIZE, size - start));
      const part = await call(aws, objectUrl(target, key, `?partNumber=${number}&uploadId=${id}`), {
        method: "PUT",
        body,
      });
      etags.push(part.headers.get("etag") ?? "");
    }
    const parts = etags
      .map(
        (etag, index) => `<Part><PartNumber>${index + 1}</PartNumber><ETag>${etag}</ETag></Part>`,
      )
      .join("");
    await call(aws, objectUrl(target, key, `?uploadId=${id}`), {
      method: "POST",
      body: `<CompleteMultipartUpload>${parts}</CompleteMultipartUpload>`,
    });
  } catch (error) {
    await aws
      .fetch(objectUrl(target, key, `?uploadId=${id}`), { method: "DELETE" })
      .catch(() => null);
    throw error;
  }
}

/** A listing's page of 1000 names is far smaller, and no place keeps this many pages of backups. */
const LISTING_BYTES = 8 * 1024 * 1024;
const LISTING_PAGES = 100;
const REFUSAL_BYTES = 64 * 1024;

/** The answer's bytes, refused past `most`: a storage, or whoever answers for it, could send no end. */
async function readUpTo(answer: Response, most: number): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of answer.body ?? []) {
    size += part.byteLength;
    if (size > most) throw new S3Error(answer.status, "AnswerTooLarge");
    parts.push(part);
  }
  return Buffer.concat(parts);
}

/** An object or file of a place backups are kept in, by its name there. */
export interface StoredFile {
  name: string;
  size: number;
}

/**
 * The objects under the prefix, named without it, every page of the listing: a listing returns at
 * most 1000, and a place may keep more backups than that.
 */
export async function listS3(target: S3Target): Promise<StoredFile[]> {
  const aws = client(target);
  const files: StoredFile[] = [];
  let token: string | null = null;
  let pages = 0;
  do {
    if (++pages > LISTING_PAGES) throw new S3Error(200, "ListingWithoutEnd");
    const query = `?list-type=2&prefix=${encodeURIComponent(target.prefix)}${
      token ? `&continuation-token=${encodeURIComponent(token)}` : ""
    }`;
    const answer = await call(aws, objectUrl(target, "", query).replace(/\/\?/, "?"), {
      method: "GET",
    });
    const text = new TextDecoder().decode(await readUpTo(answer, LISTING_BYTES));
    for (const piece of text.split("<Contents>").slice(1)) {
      const entry = piece.split("</Contents>", 1)[0] ?? "";
      const key = (/<Key>([^<]+)<\/Key>/.exec(entry)?.[1] ?? "").replaceAll("&amp;", "&");
      const size = Number(/<Size>(\d+)<\/Size>/.exec(entry)?.[1] ?? 0);
      if (key && key.startsWith(target.prefix))
        files.push({ name: key.slice(target.prefix.length), size });
    }
    token = /<IsTruncated>true<\/IsTruncated>/.test(text)
      ? (/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/.exec(text)?.[1] ?? null)
      : null;
  } while (token);
  return files;
}

/**
 * Downloads `<prefix><name>` into `file`, in the parts an upload sends, so a large backup is never
 * held whole in memory and each call keeps its own time limit. It ends before the disk is full.
 */
export async function downloadFromS3(target: S3Target, name: string, file: string): Promise<void> {
  const aws = client(target);
  const url = objectUrl(target, `${target.prefix}${name}`);
  const out = await open(file, "w", 0o600);
  try {
    for (let start = 0, size = Infinity; start < size; start += PART_SIZE) {
      const answer = await call(aws, url, {
        method: "GET",
        headers: { range: `bytes=${start}-${start + PART_SIZE - 1}` },
      });
      let got = 0;
      for await (const piece of answer.body ?? []) {
        requireRoom(freeBytes(dirname(file)));
        await out.writeFile(piece);
        got += piece.byteLength;
      }
      // A storage that ignores the range answers with the whole object at once.
      if (answer.status !== 206 && start === 0) break;
      size = Number(/\/(\d+)$/.exec(answer.headers.get("content-range") ?? "")?.[1] ?? start + got);
      if (answer.status !== 206 || got !== Math.min(PART_SIZE, size - start))
        throw new S3Error(answer.status, "WrongPart");
    }
  } finally {
    await out.close();
  }
}

export async function deleteFromS3(target: S3Target, name: string): Promise<void> {
  await call(client(target), objectUrl(target, `${target.prefix}${name}`), { method: "DELETE" });
}

/**
 * Checks that the keys may write, read the listing and delete in the bucket, with a small object
 * written and deleted again, before Settings keeps them.
 */
export async function checkS3(target: S3Target): Promise<void> {
  const aws = client(target);
  const probe = `${target.prefix}novogent-check-${Date.now()}`;
  await call(aws, objectUrl(target, probe), { method: "PUT", body: "Novogent backup check" });
  await listS3(target);
  await call(aws, objectUrl(target, probe), { method: "DELETE" });
}
