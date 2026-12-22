import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020Module from 'ajv/dist/2020.js';
import addFormatsModule from 'ajv-formats';
import YAML from 'yaml';

type AjvLike = {
  compile: (schema: Record<string, unknown>) => {
    (data: unknown): boolean;
    errors?: Array<{ instancePath?: string; message?: string }> | null;
  };
};

const Ajv2020Ctor = (
  typeof Ajv2020Module === 'function'
    ? Ajv2020Module
    : (Ajv2020Module as unknown as { default: unknown }).default
) as new (opts?: Record<string, unknown>) => AjvLike;

const addFormatsFn = (
  typeof addFormatsModule === 'function'
    ? addFormatsModule
    : (addFormatsModule as unknown as { default: unknown }).default
) as (ajv: AjvLike) => AjvLike;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PROTOCOL_ROOT = path.resolve(__dirname, '..');

export type SchemaName =
  | 'policy-snapshot'
  | 'time-lease'
  | 'heartbeat'
  | 'unenroll-challenge'
  | 'service-signature'
  | 'tamper-event';

export const SCHEMA_NAMES: readonly SchemaName[] = [
  'policy-snapshot',
  'time-lease',
  'heartbeat',
  'unenroll-challenge',
  'service-signature',
  'tamper-event',
] as const;

export type VectorName =
  | 'crypto-es256-vectors'
  | 'budget-vectors'
  | 'gate-vectors'
  | 'domain-sni-vectors';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export function loadJsonSchema(name: SchemaName): Record<string, unknown> {
  const filePath = path.join(PROTOCOL_ROOT, 'schemas', `${name}.schema.json`);
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as Record<string, unknown>;
}

export function loadTestVector<T = unknown>(name: VectorName): T {
  const filePath = path.join(PROTOCOL_ROOT, 'test-vectors', `${name}.json`);
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

export function loadOpenApiSpec(): Record<string, unknown> {
  const filePath = path.join(PROTOCOL_ROOT, 'openapi.yaml');
  return YAML.parse(fs.readFileSync(filePath, 'utf8')) as Record<string, unknown>;
}

export function createSchemaValidator(name: SchemaName): (data: unknown) => ValidationResult {
  const ajv = new Ajv2020Ctor({ allErrors: true, strict: false });
  addFormatsFn(ajv);
  const schema = loadJsonSchema(name);
  const validate = ajv.compile(schema);
  return (data: unknown): ValidationResult => {
    const valid = Boolean(validate(data));
    const errors = (validate.errors ?? []).map((e) => `${e.instancePath || '/'} ${e.message ?? 'invalid'}`);
    return { valid, errors };
  };
}

export function validateAgainstSchema(name: SchemaName, data: unknown): ValidationResult {
  return createSchemaValidator(name)(data);
}
