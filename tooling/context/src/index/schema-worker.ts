import { loadInProcess, type SchemaRequest } from "./schema";

const requests = JSON.parse(process.argv[2] ?? "[]") as SchemaRequest[];
process.send?.([...(await loadInProcess(requests))]);
