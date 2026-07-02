"use client";

import { connectorsForWallets } from "@rainbow-me/rainbowkit";
import { injectedWallet, walletConnectWallet } from "@rainbow-me/rainbowkit/wallets";
import { createConfig, http } from "wagmi";
import { injected } from "wagmi/connectors";

import { baseChain, baseRpcUrl, SUPPORTED_CHAINS } from "@/config/chains";

const rawProjectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID?.trim() ?? "";
const hasWalletConnect =
  rawProjectId.length > 0 && !/^0+$/.test(rawProjectId);

const connectors = hasWalletConnect
  ? connectorsForWallets(
      [
        {
          groupName: "Recommended",
          wallets: [injectedWallet, walletConnectWallet],
        },
      ],
      {
        appName: "Glass Vault",
        projectId: rawProjectId,
      },
    )
  : [injected()];

/** Wagmi config — read-only dashboard works without a connected wallet. */
export const wagmiConfig = createConfig({
  chains: [...SUPPORTED_CHAINS],
  connectors,
  transports: {
    [baseChain.id]: http(baseRpcUrl),
  },
  ssr: true,
});
