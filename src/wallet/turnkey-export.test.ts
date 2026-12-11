/* eslint-disable @typescript-eslint/require-await */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createTurnkeyBrowserRuntime,
  startTurnkeyWalletAccountExport,
  type TurnkeyBrowserRuntime,
} from './turnkey.js';

const provider = vi.hoisted(() => ({
  init: vi.fn(),
  inject: vi.fn(),
  clear: vi.fn(),
}));

vi.mock('@turnkey/iframe-stamper', () => ({
  IframeStamper: class {
    init = provider.init;
    injectKeyExportBundle = provider.inject;
    clear = provider.clear;
  },
  KeyFormat: { Hexadecimal: 'HEXADECIMAL' },
}));

const address = '0x1111111111111111111111111111111111111111';
const identity = {
  walletAddress: address,
  subOrganizationId: 'org',
  userId: 'owner',
  walletId: 'wallet',
  accountId: 'account',
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function setup() {
  const expiry = Math.floor(Date.now() / 1000) + 60;
  const client = {
    getPublicKey: vi.fn(async () => 'client-public-key'),
    getWalletAccounts: vi.fn(async () => ({
      accounts: [{ walletAccountId: 'account', address }],
    })),
    getWhoami: vi.fn(async () => ({ organizationId: 'org', userId: 'owner' })),
    exportWalletAccount: vi.fn(async () => ({
      activity: { status: 'ACTIVITY_STATUS_COMPLETED', organizationId: 'org' },
      address,
      exportBundle: 'synthetic-encrypted-bundle',
    })),
  };
  const runtime = {
    generation: 0,
    getClient: vi.fn(async () => client),
    getSession: vi.fn(async () => ({ organizationId: 'org', userId: 'owner', expiry })),
  } as unknown as TurnkeyBrowserRuntime;
  const start = () =>
    startTurnkeyWalletAccountExport({ runtime, identity, iframeContainerId: 'container' });
  return { client, runtime, start, expiry };
}

beforeEach(() => {
  vi.stubGlobal('document', { getElementById: () => ({}) });
  vi.stubGlobal('MessageChannel', vi.fn());
  provider.init.mockReset().mockResolvedValue('iframe-public-key');
  provider.inject.mockReset().mockResolvedValue(true);
  provider.clear.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('isolated Turnkey account export', () => {
  it('binds the signed client and account and waits for iframe acknowledgement', async () => {
    const acknowledgement = deferred<boolean>();
    provider.inject.mockReturnValue(acknowledgement.promise);
    const { client, start, expiry } = setup();
    const handle = start();
    let displayed = false;
    void handle.displayed.then(() => {
      displayed = true;
    });
    await vi.waitFor(() => expect(provider.inject).toHaveBeenCalledOnce());
    expect(displayed).toBe(false);
    expect(client.getWhoami).toHaveBeenCalledWith({ organizationId: 'org' });
    expect(client.getWalletAccounts).toHaveBeenCalledWith({
      organizationId: 'org',
      walletId: 'wallet',
      includeWalletDetails: true,
    });
    expect(client.exportWalletAccount).toHaveBeenCalledWith({
      organizationId: 'org',
      address,
      targetPublicKey: 'iframe-public-key',
    });
    expect(provider.inject).toHaveBeenCalledWith(
      'synthetic-encrypted-bundle',
      'org',
      'HEXADECIMAL',
    );
    acknowledgement.resolve(true);
    await expect(handle.displayed).resolves.toEqual({ status: 'displayed', expiresAt: expiry });
    handle.dispose();
    expect(provider.clear).toHaveBeenCalledOnce();
  });

  it('rejects malformed or mismatched identities before provider export', async () => {
    const { client, runtime } = setup();
    const invalid = startTurnkeyWalletAccountExport({
      runtime,
      identity: { ...identity, walletAddress: 'invalid' },
      iframeContainerId: 'container',
    });
    await expect(invalid.displayed).rejects.toMatchObject({ code: 'mismatch' });
    expect(client.getWalletAccounts).not.toHaveBeenCalled();
    client.getWhoami.mockResolvedValue({ organizationId: 'org', userId: 'other' });
    const wrongOwner = startTurnkeyWalletAccountExport({
      runtime,
      identity,
      iframeContainerId: 'container',
    });
    await expect(wrongOwner.displayed).rejects.toMatchObject({ code: 'mismatch' });
    expect(client.exportWalletAccount).not.toHaveBeenCalled();
  });

  it('rejects duplicates and cancels an unresponsive iframe without a late submission', async () => {
    const initializing = deferred<string>();
    provider.init.mockReturnValue(initializing.promise);
    const { client, start } = setup();
    const first = start();
    await vi.waitFor(() => expect(provider.init).toHaveBeenCalledOnce());
    const duplicate = start();
    await expect(duplicate.displayed).rejects.toMatchObject({ code: 'duplicate' });
    first.dispose();
    await expect(first.displayed).rejects.toMatchObject({ code: 'cancelled' });
    initializing.resolve('iframe-public-key');
    await Promise.resolve();
    expect(client.exportWalletAccount).not.toHaveBeenCalled();
    expect(provider.clear).toHaveBeenCalledOnce();
  });

  it('rejects a changed client key before submitting an export', async () => {
    const { client, start } = setup();
    client.getPublicKey.mockResolvedValueOnce('original-key').mockResolvedValueOnce('changed-key');
    await expect(start().displayed).rejects.toMatchObject({ code: 'mismatch' });
    expect(client.exportWalletAccount).not.toHaveBeenCalled();
    expect(provider.clear).toHaveBeenCalledOnce();
  });

  it('rejects a different account even when the wallet contains a valid address', async () => {
    const { client, start } = setup();
    client.getWalletAccounts.mockResolvedValue({
      accounts: [{ walletAccountId: 'other-account', address }],
    });
    await expect(start().displayed).rejects.toMatchObject({ code: 'mismatch' });
    expect(client.exportWalletAccount).not.toHaveBeenCalled();
  });

  it('does not inject a response that arrives after cancellation', async () => {
    const { client, start } = setup();
    const pending = deferred<Awaited<ReturnType<typeof client.exportWalletAccount>>>();
    client.exportWalletAccount.mockReturnValue(pending.promise);
    const handle = start();
    await vi.waitFor(() => expect(client.exportWalletAccount).toHaveBeenCalledOnce());
    handle.dispose();
    await expect(handle.displayed).rejects.toMatchObject({ code: 'cancelled' });
    pending.resolve({
      activity: { status: 'ACTIVITY_STATUS_COMPLETED', organizationId: 'org' },
      address,
      exportBundle: 'synthetic-encrypted-bundle',
    });
    await Promise.resolve();
    expect(provider.inject).not.toHaveBeenCalled();
  });

  it('does not expose provider errors or report an incomplete activity as displayed', async () => {
    const { client, start } = setup();
    client.exportWalletAccount.mockRejectedValueOnce(
      new Error('synthetic-sensitive-provider-error'),
    );
    await expect(start().displayed).rejects.toMatchObject({
      code: 'provider_failure',
      message: 'Turnkey wallet account export: provider_failure',
    });
    client.exportWalletAccount.mockResolvedValueOnce({
      activity: { status: 'ACTIVITY_STATUS_PENDING', organizationId: 'org' },
      address,
      exportBundle: 'synthetic-encrypted-bundle',
    });
    await expect(start().displayed).rejects.toMatchObject({ code: 'incomplete' });
    expect(provider.inject).not.toHaveBeenCalled();
  });

  it('rejects a truthy non-boolean iframe acknowledgement', async () => {
    provider.inject.mockResolvedValue('synthetic-truthy-response');
    const { start } = setup();
    await expect(start().displayed).rejects.toMatchObject({ code: 'incomplete' });
    expect(provider.clear).toHaveBeenCalledOnce();
  });

  it('clears the displayed iframe when the session expires', async () => {
    vi.useFakeTimers();
    const { start } = setup();
    const handle = start();
    await expect(handle.displayed).resolves.toMatchObject({ status: 'displayed' });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(provider.clear).toHaveBeenCalledOnce();
  });

  it('clears pending export synchronously when the SDK runtime resets', async () => {
    const runtime = createTurnkeyBrowserRuntime({
      apiBaseUrl: 'https://api.example.test',
      parentOrganizationId: 'parent',
    });
    const { client, expiry } = setup();
    const pending = deferred<Awaited<ReturnType<typeof client.exportWalletAccount>>>();
    client.exportWalletAccount.mockReturnValue(pending.promise);
    vi.spyOn(runtime, 'getClient').mockResolvedValue(client as never);
    vi.spyOn(runtime, 'getSession').mockResolvedValue({
      organizationId: 'org',
      userId: 'owner',
      expiry,
    });
    const handle = startTurnkeyWalletAccountExport({
      runtime,
      identity,
      iframeContainerId: 'container',
    });
    await vi.waitFor(() => expect(client.exportWalletAccount).toHaveBeenCalledOnce());
    const reset = runtime.reset();
    expect(provider.clear).toHaveBeenCalledOnce();
    await expect(handle.displayed).rejects.toMatchObject({ code: 'cancelled' });
    await reset;
    pending.resolve({
      activity: { status: 'ACTIVITY_STATUS_COMPLETED', organizationId: 'org' },
      address,
      exportBundle: 'synthetic-encrypted-bundle',
    });
    await Promise.resolve();
    expect(provider.inject).not.toHaveBeenCalled();
  });
});
