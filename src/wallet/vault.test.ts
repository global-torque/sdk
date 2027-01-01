import { describe, expect, it, vi } from 'vitest';
import {
  DRAW_DOWN_STRATEGY_ASSETS_SELECTOR,
  ERC20_APPROVE_SELECTOR,
  VAULT_FULFILL_DEPOSIT_SELECTOR,
  VAULT_FULFILL_REDEEM_SELECTOR,
  VAULT_REQUEST_DEPOSIT_SELECTOR,
  decodeVaultOwnerCall,
  encodeVaultOwnerCall,
  immutableVaultSigningPayloadMatches,
  isVaultTransactionConfirmed,
  readVaultAllowance,
  readVaultChainHead,
  readVaultDepositFulfillment,
  readVaultDrawdownAvailability,
  readVaultPendingDeposit,
  readVaultTransactionBlock,
  vaultConfirmationDepth,
  type VaultContractReadClient,
} from './vault.js';

const owner = '0x1111111111111111111111111111111111111111';
const vault = '0x2222222222222222222222222222222222222222';
const asset = '0x3333333333333333333333333333333333333333';
const hash = `0x${'ab'.repeat(32)}` as const;

describe('vault owner calls', () => {
  it.each([
    [
      { functionName: 'approve', args: [vault, 10n] } as const,
      ERC20_APPROVE_SELECTOR,
      '0x095ea7b3' +
        '0000000000000000000000002222222222222222222222222222222222222222' +
        '000000000000000000000000000000000000000000000000000000000000000a',
    ],
    [
      { functionName: 'requestDeposit', args: [10n, owner, vault] } as const,
      VAULT_REQUEST_DEPOSIT_SELECTOR,
      '0x85b77f45' +
        '000000000000000000000000000000000000000000000000000000000000000a' +
        '0000000000000000000000001111111111111111111111111111111111111111' +
        '0000000000000000000000002222222222222222222222222222222222222222',
    ],
    [
      { functionName: 'fulfillDeposit', args: [10n, 9n, owner] } as const,
      VAULT_FULFILL_DEPOSIT_SELECTOR,
      '0xbe9b55f9' +
        '000000000000000000000000000000000000000000000000000000000000000a' +
        '0000000000000000000000000000000000000000000000000000000000000009' +
        '0000000000000000000000001111111111111111111111111111111111111111',
    ],
    [
      { functionName: 'fulfillRedeem', args: [9n, 10n, owner] } as const,
      VAULT_FULFILL_REDEEM_SELECTOR,
      '0xc55790e3' +
        '0000000000000000000000000000000000000000000000000000000000000009' +
        '000000000000000000000000000000000000000000000000000000000000000a' +
        '0000000000000000000000001111111111111111111111111111111111111111',
    ],
    [
      { functionName: 'drawdownStrategyAssets', args: [10n] } as const,
      DRAW_DOWN_STRATEGY_ASSETS_SELECTOR,
      '0xde34fff6' + '000000000000000000000000000000000000000000000000000000000000000a',
    ],
  ])(
    'encodes and decodes $functionName with the protocol selector',
    (input, selector, expected) => {
      expect(selector).toBe(expected.slice(0, 10));
      const encoded = encodeVaultOwnerCall(input);
      expect(encoded).toBe(expected);
      expect(decodeVaultOwnerCall(encoded)).toEqual(input);
    },
  );

  it('rejects unknown calldata', () => {
    expect(() => decodeVaultOwnerCall('0x12345678')).toThrow();
  });

  it('uses the canonical approval ABI when the caller provides an extra abi property', () => {
    const input = { functionName: 'approve', args: [vault, 10n], abi: [] } as const;
    expect(encodeVaultOwnerCall(input)).toBe(
      '0x095ea7b3' +
        '0000000000000000000000002222222222222222222222222222222222222222' +
        '000000000000000000000000000000000000000000000000000000000000000a',
    );
  });
});

describe('immutable signing payload', () => {
  const prepared = {
    operation_id: 7,
    chain: 'ethereum-sepolia',
    from_address: owner,
    transaction_to_address: vault,
    transaction_call_data: '0x1234',
    call_target_address: vault,
    contract_function_selector: '0x12345678',
    call_data: '0x1234',
    logical_call_data: '0x1234',
    amount_raw: '10',
    confirmation_target: 12,
    stage: 'awaiting_signature',
    reused: false,
  };

  it('allows stage and reused to change, but rejects every changed immutable field', () => {
    expect(
      immutableVaultSigningPayloadMatches(prepared, {
        ...prepared,
        stage: 'submitted',
        reused: true,
      }),
    ).toBe(true);
    for (const field of [
      'operation_id',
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
    ] as const) {
      expect(
        immutableVaultSigningPayloadMatches(prepared, { ...prepared, [field]: 'changed' }),
      ).toBe(false);
    }
  });
});

describe('vault chain reads', () => {
  it('reads the head, inclusion block, receipt status, and confirmation depth', async () => {
    const client = {
      getBlockNumber: vi.fn().mockResolvedValue(105n),
      getTransactionReceipt: vi.fn().mockResolvedValue({ blockNumber: 100n, status: 'success' }),
    };
    await expect(readVaultChainHead(client)).resolves.toBe(105n);
    await expect(readVaultTransactionBlock(client, hash)).resolves.toBe(100n);
    await expect(isVaultTransactionConfirmed(client, hash)).resolves.toBe(true);
    expect(client.getTransactionReceipt).toHaveBeenCalledWith({ hash });
    expect(vaultConfirmationDepth(105n, 100n)).toBe(6n);
    expect(vaultConfirmationDepth(100n, 100n)).toBe(1n);
    expect(vaultConfirmationDepth(99n, 100n)).toBe(0n);
    client.getTransactionReceipt.mockResolvedValue({ blockNumber: 100n, status: 'reverted' });
    await expect(isVaultTransactionConfirmed(client, hash)).resolves.toBe(false);
    client.getTransactionReceipt.mockRejectedValue(new Error('receipt not found'));
    await expect(readVaultTransactionBlock(client, hash)).resolves.toBeNull();
    await expect(isVaultTransactionConfirmed(client, hash)).resolves.toBe(false);
  });

  it('reads the exact asset, vault and controller contract state', async () => {
    const readContract = vi.fn((input: { functionName: string }) => {
      switch (input.functionName) {
        case 'allowance':
          return Promise.resolve(10n);
        case 'pendingDepositRequest':
          return Promise.resolve(11n);
        case 'claimableDepositRequest':
          return Promise.resolve(12n);
        case 'maxMint':
          return Promise.resolve(13n);
        case 'freeLiquidAssets':
          return Promise.resolve(14n);
        case 'fulfillmentController':
          return Promise.resolve(owner);
        default:
          throw new Error('unexpected contract read');
      }
    });
    const client = { readContract } as unknown as VaultContractReadClient;
    await expect(
      readVaultAllowance(client, { assetAddress: asset, owner, spender: vault }),
    ).resolves.toBe(10n);
    await expect(
      readVaultPendingDeposit(client, { vaultAddress: vault, controller: owner }),
    ).resolves.toBe(11n);
    await expect(
      readVaultDepositFulfillment(client, { vaultAddress: vault, controller: owner }),
    ).resolves.toEqual({ pending: 11n, claimable: 12n, maxMint: 13n });
    await expect(readVaultDrawdownAvailability(client, vault)).resolves.toEqual({
      available: 14n,
      controller: owner,
    });
    expect(readContract).toHaveBeenCalledWith(
      expect.objectContaining({ address: asset, functionName: 'allowance', args: [owner, vault] }),
    );
    expect(readContract).toHaveBeenCalledWith(
      expect.objectContaining({
        address: vault,
        functionName: 'pendingDepositRequest',
        args: [0n, owner],
      }),
    );
    expect(readContract).toHaveBeenCalledWith(
      expect.objectContaining({
        address: vault,
        functionName: 'claimableDepositRequest',
        args: [0n, owner],
      }),
    );
    expect(readContract).toHaveBeenCalledWith(
      expect.objectContaining({ address: vault, functionName: 'maxMint', args: [owner] }),
    );
    expect(readContract).toHaveBeenCalledWith(
      expect.objectContaining({ address: vault, functionName: 'freeLiquidAssets' }),
    );
    expect(readContract).toHaveBeenCalledWith(
      expect.objectContaining({ address: vault, functionName: 'fulfillmentController' }),
    );
  });
});
