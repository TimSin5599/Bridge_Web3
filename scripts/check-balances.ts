import { ethers } from "hardhat";

async function main() {
  console.log("🔍 Simple Network Check\n");

  try {
    const network = await ethers.provider.getNetwork();
    console.log(`Network: ${network.name}`);
    console.log(`Chain ID: ${network.chainId}`);

    const [account] = await ethers.getSigners();
    console.log(`Account: ${account.address}`);

    const balance = await ethers.provider.getBalance(account.address);
    console.log(`Balance: ${ethers.formatEther(balance)} ETH`);

    console.log("Basic check completed\n");
    
    if (balance === 0n) {
      console.log("Balance is 0. You need test ETH!\n");
    }

  } catch (error: any) {
    console.error("Error:", error.message);
  }
}

main().catch(console.error);