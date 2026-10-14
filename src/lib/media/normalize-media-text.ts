import { decodeBasicEntities } from "./decode-basic-entities";

export const normalizeMediaText = (value: string): string =>
  decodeBasicEntities(value)
    .replace(/\\u0026/gi, "&")
    .replace(/\\u003d/gi, "=")
    .replace(/\\u003f/gi, "?")
    .replace(/\\u002f/gi, "/")
    .replace(/&amp;/gi, "&")
    .replace(/\\\//g, "/");
