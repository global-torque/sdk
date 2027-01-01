import { decodeFunctionData, encodeFunctionData, type Hex } from 'viem';
import type { FundManagerOfferWalletSigningPayload } from '../resources/fund-manager.js';

/** @alpha */
export const ERC20_APPROVE_SELECTOR = '0x095ea7b3';
/** @alpha */
export const VAULT_REQUEST_DEPOSIT_SELECTOR = '0x85b77f45';
/** @alpha */
export const VAULT_FULFILL_DEPOSIT_SELECTOR = '0xbe9b55f9';
/** @alpha */
export const VAULT_FULFILL_REDEEM_SELECTOR = '0xc55790e3';
/** @alpha */
export const DRAW_DOWN_STRATEGY_ASSETS_SELECTOR = '0xde34fff6';

/** @alpha */
export const VAULT_OWNER_OPERATION_ABI = [
  {
    type: 'function',
    name: 'approve',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'spender', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ name: 'approved', type: 'bool' }],
  },
  {
    type: 'function',
    name: 'requestDeposit',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'assets', type: 'uint256' },
      { name: 'controller', type: 'address' },
      { name: 'owner', type: 'address' },
    ],
    outputs: [{ name: 'requestId', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'fulfillDeposit',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'assets', type: 'uint256' },
      { name: 'shares', type: 'uint256' },
      { name: 'requestController', type: 'address' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    name: 'fulfillRedeem',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'shares', type: 'uint256' },
      { name: 'assets', type: 'uint256' },
      { name: 'requestController', type: 'address' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    name: 'drawdownStrategyAssets',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'assets', type: 'uint256' }],
    outputs: [],
  },
] as const;

/** @alpha */
export const VAULT_READ_ABI = [
  {
    type: 'function',
    name: 'allowance',
    stateMutability: 'view',
    inputs: [
      { name: 'owner', type: 'address' },
      { name: 'spender', type: 'address' },
    ],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'pendingDepositRequest',
    stateMutability: 'view',
    inputs: [
      { name: 'requestId', type: 'uint256' },
      { name: 'controller', type: 'address' },
    ],
    outputs: [{ name: 'assets', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'claimableDepositRequest',
    stateMutability: 'view',
    inputs: [
      { name: 'requestId', type: 'uint256' },
      { name: 'controller', type: 'address' },
    ],
    outputs: [{ name: 'assets', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'maxMint',
    stateMutability: 'view',
    inputs: [{ name: 'controller', type: 'address' }],
    outputs: [{ name: 'shares', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'freeLiquidAssets',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: 'assets', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'fulfillmentController',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: 'controller', type: 'address' }],
  },
] as const;

/** @alpha */
export type VaultOwnerCall = ReturnType<typeof decodeVaultOwnerCall>;

/** @alpha */
export function encodeVaultOwnerCall(input: VaultOwnerCall): Hex {
  return encodeFunctionData({ ...input, abi: VAULT_OWNER_OPERATION_ABI });
}

/** @alpha */
export function decodeVaultOwnerCall(data: Hex) {
  return decodeFunctionData({ abi: VAULT_OWNER_OPERATION_ABI, data });
}

/** @alpha */
export type VaultSigningPayloadFields = Pick<
  FundManagerOfferWalletSigningPayload,
  | 'operation_id'
  | 'chain'
  | 'from_address'
  | 'transaction_to_address'
  | 'transaction_call_data'
  | 'call_target_address'
  | 'contract_function_selector'
  | 'call_data'
  | 'logical_call_data'
  | 'amount_raw'
  | 'confirmation_target'
>;

const immutableFields = [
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
] as const satisfies readonly (keyof VaultSigningPayloadFields)[];

/** @alpha */
export function immutableVaultSigningPayloadMatches(
  prepared: VaultSigningPayloadFields,
  armed: Record<keyof VaultSigningPayloadFields, unknown> & {
    stage?: unknown;
    reused?: unknown;
  },
): boolean {
  return immutableFields.every((field) => prepared[field] === armed[field]);
}

/** @alpha */
export type VaultAddress = `0x${string}`;

/** @alpha */
export interface VaultReadBase {
  address: VaultAddress;
  abi: typeof VAULT_READ_ABI;
}

/** @alpha */
export interface VaultContractReadClient {
  readContract(
    input: VaultReadBase &
      (
        | { functionName: 'allowance'; args: readonly [VaultAddress, VaultAddress] }
        | {
            functionName: 'pendingDepositRequest' | 'claimableDepositRequest';
            args: readonly [bigint, VaultAddress];
          }
        | { functionName: 'maxMint'; args: readonly [VaultAddress] }
        | { functionName: 'freeLiquidAssets' }
        | { functionName: 'fulfillmentController' }
      ),
  ): Promise<unknown>;
}

/** @alpha */
export interface VaultHeadClient {
  getBlockNumber(): Promise<bigint>;
}

/** @alpha */
export interface VaultReceiptClient {
  getTransactionReceipt(input: {
    hash: Hex;
  }): Promise<{ blockNumber: bigint; status: 'success' | 'reverted' }>;
}

/** @alpha */
export function readVaultChainHead(client: VaultHeadClient): Promise<bigint> {
  return client.getBlockNumber();
}

/** @alpha */
export async function readVaultTransactionBlock(
  client: VaultReceiptClient,
  hash: Hex,
): Promise<bigint | null> {
  try {
    return (await client.getTransactionReceipt({ hash })).blockNumber;
  } catch {
    return null;
  }
}

/** @alpha */
export async function isVaultTransactionConfirmed(
  client: VaultReceiptClient,
  hash: Hex,
): Promise<boolean> {
  try {
    return (await client.getTransactionReceipt({ hash })).status === 'success';
  } catch {
    return false;
  }
}

/** @alpha */
export function vaultConfirmationDepth(head: bigint, block: bigint): bigint {
  return head < block ? 0n : head - block + 1n;
}

/** @alpha */
export function readVaultAllowance(
  client: VaultContractReadClient,
  input: { assetAddress: VaultAddress; owner: VaultAddress; spender: VaultAddress },
): Promise<bigint> {
  return client.readContract({
    address: input.assetAddress,
    abi: VAULT_READ_ABI,
    functionName: 'allowance',
    args: [input.owner, input.spender],
  }) as Promise<bigint>;
}

/** @alpha */
export function readVaultPendingDeposit(
  client: VaultContractReadClient,
  input: { vaultAddress: VaultAddress; controller: VaultAddress },
): Promise<bigint> {
  return client.readContract({
    address: input.vaultAddress,
    abi: VAULT_READ_ABI,
    functionName: 'pendingDepositRequest',
    args: [0n, input.controller],
  }) as Promise<bigint>;
}

/** @alpha */
export async function readVaultDepositFulfillment(
  client: VaultContractReadClient,
  input: { vaultAddress: VaultAddress; controller: VaultAddress },
): Promise<{ pending: bigint; claimable: bigint; maxMint: bigint }> {
  const [pending, claimable, maxMint] = await Promise.all([
    readVaultPendingDeposit(client, input),
    client.readContract({
      address: input.vaultAddress,
      abi: VAULT_READ_ABI,
      functionName: 'claimableDepositRequest',
      args: [0n, input.controller],
    }),
    client.readContract({
      address: input.vaultAddress,
      abi: VAULT_READ_ABI,
      functionName: 'maxMint',
      args: [input.controller],
    }),
  ]);
  return { pending, claimable: claimable as bigint, maxMint: maxMint as bigint };
}

/** @alpha */
export async function readVaultDrawdownAvailability(
  client: VaultContractReadClient,
  vaultAddress: VaultAddress,
): Promise<{ available: bigint; controller: VaultAddress }> {
  const [available, controller] = await Promise.all([
    client.readContract({
      address: vaultAddress,
      abi: VAULT_READ_ABI,
      functionName: 'freeLiquidAssets',
    }),
    client.readContract({
      address: vaultAddress,
      abi: VAULT_READ_ABI,
      functionName: 'fulfillmentController',
    }),
  ]);
  return { available: available as bigint, controller: controller as VaultAddress };
}
