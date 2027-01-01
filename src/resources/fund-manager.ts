import type { SdkResult, SdkValidatedRequestInput } from '../types.js';
import {
  fundManagerAdminDataSchema,
  type FundManagerAdminData,
  type OpenRecord,
} from './generated/contracts.js';
import {
  boundedInteger,
  mutationRequest,
  nonBlank,
  optionalDateTime,
  optionalString,
  positiveInteger,
  type MutationResourceRequestOptions,
  type ResourceRequestOptions,
} from './helpers.js';
import { compileResponseValidator } from './validation.js';

/** @public */
export interface GetFundManagerAdminDataInput {
  limit?: number;
  offset?: number;
  search?: string;
  action?: string;
  recordType?: string;
  recordId?: string;
  dateFrom?: string;
  dateTo?: string;
  request?: ResourceRequestOptions;
}
/** @public */
export interface FundManagerResource {
  getAdminData(input?: GetFundManagerAdminDataInput): Promise<SdkResult<FundManagerAdminData>>;
  getOfferWalletOperation(
    input: FundManagerOfferWalletOperationInput,
  ): Promise<SdkResult<FundManagerOfferWalletOperationStatus>>;
  prepareOfferWalletOperation(
    input: FundManagerOfferWalletOperationInput,
  ): Promise<SdkResult<FundManagerOfferWalletSigningPayload>>;
  armOfferWalletOperation(
    input: FundManagerOfferWalletMutationInput,
  ): Promise<SdkResult<FundManagerOfferWalletSigningPayload>>;
  registerOfferWalletOperationSubmission(
    input: FundManagerOfferWalletSubmissionInput,
  ): Promise<SdkResult<FundManagerOfferWalletSubmissionResult>>;
}

/** @public */
export interface FundManagerResourceClient {
  request<T>(input: SdkValidatedRequestInput<T>): Promise<SdkResult<T>>;
}

/** @public */
export interface FundManagerOfferWalletOperationInput {
  fundSlug: string;
  operationId: number;
  request?: ResourceRequestOptions;
}

/** @public */
export interface FundManagerOfferWalletMutationInput extends FundManagerOfferWalletOperationInput {
  request?: MutationResourceRequestOptions;
}

/** @public */
export interface FundManagerOfferWalletOperationStatus {
  id: number;
  status: string;
  submission_status: string;
  selector: string;
  transaction_hash: string;
  failure_reason: string | null;
}

/** @public */
export const FUND_MANAGER_OFFER_WALLET_SIGNING_STAGES = [
  'awaiting_signature',
  'submitted',
  'confirmed',
  'failed',
] as const;

/** @public */
export interface FundManagerOfferWalletSigningPayload {
  reused: boolean;
  operation_id: number;
  stage: (typeof FUND_MANAGER_OFFER_WALLET_SIGNING_STAGES)[number];
  chain: string;
  from_address: string;
  transaction_to_address: string;
  transaction_call_data: string;
  call_target_address: string;
  contract_function_selector: string;
  call_data: string;
  logical_call_data: string;
  amount_raw: string;
  confirmation_target: number;
}

/** @public */
export interface FundManagerOfferWalletSubmissionEvidence {
  providerCallId: string;
  transactionHash?: string;
}

/** @public */
export interface FundManagerOfferWalletSubmissionInput extends FundManagerOfferWalletMutationInput {
  evidence: FundManagerOfferWalletSubmissionEvidence;
}

/** @public */
export interface FundManagerOfferWalletSubmissionResult {
  operation_id: number;
  provider_call_id: string;
  reconcile_queued: boolean;
  transaction_hash?: string;
}

const hexHash = '^0[xX][0-9a-fA-F]{64}$';
const hexAddress = { type: 'string', pattern: '^0[xX][0-9a-fA-F]{40}$' };
const hexData = { type: 'string', pattern: '^0[xX](?:[0-9a-fA-F]{2})*$' };
const hexSelector = { type: 'string', pattern: '^0[xX][0-9a-fA-F]{8}$' };
const text = { type: 'string', pattern: '\\S' };
const id = { type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER };

const statusSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['id', 'status', 'submission_status', 'selector', 'transaction_hash', 'failure_reason'],
  properties: {
    id,
    status: text,
    submission_status: text,
    selector: hexSelector,
    transaction_hash: { type: 'string', pattern: `^(?:|0[xX][0-9a-fA-F]{64})$` },
    failure_reason: { type: ['string', 'null'] },
  },
};
const signingSchema = {
  type: 'object',
  required: [
    'reused',
    'operation_id',
    'stage',
    'chain',
    'from_address',
    'transaction_to_address',
    'transaction_call_data',
    'call_target_address',
    'contract_function_selector',
    'call_data',
    'logical_call_data',
    'amount_raw',
    'confirmation_target',
  ],
  properties: {
    reused: { type: 'boolean' },
    operation_id: id,
    stage: { type: 'string', enum: FUND_MANAGER_OFFER_WALLET_SIGNING_STAGES },
    chain: text,
    from_address: hexAddress,
    transaction_to_address: hexAddress,
    transaction_call_data: hexData,
    call_target_address: hexAddress,
    contract_function_selector: hexSelector,
    call_data: hexData,
    logical_call_data: hexData,
    amount_raw: { type: 'string', pattern: '^[0-9]+$' },
    confirmation_target: { type: 'integer', minimum: 0, maximum: Number.MAX_SAFE_INTEGER },
  },
};
const submissionSchema = {
  type: 'object',
  required: ['operation_id', 'provider_call_id', 'reconcile_queued'],
  properties: {
    operation_id: id,
    provider_call_id: { ...text, maxLength: 255 },
    reconcile_queued: { type: 'boolean' },
    transaction_hash: { type: 'string', pattern: hexHash },
  },
};
const validateStatus = compileResponseValidator<FundManagerOfferWalletOperationStatus>(
  statusSchema,
  'FundManagerOfferWalletOperationStatus',
  (value) => value as FundManagerOfferWalletOperationStatus,
).exact;
const validateSigning = compileResponseValidator<FundManagerOfferWalletSigningPayload>(
  signingSchema,
  'FundManagerOfferWalletSigningPayload',
  (value) => value as FundManagerOfferWalletSigningPayload,
).exact;
const validateSubmission = compileResponseValidator<FundManagerOfferWalletSubmissionResult>(
  submissionSchema,
  'FundManagerOfferWalletSubmissionResult',
  (value) => value as FundManagerOfferWalletSubmissionResult,
);
const operationPath = (input: FundManagerOfferWalletOperationInput) =>
  `/auth/funds/${encodeURIComponent(nonBlank(input.fundSlug, 'fundSlug'))}/offer-wallet/operations/operation-${String(positiveInteger(input.operationId, 'operationId'))}`;

const normalizeStatus = (value: unknown): unknown => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const record = value as Record<string, unknown>;
  const normalized = { ...record };
  for (const key of ['status', 'submission_status', 'selector']) {
    if (typeof record[key] === 'string') normalized[key] = record[key].trim().toLowerCase();
  }
  if (typeof record.transaction_hash === 'string')
    normalized.transaction_hash = record.transaction_hash.toLowerCase();
  if (typeof record.failure_reason === 'string')
    normalized.failure_reason = record.failure_reason.trim() || null;
  return normalized;
};

const requireIdentity = <T>(value: T, actual: number, expected: number): T => {
  if (actual !== expected)
    throw new TypeError('Response operation identity does not match request.');
  return value;
};

/** @public */
export const validateFundManagerAdminData = compileResponseValidator<FundManagerAdminData>(
  fundManagerAdminDataSchema,
  'FundManagerAdminData',
  (value) => value as FundManagerAdminData,
);

/** Create fund-manager reads over a configured fund-manager service client. @public */
export const createFundManagerResource = (client: FundManagerResourceClient): FundManagerResource =>
  Object.freeze<FundManagerResource>({
    getAdminData: (input = {}) =>
      client.request<FundManagerAdminData>({
        ...input.request,
        method: 'GET',
        path: '/auth/admin-data',
        operationId: 'getFundManagerAdminData',
        query: {
          limit: boundedInteger(input.limit, 'limit', 1, 100),
          offset: boundedInteger(input.offset, 'offset', 0),
          search: optionalString(input.search, 'search'),
          action: optionalString(input.action, 'action'),
          recordType: optionalString(input.recordType, 'recordType'),
          recordId: optionalString(input.recordId, 'recordId'),
          dateFrom: optionalDateTime(input.dateFrom, 'dateFrom'),
          dateTo: optionalDateTime(input.dateTo, 'dateTo'),
        },
        responseMode: 'json',
        responseValidator: validateFundManagerAdminData,
      }),
    getOfferWalletOperation: (input) =>
      client.request({
        ...input.request,
        method: 'GET',
        path: operationPath(input),
        operationId: 'getOfferWalletOperation',
        responseMode: 'json',
        responseValidator: (value) => {
          const result = validateStatus(normalizeStatus(value));
          return requireIdentity(result, result.id, input.operationId);
        },
      }),
    prepareOfferWalletOperation: (input) =>
      client.request({
        ...input.request,
        method: 'POST',
        path: operationPath(input),
        body: {},
        operationId: 'prepareOfferWalletOperation',
        responseMode: 'json',
        responseValidator: (value) => {
          const result = validateSigning(value);
          return requireIdentity(result, result.operation_id, input.operationId);
        },
      }),
    armOfferWalletOperation: (input) =>
      client.request({
        ...mutationRequest(input.request),
        method: 'PUT',
        path: operationPath(input),
        body: {},
        operationId: 'armOfferWalletOperation',
        responseMode: 'json',
        responseValidator: (value) => {
          const result = validateSigning(value);
          return requireIdentity(result, result.operation_id, input.operationId);
        },
      }),
    registerOfferWalletOperationSubmission: (input) => {
      const path = operationPath(input);
      const providerCallId = nonBlank(input.evidence.providerCallId, 'providerCallId');
      if (providerCallId.length > 255)
        throw new TypeError('providerCallId exceeds 255 characters.');
      const transactionHash =
        input.evidence.transactionHash === undefined
          ? undefined
          : nonBlank(input.evidence.transactionHash, 'transactionHash').toLowerCase();
      if (transactionHash !== undefined && !new RegExp(hexHash, 'u').test(transactionHash)) {
        throw new TypeError('transactionHash must be a 32-byte hexadecimal hash.');
      }
      return client.request({
        ...mutationRequest(input.request),
        method: 'PUT',
        path: `${path}/submission`,
        body: { providerCallId, ...(transactionHash === undefined ? {} : { transactionHash }) },
        operationId: 'registerOfferWalletOperationSubmission',
        responseMode: 'json',
        responseValidator: (value) => {
          const result = validateSubmission(value);
          requireIdentity(result, result.operation_id, input.operationId);
          if (result.provider_call_id !== providerCallId)
            throw new TypeError('Response provider call does not match request.');
          if (
            transactionHash !== undefined &&
            result.transaction_hash?.toLowerCase() !== transactionHash
          )
            throw new TypeError('Response transaction hash does not match request.');
          return result;
        },
      });
    },
  });

export type { FundManagerAdminData, OpenRecord };
export type { ResourceRequestOptions } from './helpers.js';
