import { describe, expect, it } from 'vitest';
import { createInvestSdkTransport } from '../client.js';
import { createFetchScript, jsonResponse } from '../testing.js';
import { createFundManagerResource } from './fund-manager.js';

const input = { fundSlug: 'summit / ridge', operationId: 706 };
const path =
  'https://fund.example.test/v1.0/auth/funds/summit%20%2F%20ridge/offer-wallet/operations/operation-706';
const hash = `0x${'ab'.repeat(32)}`;
const status = {
  id: 706,
  status: 'submitted',
  submission_status: 'submitted',
  selector: '0x095ea7b3',
  transaction_hash: '',
  failure_reason: null,
};
const signing = {
  reused: false,
  operation_id: 706,
  stage: 'awaiting_signature',
  chain: 'ethereum-sepolia',
  from_address: `0x${'11'.repeat(20)}`,
  transaction_to_address: `0x${'22'.repeat(20)}`,
  transaction_call_data: '0x095ea7b3',
  call_target_address: `0x${'22'.repeat(20)}`,
  contract_function_selector: '0x095ea7b3',
  call_data: '0x095ea7b3',
  logical_call_data: '0x095ea7b3',
  amount_raw: '0',
  confirmation_target: 2,
};
const acknowledgment = {
  operation_id: 706,
  provider_call_id: 'alchemy-call-1',
  reconcile_queued: true,
};

const setup = (responses: readonly Response[]) => {
  const script = createFetchScript(responses);
  const transport = createInvestSdkTransport({
    createRequestId: () => 'fund-manager-test',
    fetch: script.fetch,
    services: {
      fundManager: { baseUrl: 'https://fund.example.test/v1.0/', applicationAuth: 'none' },
    },
  });
  return {
    resource: createFundManagerResource(transport.createServiceClient('fundManager')),
    requests: script.requests,
    transport,
  };
};

describe('fund manager offer-wallet operations', () => {
  it('reads and normalizes the exact six-field operation status', async () => {
    const context = setup([
      jsonResponse({
        ...status,
        status: ' SUBMITTED ',
        submission_status: ' SUBMITTED ',
        selector: '0x095EA7B3',
      }),
    ]);
    const result = await context.resource.getOfferWalletOperation(input);
    expect(result.data).toStrictEqual(status);
    expect(context.requests[0]?.url).toBe(path);
    expect(context.requests[0]?.method).toBe('GET');
    expect(context.requests[0]?.headers.get('idempotency-key')).toBeNull();
    context.transport.dispose();
  });

  it('reuses request options without sending the POST idempotency key on PUTs', async () => {
    const context = setup([
      jsonResponse(signing),
      jsonResponse(signing),
      jsonResponse(acknowledgment),
    ]);
    const request = { idempotencyKey: 'prepare-706', requestId: 'offer-wallet-706' };
    const prepared = await context.resource.prepareOfferWalletOperation({
      ...input,
      request,
    });
    const armed = await context.resource.armOfferWalletOperation({ ...input, request });
    const submitted = await context.resource.registerOfferWalletOperationSubmission({
      ...input,
      evidence: { providerCallId: 'alchemy-call-1' },
      request,
    });
    expect(prepared.data).toEqual(signing);
    expect(armed.data).toEqual(signing);
    expect(submitted.data).toEqual(acknowledgment);
    expect(context.requests.map((request) => [request.method, request.url, request.body])).toEqual([
      ['POST', path, '{}'],
      ['PUT', path, '{}'],
      ['PUT', `${path}/submission`, JSON.stringify({ providerCallId: 'alchemy-call-1' })],
    ]);
    expect(context.requests[0]?.headers.get('idempotency-key')).toBe('prepare-706');
    expect(context.requests[1]?.headers.get('idempotency-key')).toBeNull();
    expect(context.requests[2]?.headers.get('idempotency-key')).toBeNull();
    expect(context.requests.map((item) => item.headers.get('x-request-id'))).toEqual([
      'offer-wallet-706',
      'offer-wallet-706',
      'offer-wallet-706',
    ]);
    expect(request).toStrictEqual({ idempotencyKey: 'prepare-706', requestId: 'offer-wallet-706' });
    context.transport.dispose();
  });

  it('inherits a generated idempotency key for preparation', async () => {
    const context = setup([jsonResponse(signing)]);
    await context.resource.prepareOfferWalletOperation(input);
    expect(context.requests[0]?.headers.get('idempotency-key')).toBeTruthy();
    context.transport.dispose();
  });

  it('registers call-only and hash evidence and returns the wire acknowledgments', async () => {
    const context = setup([
      jsonResponse(acknowledgment),
      jsonResponse({ ...acknowledgment, transaction_hash: hash }),
    ]);
    const first = await context.resource.registerOfferWalletOperationSubmission({
      ...input,
      evidence: { providerCallId: 'alchemy-call-1' },
    });
    const second = await context.resource.registerOfferWalletOperationSubmission({
      ...input,
      evidence: { providerCallId: 'alchemy-call-1', transactionHash: hash },
    });
    expect(first.data).toStrictEqual(acknowledgment);
    expect(second.data).toStrictEqual({ ...acknowledgment, transaction_hash: hash });
    expect(context.requests.map((request) => [request.method, request.url, request.body])).toEqual([
      ['PUT', `${path}/submission`, JSON.stringify({ providerCallId: 'alchemy-call-1' })],
      [
        'PUT',
        `${path}/submission`,
        JSON.stringify({ providerCallId: 'alchemy-call-1', transactionHash: hash }),
      ],
    ]);
    expect(context.requests[0]?.headers.get('idempotency-key')).toBeNull();
    context.transport.dispose();
  });

  it.each([
    ['wrong operation', { ...status, id: 707 }],
    ['null transaction hash', { ...status, transaction_hash: null }],
    ['whitespace transaction hash', { ...status, transaction_hash: ' ' }],
    ['malformed selector', { ...status, selector: '0x1234' }],
    ['unexpected field', { ...status, extra: true }],
  ])('rejects a status response with %s', async (_label, payload) => {
    const context = setup([jsonResponse(payload)]);
    await expect(context.resource.getOfferWalletOperation(input)).rejects.toMatchObject({
      code: 'SDK_RESPONSE_VALIDATION_FAILED',
    });
    expect(context.requests).toHaveLength(1);
    context.transport.dispose();
  });

  it.each([
    ['wrong operation', { ...signing, operation_id: 707 }],
    ['invalid address', { ...signing, from_address: '0x1234' }],
    ['invalid calldata', { ...signing, transaction_call_data: 'not-hex' }],
    ['missing signing field', { ...signing, logical_call_data: null }],
  ])('rejects prepared and armed signing payloads with %s', async (_label, payload) => {
    const context = setup([jsonResponse(payload), jsonResponse(payload)]);
    await expect(context.resource.prepareOfferWalletOperation(input)).rejects.toMatchObject({
      code: 'SDK_RESPONSE_VALIDATION_FAILED',
    });
    await expect(context.resource.armOfferWalletOperation(input)).rejects.toMatchObject({
      code: 'SDK_RESPONSE_VALIDATION_FAILED',
    });
    expect(context.requests).toHaveLength(2);
    context.transport.dispose();
  });

  it.each([
    ['wrong operation', { ...acknowledgment, operation_id: 707 }],
    ['wrong provider call', { ...acknowledgment, provider_call_id: 'another-call' }],
    ['invalid queue flag', { ...acknowledgment, reconcile_queued: 'true' }],
    ['invalid transaction hash', { ...acknowledgment, transaction_hash: '0x1234' }],
  ])('rejects submission acknowledgment with %s', async (_label, payload) => {
    const context = setup([jsonResponse(payload)]);
    await expect(
      context.resource.registerOfferWalletOperationSubmission({
        ...input,
        evidence: { providerCallId: 'alchemy-call-1' },
      }),
    ).rejects.toMatchObject({ code: 'SDK_RESPONSE_VALIDATION_FAILED' });
    expect(context.requests).toHaveLength(1);
    context.transport.dispose();
  });

  it.each([
    ['different valid hash', { ...acknowledgment, transaction_hash: `0x${'cd'.repeat(32)}` }],
    ['missing hash', acknowledgment],
  ])(
    'rejects submission acknowledgment with %s when hash evidence was sent',
    async (_label, payload) => {
      const context = setup([jsonResponse(payload)]);
      await expect(
        context.resource.registerOfferWalletOperationSubmission({
          ...input,
          evidence: { providerCallId: 'alchemy-call-1', transactionHash: hash },
        }),
      ).rejects.toMatchObject({ code: 'SDK_RESPONSE_VALIDATION_FAILED' });
      expect(context.requests).toHaveLength(1);
      expect(context.requests[0]?.body).toBe(
        JSON.stringify({ providerCallId: 'alchemy-call-1', transactionHash: hash }),
      );
      context.transport.dispose();
    },
  );

  it('rejects invalid identifiers and submission evidence before transport', async () => {
    const context = setup([]);
    const invalidCalls: (() => Promise<unknown>)[] = [
      () => context.resource.getOfferWalletOperation({ ...input, operationId: 0 }),
      () => context.resource.prepareOfferWalletOperation({ ...input, operationId: 1.5 }),
      () => context.resource.armOfferWalletOperation({ ...input, fundSlug: ' ' }),
      () =>
        context.resource.registerOfferWalletOperationSubmission({
          ...input,
          evidence: { providerCallId: ' ' },
        }),
      () =>
        context.resource.registerOfferWalletOperationSubmission({
          ...input,
          evidence: { providerCallId: 'alchemy-call-1', transactionHash: '0x1234' },
        }),
    ];
    for (const call of invalidCalls) {
      await expect(Promise.resolve().then(call)).rejects.toThrow();
    }
    expect(context.requests).toHaveLength(0);
    context.transport.dispose();
  });
});
