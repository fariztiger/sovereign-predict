import { PublicKey, TransactionInstruction } from '@solana/web3.js';
import {
  createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddressSync,
} from '@solana/spl-token';
import { PROTOCOL_DAO } from '@pm-amm/sdk';

/**
 * Every token account the pm-AMM `swap` instruction expects to exist:
 * the signer's collateral, YES and NO accounts, the protocol DAO's fee account
 * and the market creator's fee account. A missing one makes the program abort
 * with AccountNotInitialized (3012 / 0xbc4). These instructions are idempotent,
 * so an account that already exists is a no-op.
 */
export function swapAtaInstructions(params: {
  signer: PublicKey;
  creator: PublicKey;
  collateralMint: PublicKey;
  yesMint: PublicKey;
  noMint: PublicKey;
}): TransactionInstruction[] {
  const { signer, creator, collateralMint, yesMint, noMint } = params;
  const targets: Array<[PublicKey, PublicKey]> = [
    [signer, collateralMint],
    [signer, yesMint],
    [signer, noMint],
    [PROTOCOL_DAO, collateralMint],
  ];
  // When the swapper is the creator their collateral account is already listed.
  if (!creator.equals(signer)) targets.push([creator, collateralMint]);

  return targets.map(([owner, mint]) =>
    createAssociatedTokenAccountIdempotentInstruction(
      signer,
      getAssociatedTokenAddressSync(mint, owner, true),
      owner,
      mint
    )
  );
}
